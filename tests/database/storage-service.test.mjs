import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const namespace = "ll-storage-test-" + randomUUID().slice(0, 12);
const db = namespace + "-db";
const storage = namespace + "-api";
const database = "lessonlatch_phase1";
const owner = "61000000-0000-4000-8000-000000000001";
const other = "61000000-0000-4000-8000-000000000002";
const secret = randomBytes(40).toString("hex");
const dbPassword = randomBytes(20).toString("hex");

function docker(args, { input, environment, tolerate = false } = {}) {
  const result = spawnSync("docker.exe", args, {
    encoding: "utf8",
    input,
    env: { ...process.env, ...environment },
    timeout: 35_000,
  });
  if (!tolerate && (result.status !== 0 || result.error)) {
    // No container environments, credentials, tokens, or full diagnostics.
    throw new Error(
      "Fixture Docker operation failed: " + args.slice(0, 2).join(" "),
    );
  }
  return result.status === 0 ? result.stdout.trim() : null;
}

const jwt = (role, sub) => {
  const encode = (value) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const body =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({
      role,
      sub,
      aud: role === "authenticated" ? "authenticated" : undefined,
      exp: Math.floor(Date.now() / 1000) + 600,
    });
  return (
    body + "." + createHmac("sha256", secret).update(body).digest("base64url")
  );
};

async function waitUntil(check, message) {
  for (let trial = 0; trial < 45; trial++) {
    if (await check()) return;
    await setTimeout(1000);
  }
  throw new Error(message);
}

const migrationDir = new URL("../../supabase/migrations/", import.meta.url);
const sql = (input) =>
  docker(
    [
      "exec",
      "-i",
      db,
      "psql",
      "-X",
      "-q",
      "-1",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "supabase_admin",
      "-d",
      database,
    ],
    { input },
  );

try {
  docker(["network", "create", namespace]);
  docker(
    [
      "run",
      "--rm",
      "-d",
      "--pull",
      "never",
      "--name",
      db,
      "--network",
      namespace,
      "-e",
      "POSTGRES_DB=" + database,
      "-e",
      "POSTGRES_PASSWORD",
      "public.ecr.aws/supabase/postgres:17.11.0.011",
    ],
    { environment: { POSTGRES_PASSWORD: dbPassword } },
  );
  await waitUntil(
    () =>
      docker(["inspect", "--format", "{{.State.Health.Status}}", db], {
        tolerate: true,
      }) === "healthy",
    "Fixture Postgres did not become healthy",
  );
  // Only the disposable database role has this randomly generated password.
  sql("alter role supabase_storage_admin password '" + dbPassword + "';");

  const serviceKey = jwt("service_role");
  const environment = {
    ANON_KEY: jwt("anon"),
    SERVICE_KEY: serviceKey,
    AUTH_JWT_SECRET: secret,
    PGRST_JWT_SECRET: secret,
    DATABASE_URL:
      "postgres://supabase_storage_admin:" +
      dbPassword +
      "@" +
      db +
      ":5432/" +
      database,
    STORAGE_BACKEND: "file",
    FILE_STORAGE_BACKEND_PATH: "/var/lib/storage",
    GLOBAL_S3_BUCKET: "lessonlatch-fixture",
    TENANT_ID: "local",
    REGION: "local",
    FILE_SIZE_LIMIT: "65536",
    ENABLE_IMAGE_TRANSFORMATION: "false",
    STORAGE_PUBLIC_URL: "http://127.0.0.1",
  };
  docker(
    [
      "run",
      "--rm",
      "-d",
      "--pull",
      "never",
      "--name",
      storage,
      "--network",
      namespace,
      "--publish",
      "127.0.0.1::5000",
      ...Object.keys(environment).flatMap((name) => ["-e", name]),
      "public.ecr.aws/supabase/storage-api:v1.88.0",
    ],
    { environment },
  );
  const binding = docker(["port", storage, "5000/tcp"]);
  assert.match(binding, /^127\.0\.0\.1:\d+$/);
  const base = "http://" + binding;
  await waitUntil(async () => {
    try {
      return (
        await fetch(base + "/status", { signal: AbortSignal.timeout(1500) })
      ).ok;
    } catch {
      return false;
    }
  }, "Fixture Storage did not become healthy");

  for (const name of readdirSync(fileURLToPath(migrationDir))
    .filter((entry) => entry.endsWith(".sql"))
    .sort()) {
    sql(readFileSync(new URL(name, migrationDir), "utf8"));
  }
  sql(readFileSync(new URL("foundation.test.sql", import.meta.url), "utf8"));
  sql(
    "insert into lessonlatch.assets(checkpoint_id,object_key,published) values " +
      "('30000000-0000-4000-8000-000000000002','fixture/real.txt',true);",
  );

  const objectPath = "/object/lessonlatch-content/fixture/real.txt";
  const upload = await fetch(base + objectPath, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "text/plain",
    },
    body: "Synthetic content",
  });
  assert.ok(
    upload.ok,
    "Paid test object could not be uploaded (HTTP " + upload.status + ")",
  );
  const sign = (user) =>
    fetch(base + "/object/sign/lessonlatch-content/fixture/real.txt", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + jwt("authenticated", user),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expiresIn: 3 }),
    });
  const denied = await sign(other);
  assert.ok(
    [400, 401, 403, 404].includes(denied.status),
    "Non-owner signing did not return an access error",
  );
  const issued = await sign(owner);
  assert.ok(issued.ok, "Owner signing failed (HTTP " + issued.status + ")");
  const payload = await issued.json();
  const signed = new URL(payload.signedURL ?? payload.signedUrl ?? "", base);
  const path = signed.pathname.replace(/^\/storage\/v1\//, "/") + signed.search;
  assert.ok(signed.searchParams.has("token"), "Expected a signed bearer token");
  const response = await fetch(base + path, { cache: "no-store" });
  assert.equal(response.status, 200, "A valid bearer URL failed");
  assert.equal(await response.text(), "Synthetic content");
  await setTimeout(4200);
  const expired = await fetch(base + path, { cache: "no-store" });
  assert.ok(
    [400, 401, 403].includes(expired.status),
    "Expired bearer URL was not denied",
  );
  console.log(
    "PASS actual isolated Supabase Storage: non-owner denied, valid bearer accepted, expired bearer denied (HTTP " +
      expired.status +
      ").",
  );
} finally {
  for (const name of [storage, db]) docker(["stop", name], { tolerate: true });
  docker(["network", "rm", namespace], { tolerate: true });
}
