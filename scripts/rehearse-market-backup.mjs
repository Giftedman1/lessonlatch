import { spawnSync } from "node:child_process";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const ref = "ngkowcpbshepxeyvoajs";
const fixture = "ll-market-backup-" + randomUUID().slice(0, 12);
const root = resolve(
  process.env.LOCALAPPDATA ?? "",
  "LessonLatch/EncryptedBackups",
);
const mode = process.argv[2];
if (
  ![
    "--export-only",
    "--storage-only",
    "--restore",
    "--restore-assets",
    "--data-snapshot",
    "--auth-snapshot",
    "--storage-metadata-snapshot",
    "--routine-snapshot",
    "--restore-data",
    "--restore-application",
    "--restore-transition",
  ].includes(mode)
)
  throw Error("Specify an approved export or restore operation");
const storageOnly = mode === "--storage-only";
const restoreName = mode.startsWith("--restore") ? process.argv[3] : undefined;
if (mode.startsWith("--restore") && !restoreName)
  throw Error("Backup directory name is required");
if (
  restoreName !== undefined &&
  !/^ll-market-backup-[a-f0-9]{8}-[a-f0-9]{3}$/.test(restoreName)
)
  throw Error("Use the approved backup directory name only");
const target = join(root, restoreName ? basename(restoreName) : fixture);
const image = "public.ecr.aws/supabase/postgres:17.11.0.011";
const docker = process.env.LESSONLATCH_DOCKER_EXE ?? "docker.exe";
let stage = "credential and encrypted-storage preflight";
function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    timeout: 90000,
    maxBuffer: 96 * 1024 * 1024,
    windowsHide: true,
    ...options,
  });
  if (result.status !== 0 || result.error) {
    const diagnostic = result.stderr?.toString() ?? "";
    const steps = Array.from(
      diagnostic.matchAll(
        /pg_dump: (reading [a-z -]+|saving [a-z -]+|dumping contents of table|processing [a-z -]+|checking [a-z -]+)/g,
      ),
    );
    const lastStep = steps.at(-1)?.[1];
    const dependency = diagnostic.match(
      /(?:relation|function|type|column) (?:"?lessonlatch\.)?[a-z_][a-z_0-9.]*"?\s+(?:does not exist|is not available)/i,
    )?.[0];
    const fixtureFailure = diagnostic.match(
      /ERROR:\s+(Restored sandbox data does not match preservation baseline|Simulator or payment role crossed its expected boundary|Migration armed or seeded privileged access|Anonymous private Storage access|Public catalogue unavailable|Fresh learner can see archived protected data|Public registration produced administrator access|Unarmed program accepted purchase quote|Verified administrator unavailable)/,
    )?.[1];
    const sqlState = diagnostic.match(/ERROR:\s+([0-9A-Z]{5})\b/)?.[1];
    const restoreReason = [
      [
        /unsupported version|did not find magic|not appear to be a valid archive/i,
        "invalid_archive",
      ],
      [
        /could not read from input|unexpected end of file|end of file|corrupt/i,
        "incomplete_archive",
      ],
      [/unrecognized configuration parameter/i, "configuration_mismatch"],
      [/already exists|duplicate key/i, "conflicting_fixture_objects"],
      [/role .* does not exist/i, "missing_fixture_role"],
      [
        /function .* does not exist|column .* does not exist|type .* does not exist/i,
        "missing_fixture_dependency",
      ],
      [/must be owner|must be superuser|not permitted/i, "fixture_permission"],
      [/could not execute query/i, "restore_sql_error"],
      [
        /could not open input file|no such file or directory/i,
        "restore_file_unavailable",
      ],
    ].find(([pattern]) => pattern.test(diagnostic))?.[1];
    const reason =
      restoreReason ??
      (/certificate|hostname mismatch/i.test(diagnostic)
        ? "tls_verification"
        : /ssl syscall|connection reset|unexpected eof/i.test(diagnostic)
          ? "tls_transport_interrupted"
          : /password authentication failed|authentication failed/i.test(
                diagnostic,
              )
            ? "authentication"
            : /timeout|timed out/i.test(diagnostic)
              ? "connect_timeout"
              : /could not translate|resolve/i.test(diagnostic)
                ? "dns_resolution"
                : /connection refused|network is unreachable/i.test(diagnostic)
                  ? "network_unavailable"
                  : /tenant or user not found/i.test(diagnostic)
                    ? "project_pooler_binding"
                    : /permission denied/i.test(diagnostic)
                      ? "database_permission"
                      : /does not exist|not found/i.test(diagnostic)
                        ? "missing_dependency"
                        : "operation_failed");
    const error = Error(
      reason +
        " (" +
        (result.error?.code ?? result.status) +
        ")" +
        (lastStep ? " at " + lastStep : "") +
        (sqlState ? " SQLSTATE " + sqlState : "") +
        (dependency ? " " + dependency : "") +
        (fixtureFailure ? " " + fixtureFailure : ""),
    );
    error.line = Number(
      diagnostic.match(/psql:[^:\r\n]+:(\d+): ERROR:/)?.[1] ?? 0,
    );
    throw error;
  }
  return result.stdout;
}
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const dpapi = (operation, bytes) => {
  const command =
    "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; " +
    "$b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); " +
    "[Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::" +
    operation +
    "($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))";
  return Buffer.from(
    run(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", command],
      { input: bytes.toString("base64") },
    ).toString(),
    "base64",
  );
};
const seal = async (name, bytes) => {
  const encrypted = dpapi("Protect", bytes);
  if (!dpapi("Unprotect", encrypted).equals(bytes))
    throw Error("DPAPI round-trip mismatch");
  await writeFile(join(target, name + ".dpapi"), encrypted, { flag: "wx" });
  return encrypted;
};
const policySql =
  "select jsonb_build_object('orders',(select count(*) from lessonlatch.intents),'receipts',(select count(*) from lessonlatch.receipts),'entitlements',(select count(*) from lessonlatch.entitlements),'users',(select count(*) from auth.users),'identities',(select count(*) from auth.identities),'reservations',(select count(*) from lessonlatch.reservations))";
let started = false;
let startedAuth = false;
let startedStorage = false;
let isolatedNetwork = false;
try {
  if (
    process.platform !== "win32" ||
    root.toLowerCase() !==
      resolve(
        "C:/Users/USER/AppData/Local/LessonLatch/EncryptedBackups",
      ).toLowerCase()
  )
    throw Error("Windows founder account required");
  if (restoreName) {
    await restore();
    process.exitCode = 0;
  } else {
    const config = parseEnv(
      await readFile(".env.phase6c-sandbox.local", "utf8"),
    );
    const uri = new URL(config.LESSONLATCH_SANDBOX_ADMIN_DATABASE_URL);
    if (
      !/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(uri.hostname) ||
      uri.username !== "postgres." + ref ||
      uri.pathname !== "/postgres" ||
      uri.port !== "5432" ||
      !config.LESSONLATCH_SANDBOX_ADMIN_KEY?.startsWith("sb_secret_")
    )
      throw Error(
        "approved Sandbox Session pooler and administrator credentials required",
      );
    if (
      !dpapi("Unprotect", dpapi("Protect", Buffer.from("fixture"))).equals(
        Buffer.from("fixture"),
      )
    )
      throw Error("DPAPI failed");
    await mkdir(target, { recursive: true });
    if (
      [
        "--data-snapshot",
        "--auth-snapshot",
        "--storage-metadata-snapshot",
        "--routine-snapshot",
      ].includes(mode)
    )
      await dataSnapshot(uri);
    else {
      const admin = createClient(
        "https://" + ref + ".supabase.co",
        config.LESSONLATCH_SANDBOX_ADMIN_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } },
      );
      stage = "read-only database export";
      const env = {
        ...process.env,
        PGHOST: uri.hostname,
        PGPORT: "5432",
        PGDATABASE: "postgres",
        PGUSER: uri.username,
        PGPASSWORD: decodeURIComponent(uri.password),
        PGSSLMODE: "verify-full",
        PGSSLROOTCERT: "/run/supabase-ca.crt",

        PGCONNECT_TIMEOUT: "10",
        PGAPPNAME: "lessonlatch_authorized_backup",
      };
      const ca = resolve(
        process.env.USERPROFILE ?? "",
        "Downloads/prod-ca-2021.crt",
      );
      const envFlags = [
        "PGHOST",
        "PGPORT",
        "PGDATABASE",
        "PGUSER",
        "PGPASSWORD",
        "PGSSLMODE",
        "PGSSLROOTCERT",

        "PGCONNECT_TIMEOUT",
        "PGAPPNAME",
      ].flatMap((key) => ["-e", key]);
      const remote = (...args) =>
        run(
          docker,
          [
            "run",
            "--rm",
            "--log-driver",
            "none",
            "--pull",
            "never",
            "--mount",
            "type=bind,source=" + ca + ",target=/run/supabase-ca.crt,readonly",
            ...envFlags,
            "--entrypoint",
            args[0],
            image,
            ...args.slice(1),
          ],
          { env, timeout: args[0] === "pg_dump" ? 360_000 : 30_000 },
        );

      const query = (sql) =>
        remote(
          "psql",
          "-w",
          "-X",
          "-A",
          "-t",
          "-q",
          "-v",
          "ON_ERROR_STOP=1",
          "-c",
          "begin read only; set local statement_timeout='12s'; " +
            sql +
            "; rollback;",
        )
          .toString()
          .trim();
      stage = "read-only baseline query";
      const baseline = JSON.parse(query(policySql));
      const records = [];
      for (const [name, args] of storageOnly
        ? []
        : [
            ["application", ["--schema=lessonlatch"]],
            [
              "identities",
              ["--data-only", "--table=auth.users", "--table=auth.identities"],
            ],
            ["public-routines", ["--schema=public", "--schema-only"]],
            [
              "storage-metadata",
              [
                "--data-only",
                "--table=storage.buckets",
                "--table=storage.objects",
              ],
            ],
          ]) {
        stage = "read-only archive " + name;
        const data = remote(
          "pg_dump",
          "--no-password",
          "--verbose",
          "--lock-wait-timeout=10s",
          "--format=custom",
          "--no-owner",
          "--no-privileges",
          ...args,
        );
        if (data.subarray(0, 5).toString() !== "PGDMP")
          throw Error("invalid archive");
        const encrypted = await seal(name, data);
        records.push({
          name,
          bytes: data.length,
          sha256: digest(data),
          encryptedSha256: digest(encrypted),
        });
      }
      stage = "read-only private Storage export";
      const objectSql =
        "select coalesce(jsonb_agg(jsonb_build_object('bucket',o.bucket_id,'path',o.name,'bytes',o.metadata->>'size','mime',o.metadata->>'mimetype') order by o.bucket_id,o.name),'[]') from storage.objects o join storage.buckets b on b.id=o.bucket_id where not b.public";
      const objects = JSON.parse(query(objectSql));
      for (const [index, object] of objects.entries()) {
        const download = await admin.storage
          .from(object.bucket)
          .download(object.path);
        if (download.error || !download.data)
          throw Error("storage object unavailable");
        const data = Buffer.from(await download.data.arrayBuffer());
        if (object.bytes !== null && Number(object.bytes) !== data.length)
          throw Error("storage object size mismatch");
        const name = "object-" + String(index + 1).padStart(4, "0");
        const encrypted = await seal(name, data);
        records.push({
          ...object,
          name,
          bytes: data.length,
          sha256: digest(data),
          encryptedSha256: digest(encrypted),
        });
      }
      if (
        JSON.stringify(JSON.parse(query(policySql))) !==
          JSON.stringify(baseline) ||
        JSON.stringify(JSON.parse(query(objectSql))) !== JSON.stringify(objects)
      )
        throw Error("source changed during export");
      await seal(
        "manifest",
        Buffer.from(
          JSON.stringify({ ref, baseline, records, storageOnly }, null, 2),
        ),
      );
      console.log(
        JSON.stringify({
          encryptedExport: target,
          objectCount: objects.length,
          storageOnly,
          baseline,
        }),
      );
    }
  }
} catch (error) {
  console.error("Backup rehearsal stopped at " + stage + ": " + error.message);
  if (stage !== "credential and encrypted-storage preflight")
    console.error("Encrypted artifacts, if written: " + target);
  process.exitCode = 1;
} finally {
  for (const name of [
    ...(startedStorage ? [fixture + "-storage"] : []),
    ...(startedAuth ? [fixture + "-auth"] : []),
    ...(started ? [fixture] : []),
  ]) {
    spawnSync(docker, ["stop", name], {
      stdio: "ignore",
      timeout: 25000,
      windowsHide: true,
    });
  }
  if (isolatedNetwork) {
    spawnSync(docker, ["network", "rm", fixture], {
      stdio: "ignore",
      timeout: 10000,
      windowsHide: true,
    });
  }
}

async function restore() {
  stage = "encrypted manifest and data integrity";
  const open = async (name) => {
    if (
      !/^(?:application|identities|public-routines|storage-metadata|manifest|object-\d{4}|table-\d{4})$/.test(
        name,
      )
    )
      throw Error("Invalid encrypted payload name");
    return dpapi("Unprotect", await readFile(join(target, name + ".dpapi")));
  };
  const combined = mode === "--restore-transition";
  const applicationOnly = combined || mode === "--restore-application";
  let authPayloads;
  let manifest;
  if (applicationOnly) {
    const authName = process.argv[4] ?? "";
    if (!/^ll-market-backup-[a-f0-9]{8}-[a-f0-9]{3}$/.test(authName))
      throw Error("Valid Auth snapshot directory required");
    const authDir = join(root, authName);
    const authManifest = JSON.parse(
      dpapi("Unprotect", await readFile(join(authDir, "manifest.dpapi"))),
    );
    if (
      authManifest.ref !== ref ||
      !authManifest.relationalSnapshot ||
      authManifest.records.length !== 2
    )
      throw Error("Expected complete two-table Auth snapshot");
    authPayloads = {};
    for (const entry of authManifest.records) {
      if (
        entry.schema !== "auth" ||
        !["users", "identities"].includes(entry.table) ||
        !/^table-\d{4}$/.test(entry.name)
      )
        throw Error("Unexpected Auth object in restore manifest");
      const sealed = await readFile(join(authDir, entry.name + ".dpapi"));
      const bytes = dpapi("Unprotect", sealed);
      if (
        digest(sealed) !== entry.encryptedSha256 ||
        digest(bytes) !== entry.sha256 ||
        bytes.length !== entry.bytes
      )
        throw Error("Auth recovery checksum mismatch");
      authPayloads[entry.table] = bytes;
    }
    const sealed = await readFile(join(target, "application.dpapi"));
    const payload = await open("application");
    manifest = {
      ref,
      baseline: authManifest.baseline,
      records: [
        {
          name: "application",
          bytes: payload.length,
          sha256: digest(payload),
          encryptedSha256: digest(sealed),
        },
      ],
    };
  } else manifest = JSON.parse(await open("manifest"));
  if (manifest.ref !== ref) throw Error("Unexpected restore project");
  async function verified(record) {
    const encrypted = await readFile(join(target, record.name + ".dpapi"));
    const plain = await open(record.name);
    if (
      digest(encrypted) !== record.encryptedSha256 ||
      digest(plain) !== record.sha256 ||
      plain.length !== record.bytes
    )
      throw Error("Backup checksum mismatch");
    return plain;
  }
  const archives = {};
  for (const record of manifest.records) {
    const data = await verified(record);
    if (!record.name.startsWith("object-")) archives[record.name] = data;
  }
  if (mode === "--restore-data") {
    await restoreDataSnapshot(manifest, verified);
    return;
  }
  if (mode === "--restore-assets") {
    stage = "network-disabled private asset restore";
    run(docker, [
      "run",
      "--rm",
      "-d",
      "--network",
      "none",
      "--pull",
      "never",
      "--log-driver",
      "none",
      "--name",
      fixture,
      "--tmpfs",
      "/restored:rw,size=536870912",
      "node:22.23.3-bookworm",
      "sleep",
      "300",
    ]);
    started = true;
    let count = 0;
    for (const record of manifest.records.filter((r) =>
      r.name.startsWith("object-"),
    )) {
      const bytes = await verified(record);
      const probe =
        "const fs=require('node:fs');const c=require('node:crypto');" +
        "const path='/restored/'+process.argv[1];fs.writeFileSync(path,fs.readFileSync(0),{mode:0o600,flag:'wx'});" +
        "const data=fs.readFileSync(path);console.log(JSON.stringify([data.length,c.createHash('sha256').update(data).digest('hex')]));";
      const restored = JSON.parse(
        run(docker, ["exec", "-i", fixture, "node", "-e", probe, record.name], {
          input: bytes,
        }),
      );
      if (restored[0] !== record.bytes || restored[1] !== record.sha256)
        throw Error("Restored asset integrity mismatch");
      count++;
    }
    console.log(
      JSON.stringify({
        encryptedBackup: target,
        assetFilesRestored: count,
        externalNetwork: false,
      }),
    );
    return;
  }

  for (const name of applicationOnly
    ? ["application"]
    : ["application", "identities", "public-routines", "storage-metadata"]) {
    if (archives[name]?.subarray(0, 5).toString() !== "PGDMP")
      throw Error("Required archive missing");
  }

  stage = "outbound-disabled RAM-backed local PostgreSQL";
  run(docker, ["network", "create", "--internal", fixture]);
  isolatedNetwork = true;
  if (
    run(docker, ["network", "inspect", "--format", "{{.Internal}}", fixture])
      .toString()
      .trim() !== "true"
  )
    throw Error("Restore network isolation unavailable");

  const container = (name, imageName, variables, extra = []) =>
    run(
      docker,
      [
        "run",
        "--rm",
        "-d",
        "--log-driver",
        "none",
        "--network",
        fixture,
        "--pull",
        "never",
        "--name",
        name,
        ...extra,
        ...Object.keys(variables).flatMap((name) => ["-e", name]),
        imageName,
      ],
      { env: { ...process.env, ...variables } },
    );
  container(fixture, image, { POSTGRES_HOST_AUTH_METHOD: "trust" }, [
    "--tmpfs",
    "/var/lib/postgresql/data:rw,size=536870912",
  ]);
  started = true;
  const exec = (name, args, input) =>
    run(docker, ["exec", "-i", name, ...args], { input });
  async function waitFor(check, code) {
    for (let attempt = 0; attempt < 45; attempt++) {
      try {
        if (check()) return;
      } catch {
        /* bounded startup retry */
      }
      await new Promise((done) => setTimeout(done, 1000));
    }
    throw Error(code);
  }
  await waitFor(
    () =>
      run(docker, ["inspect", "--format", "{{.State.Health.Status}}", fixture])
        .toString()
        .trim() === "healthy",
    "restore_postgres_unavailable",
  );
  const psql = (sql) =>
    exec(
      fixture,
      [
        "psql",
        "-X",
        "-A",
        "-t",
        "-q",
        "-U",
        "supabase_admin",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-f",
        "-",
      ],
      sql,
    );
  const pass = randomUUID().replaceAll("-", "");
  const jwt = pass + randomUUID().replaceAll("-", "");
  const fixtureToken = (role) => {
    const encode = (value) =>
      Buffer.from(JSON.stringify(value)).toString("base64url");
    const body =
      encode({ alg: "HS256", typ: "JWT" }) +
      "." +
      encode({ role, exp: Math.floor(Date.now() / 1000) + 3600 });
    return (
      body + "." + createHmac("sha256", jwt).update(body).digest("base64url")
    );
  };
  psql(
    "alter role supabase_auth_admin password '" +
      pass +
      "'; alter role supabase_storage_admin password '" +
      pass +
      "';",
  );
  const localUri = (role) =>
    "postgres://" +
    role +
    ":" +
    pass +
    "@" +
    fixture +
    ":5432/postgres?sslmode=disable";

  stage = "isolated Auth and Storage schema initialization";
  container(fixture + "-auth", "public.ecr.aws/supabase/gotrue:v2.197.0", {
    GOTRUE_API_HOST: "0.0.0.0",
    GOTRUE_API_PORT: "9999",
    API_EXTERNAL_URL: "http://auth.restore.invalid",
    GOTRUE_SITE_URL: "http://auth.restore.invalid",
    GOTRUE_DB_DRIVER: "postgres",
    GOTRUE_DB_DATABASE_URL: localUri("supabase_auth_admin"),
    GOTRUE_JWT_SECRET: jwt,
    GOTRUE_EXTERNAL_EMAIL_ENABLED: "false",
    GOTRUE_DISABLE_SIGNUP: "true",
  });
  startedAuth = true;
  await waitFor(
    () =>
      !!exec(fixture + "-auth", [
        "wget",
        "-q",
        "--spider",
        "http://localhost:9999/health",
      ]),
    "restore_auth_schema_unavailable",
  );
  // Stop Auth before any original identity data is decrypted into the local database.
  run(docker, ["stop", fixture + "-auth"]);
  startedAuth = false;

  container(
    fixture + "-storage",
    "public.ecr.aws/supabase/storage-api:v1.88.0",
    {
      ANON_KEY: fixtureToken("anon"),
      SERVICE_KEY: fixtureToken("service_role"),
      AUTH_JWT_SECRET: jwt,
      PGRST_JWT_SECRET: jwt,
      DATABASE_URL: localUri("supabase_storage_admin"),
      STORAGE_BACKEND: "file",
      FILE_STORAGE_BACKEND_PATH: "/var/lib/storage",
      GLOBAL_S3_BUCKET: "restore-fixture",
      TENANT_ID: "local",
      REGION: "local",
      STORAGE_PUBLIC_URL: "http://storage.restore.invalid",
      ENABLE_IMAGE_TRANSFORMATION: "false",
    },
    ["--tmpfs", "/var/lib/storage:rw,size=536870912"],
  );
  startedStorage = true;
  await waitFor(
    () =>
      psql("select to_regclass('storage.objects') is not null;")
        .toString()
        .trim() === "t",
    "restore_storage_schema_unavailable",
  );
  run(docker, ["stop", fixture + "-storage"]);
  startedStorage = false;

  function pgRestore(archive, ...args) {
    exec(
      fixture,
      [
        "pg_restore",
        "--exit-on-error",
        "--no-owner",
        "--no-privileges",
        "-U",
        "supabase_admin",
        "-d",
        "postgres",
        ...args,
      ],
      archives[archive],
    );
  }
  stage = "Auth identity recovery";
  if (applicationOnly) {
    for (const table of ["users", "identities"]) {
      const input = authPayloads[table];
      if (!input) throw Error("Auth identity data missing");
      const columns = psql(
        "select string_agg(quote_ident(attname),',' order by attnum)" +
          " from pg_attribute where attrelid='auth." +
          table +
          "'::regclass and attnum>0 and not attisdropped and attgenerated='';",
      )
        .toString()
        .trim();
      if (!columns) throw Error("Auth restore columns missing");
      psql(
        "insert into auth." +
          table +
          "(" +
          columns +
          ") select " +
          columns +
          " from jsonb_populate_recordset(null::auth." +
          table +
          ",convert_from(decode('" +
          input.toString("base64") +
          "','base64'),'UTF8')::jsonb);",
      );
    }
  } else {
    pgRestore("identities", "--data-only", "-t", "users");
    pgRestore("identities", "--data-only", "-t", "identities");
    pgRestore("storage-metadata", "--data-only", "-t", "buckets");
    pgRestore("storage-metadata", "--data-only", "-t", "objects");
  }
  stage = "application schema and records restore";
  const schemaSql = exec(
    fixture,
    [
      "pg_restore",
      "--exit-on-error",
      "--no-owner",
      "--no-privileges",
      "--section=pre-data",
      "--file=-",
    ],
    archives.application,
  ).toString();
  const portableSchema = schemaSql.replace(
    /^ALTER TABLE ONLY lessonlatch\.[a-z_0-9]+ ALTER COLUMN [a-z_0-9]+ SET \(pg_attver\s*=\s*'?[0-9]+'?\);\r?$/gm,
    "",
  );
  if (portableSchema === schemaSql && schemaSql.includes("pg_attver"))
    throw Error("Unrecognized hosted pg_attver syntax");
  const replaySql = "\\set VERBOSITY sqlstate\n" + portableSchema;
  try {
    psql(replaySql);
  } catch (error) {
    const line = error.line;
    const preceding = replaySql
      .split("\n")
      .slice(0, line)
      .reverse()
      .find((value) =>
        /^(?:SET \w+|CREATE |ALTER |COMMENT ON |SELECT pg_catalog\.)/.test(
          value,
        ),
      );
    const label = preceding
      ?.match(
        /^(?:SET [a-z_]+|CREATE [A-Z ]+|ALTER [A-Z ]+|COMMENT ON [A-Z ]+|SELECT pg_catalog)/,
      )?.[0]
      ?.trim();
    const settings = preceding?.match(
      /(?:SET (?:STATISTICS|STORAGE|COMPRESSION|[a-z_]+)|\b(?:COMPRESSION|STATISTICS|STORAGE) (?:[a-z_]+|-?[0-9]+)|\b[a-z_]+\s*=\s*[-0-9.]+|SET \([a-z_]+)/g,
    );
    if (
      preceding &&
      /^ALTER TABLE ONLY lessonlatch\.[a-z_0-9]+ ALTER COLUMN [a-z_0-9]+ SET \(pg_attver[ =\x270-9-]+\);$/.test(
        preceding,
      )
    )
      console.error(preceding);
    if (settings?.length)
      console.error("Restore statement options " + settings.join(" "));
    throw Error(
      error.message +
        " at schema line " +
        line +
        (label ? " (" + label + ")" : ""),
    );
  }
  if (!applicationOnly) {
    const routines = exec(
      fixture,
      [
        "pg_restore",
        "--exit-on-error",
        "--no-owner",
        "--no-privileges",
        "--schema-only",
        "--file=-",
      ],
      archives["public-routines"],
    )
      .toString()
      .replace(/^CREATE SCHEMA public;$/m, "");
    psql(routines);
  }
  stage = "application data restore";
  pgRestore("application", "--section=data");
  stage = "application constraints restore";
  pgRestore("application", "--section=post-data");
  const restored = JSON.parse(psql(policySql));
  if (JSON.stringify(restored) !== JSON.stringify(manifest.baseline))
    throw Error("restored ledger or Auth totals differ");

  if (combined) {
    stage = "combined Storage policies, grants and cutover";
    async function openSnapshot(name) {
      if (!/^ll-market-backup-[a-f0-9]{8}-[a-f0-9]{3}$/.test(name ?? ""))
        throw Error("Explicit encrypted snapshot directory required");
      const dir = join(root, name);
      const index = JSON.parse(
        dpapi("Unprotect", await readFile(join(dir, "manifest.dpapi"))),
      );
      if (index.ref !== ref || !index.relationalSnapshot)
        throw Error("Invalid component manifest");
      return Promise.all(
        index.records.map(async (record) => {
          if (!/^table-\d{4}$/.test(record.name))
            throw Error("Invalid snapshot record");
          const sealed = await readFile(join(dir, record.name + ".dpapi"));
          const data = dpapi("Unprotect", sealed);
          if (
            digest(sealed) !== record.encryptedSha256 ||
            digest(data) !== record.sha256 ||
            data.length !== record.bytes
          )
            throw Error("Restored metadata checksum differs");
          return { record, data };
        }),
      );
    }
    for (const { record, data } of await openSnapshot(process.argv[5])) {
      if (
        record.schema !== "storage" ||
        !["buckets", "objects"].includes(record.table)
      )
        throw Error("Unexpected Storage restore relation");
      stage = "restoring Storage " + record.table;
      const table = "storage." + record.table;
      const columns = psql(
        "select string_agg(quote_ident(attname),',' order by attnum) from pg_attribute" +
          " where attrelid='" +
          table +
          "'::regclass and attnum>0 and not attisdropped and attgenerated='';",
      )
        .toString()
        .trim();
      psql(
        "insert into " +
          table +
          "(" +
          columns +
          ") select " +
          columns +
          " from jsonb_populate_recordset(null::" +
          table +
          ",convert_from(decode('" +
          data.toString("base64") +
          "','base64'),'UTF8')::jsonb);",
      );
    }
    const [savedRoutines] = await openSnapshot(process.argv[6]);
    const routines = JSON.parse(savedRoutines.data);
    for (const r of routines.filter((r) => r.schema === "public")) {
      if (
        !/^CREATE OR REPLACE FUNCTION public\.[a-z0-9_]+\(/i.test(
          r.definition,
        ) ||
        !/^[a-z0-9_, ()\[\].]+$/i.test(r.args || " ")
      )
        throw Error("Unexpected public routine");
      if (!/^[a-z0-9_]+$/.test(r.name))
        throw Error("Unexpected routine identifier");
      stage = "replaying public routine " + r.name;
      const signature = "public." + r.name + "(" + r.args + ")";
      psql(
        "set check_function_bodies=false;\n" +
          r.definition +
          ";\nrevoke execute on function " +
          signature +
          " from public,anon,authenticated,service_role;",
      );
      for (const grant of r.acl ?? []) {
        const match = /^(anon|authenticated|service_role)=X\/(?=[a-z_]+$)/.exec(
          grant,
        );
        if (match)
          psql(
            "grant execute on function " + signature + " to " + match[1] + ";",
          );
      }
    }
    stage = "restoring Storage access rules";
    const storageMigration = await readFile(
      "supabase/migrations/202612110003_account_and_storage.sql",
      "utf8",
    );
    const storagePolicy =
      /(create policy lessonlatch_paid_asset_reads[^;]+;)/.exec(
        storageMigration,
      )?.[1];
    if (!storagePolicy)
      throw Error("Missing approved Storage policy definition");
    if (
      psql(
        "select to_regprocedure('public.can_read_lesson_asset(text,text)') is not null;",
      )
        .toString()
        .trim() !== "t"
    ) {
      const helper =
        /create function public\.can_read_lesson_asset\([\s\S]+?\$\$;/.exec(
          storageMigration,
        )?.[0];
      if (!helper) throw Error("Missing approved Storage access helper");
      psql(
        helper +
          "; revoke execute on function public.can_read_lesson_asset(text,text) from public,anon;" +
          "grant execute on function public.can_read_lesson_asset(text,text) to authenticated;",
      );
    }
    psql(
      "alter table storage.objects enable row level security; grant usage on schema storage to authenticated,anon; " +
        "grant select on storage.objects to authenticated,anon; drop policy if exists lessonlatch_paid_asset_reads on storage.objects;" +
        storagePolicy,
    );
    psql(
      "do $$ begin" +
        " if not exists(select from pg_roles where rolname='lessonlatch_app') then" +
        " create role lessonlatch_app nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;" +
        " end if; end $$;",
    );
    psql(
      "revoke execute on all functions in schema lessonlatch from public, anon, authenticated;",
    );
    const base = {
      "202612120009_pudge_review_evidence_binding.sql": "",
      "202612120010_pudge_write_ahead_identity.sql":
        "lessonlatch.pudge_issue_identities",
      "202612120011_independent_pudge_acceptance.sql":
        "lessonlatch.pudge_exposure",
    };
    for (const [file, marker] of Object.entries(base)) {
      stage = "replaying required sandbox predecessor " + file;
      if (
        file.startsWith("202612120009") ||
        psql("select to_regclass('" + marker + "') is not null;")
          .toString()
          .trim() !== "t"
      )
        psql(
          "begin;\n" +
            (await readFile("supabase/migrations/" + file, "utf8")) +
            "\ncommit;",
        );
    }
    for (const file of [
      "202612120016_public_identity.sql",
      "202612120017_marketplace_catalogue.sql",
      "202612120018_marketplace_publication.sql",
      "202612120019_lesson_progress.sql",
      "202612120020_sponsored_checkout.sql",
      "202612120021_market_worker.sql",
      "202612120022_market_gateway_roles.sql",
    ]) {
      stage = "replaying " + file;
      psql(
        "begin;\n" +
          (await readFile("supabase/proposed/" + file, "utf8")) +
          "\ncommit;",
      );
    }
    stage = "marketplace Storage policy preservation rehearsal";
    const preservationSql = `
      select jsonb_build_array(
        (select to_jsonb(b)-'file_size_limit'-'allowed_mime_types'
          from storage.buckets b where id='lessonlatch-marketplace'),
        (select jsonb_agg(to_jsonb(b) order by id)
          from storage.buckets b where id<>'lessonlatch-marketplace'),
        (select jsonb_agg(to_jsonb(o) order by id) from storage.objects o),
        (select jsonb_agg(to_jsonb(r) order by intent_id) from lessonlatch.receipts r),
        (select jsonb_agg(to_jsonb(e) order by learner_id,checkpoint_id)
          from lessonlatch.entitlements e),
        (select jsonb_agg(to_jsonb(u) order by id) from auth.users u),
        (select jsonb_agg(to_jsonb(i) order by id) from auth.identities i),
        (select to_jsonb(c) from lessonlatch.market_control c)
      );
    `;
    const beforeStorage = digest(psql(preservationSql));
    const marketplaceStorage = await readFile(
      "supabase/proposed/202612120023_marketplace_storage_access.sql",
      "utf8",
    );
    psql("begin;\n" + marketplaceStorage + "\ncommit;");
    if (digest(psql(preservationSql)) !== beforeStorage)
      throw Error("Storage migration changed preserved rows");
    stage = "combined transition authorization tests";
    const evidence = psql(
      await readFile(
        "tests/database/phase7-transition-restore.test.sql",
        "utf8",
      ),
    )
      .toString()
      .trim();
    if (!evidence.includes("combined_transition_verified"))
      throw Error("Transition authorization verification missing");
    if (
      JSON.stringify(JSON.parse(psql(policySql))) !==
      JSON.stringify(manifest.baseline)
    )
      throw Error(
        "Fixture rollback changed original identity or financial counts",
      );
    console.log(
      JSON.stringify({
        combinedTransitionVerified: true,
        externalNetwork: false,
        retainedHistory: true,
      }),
    );
  }

  stage = "private asset restoration and checksum comparison";
  let restoredObjects = 0;
  for (const record of manifest.records.filter((r) =>
    r.name.startsWith("object-"),
  )) {
    const bytes = await verified(record);
    const expected = JSON.stringify({
      bytes: record.bytes,
      sha256: record.sha256,
    });
    // Restore bytes to a disposable RAM-backed PostgreSQL relation and read their checksum from PostgreSQL.
    const reply = JSON.parse(
      psql(
        "begin; create temporary table restored_asset (payload bytea);" +
          "insert into restored_asset values (decode('" +
          bytes.toString("base64") +
          "','base64'));" +
          "select json_build_object('bytes',octet_length(payload),'sha256',encode(sha256(payload),'hex')) from restored_asset; rollback;",
      ),
    );
    if (JSON.stringify(reply) !== expected)
      throw Error("restored private object differs");
    restoredObjects++;
  }
  console.log(
    JSON.stringify({
      encryptedBackup: target,
      databaseRestoreVerified: true,
      applicationAndAuthOnly: applicationOnly,
      privateAssetBytesRestored: restoredObjects,
      historicalTotals: restored,
      externalNetwork: false,
      authStoppedBeforeIdentityRestore: true,
    }),
  );
}

async function dataSnapshot(uri) {
  stage = "verified-TLS read-only relational export";
  const ca = await readFile(
    resolve(process.env.USERPROFILE ?? "", "Downloads/prod-ca-2021.crt"),
  );
  const database = new pg.Client({
    host: uri.hostname,
    port: 5432,
    database: "postgres",
    user: uri.username,
    password: decodeURIComponent(uri.password),
    ssl: { ca, rejectUnauthorized: true, servername: uri.hostname },
    connectionTimeoutMillis: 12000,
    statement_timeout: 20000,
    query_timeout: 22000,
  });
  try {
    await database.connect();
    await database.query("begin isolation level repeatable read read only");
    const {
      rows: [status],
    } = await database.query(
      "select current_setting('transaction_read_only') as mode",
    );
    if (status.mode !== "on")
      throw Error("Database read-only state not confirmed");
    const { rows: allTables } = await database.query(`
      select n.nspname as schema,c.relname as table
      from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
      where c.relkind in ('r','p') and (
        n.nspname='lessonlatch' or
        (n.nspname='auth' and c.relname in ('users','identities')) or
        (n.nspname='storage' and c.relname in ('buckets','objects')))
      order by n.nspname,c.relname
    `);
    const schema =
      mode === "--auth-snapshot"
        ? "auth"
        : mode === "--storage-metadata-snapshot"
          ? "storage"
          : null;
    const routinesOnly = mode === "--routine-snapshot";
    const tables = schema
      ? allTables.filter((t) => t.schema === schema)
      : routinesOnly
        ? []
        : allTables;
    if (schema && tables.length !== 2)
      throw Error("Scoped relation inventory incomplete");
    const records = [];
    const quote = pg.escapeIdentifier;
    const capture = async (name, metadata, value) => {
      const bytes = Buffer.from(value);
      const encrypted = await seal(name, bytes);
      records.push({
        name,
        ...metadata,
        bytes: bytes.length,
        sha256: digest(bytes),
        encryptedSha256: digest(encrypted),
      });
    };
    stage = "read-only relational snapshot";
    const { rows: snapshots } = routinesOnly
      ? { rows: [] }
      : await database.query(
          tables
            .map(
              (table, i) =>
                "select " +
                i +
                " as ordinal,count(*)::text as count,coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text),'[]')::text as payload from " +
                quote(table.schema) +
                "." +
                quote(table.table) +
                " r",
            )
            .join(" union all "),
        );
    stage = "read-only public and application routine inventory";
    const routines = schema
      ? null
      : (
          await database.query(`
      select count(*)::text as count,
        coalesce(jsonb_agg(jsonb_build_object('schema',n.nspname,'name',p.proname,'args',pg_get_function_identity_arguments(p.oid),
          'definition',pg_get_functiondef(p.oid),'acl',p.proacl) order by n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)),'[]')::text as payload
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid=p.pronamespace
      where n.nspname in ('lessonlatch','public') and p.prokind in ('f','p','w')
    `)
        ).rows[0];
    const {
      rows: [baseline],
    } = await database.query(policySql);
    await database.query("rollback");
    await database.end();
    stage = "encrypt and read back relational records";
    for (const snapshot of snapshots) {
      const table = tables[snapshot.ordinal];
      await capture(
        "table-" + String(snapshot.ordinal + 1).padStart(4, "0"),
        { ...table, rows: snapshot.count },
        snapshot.payload,
      );
    }
    if (routines)
      await capture(
        "table-9000",
        {
          schema: "routine-inventory",
          table: "definitions",
          rows: routines.count,
        },
        routines.payload,
      );
    await seal(
      "manifest",
      Buffer.from(
        JSON.stringify({
          ref,
          baseline: baseline.jsonb_build_object,
          records,
          relationalSnapshot: true,
        }),
      ),
    );
    console.log(
      JSON.stringify({
        encryptedRelationalSnapshot: target,
        relations: tables.length,
        publicAndApplicationRoutines: Number(routines?.count ?? 0),
      }),
    );
  } catch (error) {
    const code =
      typeof error.code === "string" && /^[A-Z0-9_]+$/.test(error.code)
        ? error.code
        : /query read timeout/i.test(error.message)
          ? "query_timeout"
          : /connection terminated|connection ended/i.test(error.message)
            ? "connection_lost"
            : "snapshot_operation_failed";
    throw Error(code);
  } finally {
    await database.end().catch(() => {});
  }
}

async function restoreDataSnapshot(manifest, verified) {
  if (!manifest.relationalSnapshot) throw Error("Relational snapshot required");
  stage = "network-disabled RAM-backed relational recovery";
  run(docker, [
    "run",
    "--rm",
    "-d",
    "--network",
    "none",
    "--pull",
    "never",
    "--log-driver",
    "none",
    "--name",
    fixture,
    "--tmpfs",
    "/var/lib/postgresql/data:rw,size=536870912",
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    image,
  ]);
  started = true;
  let ready = false;
  for (let i = 0; i < 45; i++) {
    if (
      run(docker, ["inspect", "--format", "{{.State.Health.Status}}", fixture])
        .toString()
        .trim() === "healthy"
    ) {
      ready = true;
      break;
    }
    await new Promise((done) => setTimeout(done, 1000));
  }
  if (!ready) throw Error("Disposable recovery PostgreSQL unavailable");
  const psql = (input) =>
    run(
      docker,
      [
        "exec",
        "-i",
        fixture,
        "psql",
        "-X",
        "-A",
        "-t",
        "-q",
        "-U",
        "supabase_admin",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
      ],
      { input },
    )
      .toString()
      .trim();
  psql(
    "create table public.relational_recovery(name text primary key, payload jsonb not null);",
  );
  for (const record of manifest.records) {
    const bytes = await verified(record);
    const observed = JSON.parse(
      psql(
        "insert into public.relational_recovery values('" +
          record.name +
          "'," +
          "convert_from(decode('" +
          bytes.toString("base64") +
          "','base64'),'UTF8')::jsonb);" +
          "select json_build_array(jsonb_array_length(payload),encode(sha256(convert_to(payload::text,'UTF8')),'hex'))" +
          " from public.relational_recovery where name='" +
          record.name +
          "';",
      ),
    );
    if (String(observed[0]) !== record.rows || observed[1] !== record.sha256)
      throw Error("Recovered relational payload differs");
  }
  console.log(
    JSON.stringify({
      encryptedRelationalSnapshot: target,
      verifiedPayloads: manifest.records.length,
      externalNetwork: false,
    }),
  );
}
