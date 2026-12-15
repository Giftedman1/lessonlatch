import assert from "node:assert/strict";
import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { supabaseRootCa } from "../packages/database/src/supabase-ca.ts";
import { checkoutSandbox } from "../packages/database/src/checkout-sandbox.ts";
import {
  churnCatalogueCopy,
  churnReleaseFiles,
} from "./publish-customer-churn.mjs";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const workerId = "83000000-0000-4000-8000-000000000061";
const bucketName = "lessonlatch-content";
const accountsFile = ".env.phase6c-sandbox-accounts.local";
const configFile = ".env.phase6c-sandbox.local";
const staging = json("docs/evidence/phase5g5d/hosted-record-inventory.json");
const fiberRoot = "content/fiber-micropayments/v1.0.0/";
const registrationPath =
  "content/fiber-micropayments/proposed-registration.json";

function releasePlan() {
  const churn = churnReleaseFiles();
  const seal = json(registrationPath).sealSha256;
  assert.equal(
    seal,
    "9c2fcb333abfb1e52a6033b9e33196b6fa997bcfc39d21cc644bc3ec1c88521b",
  );
  const plan = JSON.parse(
    execFileSync(
      process.execPath,
      ["--import", "tsx", "scripts/verify-course-package.ts", registrationPath],
      { encoding: "utf8" },
    ),
  );
  const inventory = json(
    "docs/evidence/phase5g5d/storage-readback.json",
  ).objects;
  assert.equal(plan.course.id, staging.course.id);
  assert.equal(plan.protectedObjects.length, 27);
  const fiber = plan.protectedObjects.map(
    ({ checkpointId, localFile, objectKey, sha256 }) => {
      const approved = inventory.find((item) => item.objectKey === objectKey);
      assert.ok(
        approved &&
          staging.assets.some(
            (asset) =>
              asset.object_key === objectKey &&
              asset.checkpoint_id === checkpointId,
          ),
      );
      const payload = readFileSync(fiberRoot + localFile);
      assert.equal(sha(payload), sha256);
      assert.equal(sha256, approved.sha256);
      assert.equal(payload.length, approved.bytes);
      return {
        checkpointId,
        key: objectKey,
        payload,
        hash: sha256,
        type: approved.mime,
      };
    },
  );
  return { churn, fiber, seal, assets: [...churn.assets, ...fiber] };
}

function checkDbTarget(uri, ref) {
  const db = new URL(uri);
  assert.ok(
    ["postgresql:", "postgres:"].includes(db.protocol) &&
      db.password &&
      (db.port === "5432" || !db.port) &&
      db.pathname === "/postgres" &&
      !db.search &&
      !db.hash,
    "Use the sandbox PostgreSQL Session pooler URI with its password",
  );
  assert.ok(
    /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(db.hostname) &&
      db.username === "postgres." + ref,
    "Database must be the named sandbox Session pooler",
  );
  return db;
}

function passwordVerifier(password) {
  const salt = randomBytes(16);
  const salted = pbkdf2Sync(password, salt, 4096, 32, "sha256");
  const client = createHmac("sha256", salted).update("Client Key").digest();
  const stored = createHash("sha256").update(client).digest("base64");
  const server = createHmac("sha256", salted)
    .update("Server Key")
    .digest("base64");
  return (
    "SCRAM-SHA-256$4096:" +
    salt.toString("base64") +
    "$" +
    stored +
    ":" +
    server
  );
}

function localAccounts(ref) {
  if (!existsSync(accountsFile)) {
    const values = {
      LESSONLATCH_SANDBOX_PROJECT_REF: ref,
      LESSONLATCH_SANDBOX_ROLE_PASSWORD: randomBytes(24).toString("hex"),
      LESSONLATCH_WORKER_TOKEN: randomBytes(32).toString("hex"),
      ...Object.fromEntries(
        ["LEARNER_A", "LEARNER_B", "EDUCATOR", "INELIGIBLE"].flatMap(
          (label) => [
            [
              label + "_EMAIL",
              `lessonlatch-demo-${label.toLowerCase().replaceAll("_", "-")}@example.invalid`,
            ],
            [label + "_PASSWORD", randomBytes(24).toString("hex")],
          ],
        ),
      ),
    };
    writeFileSync(
      accountsFile,
      Object.entries(values)
        .map(([k, v]) => k + "=" + v)
        .join("\n") + "\n",
      { flag: "wx", mode: 0o600 },
    );
  }
  const values = parseEnv(readFileSync(accountsFile, "utf8"));
  assert.ok(
    values.LESSONLATCH_SANDBOX_PROJECT_REF === ref &&
      /^[0-9a-f]{48}$/.test(values.LESSONLATCH_SANDBOX_ROLE_PASSWORD ?? "") &&
      /^[0-9a-f]{64}$/.test(values.LESSONLATCH_WORKER_TOKEN ?? ""),
    "Sandbox account file mismatch",
  );
  return values;
}

async function provisionUsers(admin, browser, values) {
  const entries = [];
  for (const label of ["LEARNER_A", "LEARNER_B", "EDUCATOR", "INELIGIBLE"]) {
    const email = values[label + "_EMAIL"];
    const password = values[label + "_PASSWORD"];
    assert.ok(
      email?.endsWith("@example.invalid") &&
        /^[0-9a-f]{48}$/.test(password ?? ""),
    );
    const { error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    assert.ok(
      !error || error.code === "email_exists",
      "Sandbox Auth user creation failed",
    );
    const signIn = await browser.auth.signInWithPassword({ email, password });
    assert.ok(
      signIn.data.user && !signIn.error,
      "Sandbox Auth identity verification failed",
    );
    entries.push([label, signIn.data.user.id]);
    await browser.auth.signOut({ scope: "local" });
  }
  return Object.fromEntries(entries);
}

async function apply(ref, release) {
  assert.match(ref ?? "", /^[a-z0-9]{20}$/);
  assert.notEqual(
    ref,
    "jrnwogugiyeofmuzmwtx",
    "The historical project is prohibited",
  );
  execFileSync("git", ["check-ignore", configFile, accountsFile], {
    stdio: "ignore",
  });
  const config = parseEnv(readFileSync(configFile, "utf8"));
  const authUrl = "https://" + ref + ".supabase.co";
  const publicKey = config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const secret = config.LESSONLATCH_SANDBOX_ADMIN_KEY;
  assert.ok(
    publicKey?.startsWith("sb_publishable_") &&
      secret?.startsWith("sb_secret_"),
  );
  const uri = checkDbTarget(config.LESSONLATCH_SANDBOX_ADMIN_DATABASE_URL, ref);
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const browser = createClient(authUrl, publicKey, options);
  const admin = createClient(authUrl, secret, options);
  const response = await fetch(authUrl + "/auth/v1/settings", {
    headers: { apikey: publicKey },
  });
  assert.ok(
    response.ok && (await response.json()).disable_signup === true,
    "Disable public registration in the sandbox Auth dashboard first",
  );
  const authCheck = await admin.auth.admin.listUsers({ perPage: 1 });
  assert.ok(!authCheck.error, "Sandbox admin key verification failed");
  const values = localAccounts(ref);
  const runtime = new URL(uri);
  runtime.username = "lessonlatch_demo." + ref;
  runtime.password = values.LESSONLATCH_SANDBOX_ROLE_PASSWORD;
  assert.equal(
    checkoutSandbox({
      LESSONLATCH_SANDBOX_PROJECT_REF: ref,
      NEXT_PUBLIC_SUPABASE_URL: authUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey,
      LESSONLATCH_HOSTED_READ_ONLY: "1",
      LESSONLATCH_DATABASE_URL: runtime.href,
    }).mode,
    "sandbox",
  );
  const connect = (url) =>
    new pg.Client({
      host: url.hostname,
      port: Number(url.port || 5432),
      database: "postgres",
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      ssl: {
        ca: supabaseRootCa,
        rejectUnauthorized: true,
        servername: url.hostname,
      },
      connectionTimeoutMillis: 15000,
      statement_timeout: 30000,
    });
  const db = connect(uri);
  await db.connect();
  try {
    await db.query("select pg_advisory_lock(606030061)");
    const {
      rows: [existing],
    } = await db.query(
      "select to_regclass('lessonlatch.demo_setup') is not null as marked," +
        " to_regnamespace('lessonlatch') is not null as has_schema," +
        " exists(select 1 from auth.users) as has_users",
    );
    if (existing.marked) {
      const {
        rows: [marker],
      } = await db.query(
        "select project_ref, seal from lessonlatch.demo_setup",
      );
      assert.deepEqual(marker, { project_ref: ref, seal: release.seal });
    } else {
      assert.ok(
        !existing.has_schema && !existing.has_users,
        "Expected an empty sandbox project",
      );
      await db.query("begin");
      try {
        for (const file of readdirSync("supabase/migrations")
          .sort()
          .filter((name) =>
            /^202612(11\d{4}|120007|120008)_.+\.sql$/.test(name),
          ))
          await db.query(readFileSync("supabase/migrations/" + file, "utf8"));
        for (const file of [
          "202612120014_hosted_budget_write_guard.sql",
          "202612120015_hosted_progress_write_guard.sql",
        ])
          await db.query(readFileSync("supabase/proposed/" + file, "utf8"));
        await db.query(
          readFileSync("supabase/sandbox/permissions.sql", "utf8"),
        );
        await db.query(
          "alter role lessonlatch_demo password '" +
            passwordVerifier(values.LESSONLATCH_SANDBOX_ROLE_PASSWORD) +
            "'",
        );
        await db.query(
          "create table lessonlatch.demo_setup(project_ref text primary key,seal text not null)",
        );
        await db.query("insert into lessonlatch.demo_setup values($1,$2)", [
          ref,
          release.seal,
        ]);
        await db.query("commit");
      } catch (error) {
        await db.query("rollback");
        throw error;
      }
    }

    const bucket = admin.storage.from(bucketName);
    for (const item of release.assets) {
      let object = await bucket.download(item.key);
      if (object.error) {
        const { error } = await bucket.upload(item.key, item.payload, {
          contentType: item.type,
          upsert: false,
        });
        assert.ok(!error, "Create-only sandbox asset upload failed");
        object = await bucket.download(item.key);
      }
      assert.ok(object.data && !object.error, "Sandbox asset read-back failed");
      assert.equal(
        sha(Buffer.from(await object.data.arrayBuffer())),
        item.hash,
      );
    }
    const people = await provisionUsers(admin, browser, values);
    await db.query("begin");
    try {
      await installCatalogue(db, release);
      await db.query(
        "update lessonlatch.educators set auth_user_id=$1 where id=$2",
        [people.EDUCATOR, staging.course.educator_id],
      );
      await db.query(
        "insert into lessonlatch.simulation_members values ($1),($2) on conflict do nothing",
        [people.LEARNER_A, people.LEARNER_B],
      );
      await db.query(
        "insert into lessonlatch.workers (id,program_id,enabled) values ($1,(lessonlatch.sim_program()).id,true) on conflict do nothing",
        [workerId],
      );
      const {
        rows: [state],
      } = await db.query(
        "select (select count(*)::int from lessonlatch.programs where mode='pudge') as actual," +
          "(select count(*)::int from lessonlatch.simulation_members) as members," +
          "(select count(*)::int from auth.users) as users," +
          "(select count(*)::int from lessonlatch.assets where published) as assets," +
          "(select not public from storage.buckets where id=$1) as private," +
          "(select count(*)::int from lessonlatch.intents) as orders",
        [bucketName],
      );
      assert.deepEqual(state, {
        actual: 0,
        members: 2,
        users: 4,
        assets: release.assets.length,
        private: true,
        orders: 0,
      });
      await db.query(
        "update lessonlatch.programs set checkout_enabled=true,suggested_budget=30000000 where id=(lessonlatch.sim_program()).id",
      );
      await db.query("commit");
    } catch (error) {
      await db.query("rollback");
      throw error;
    }

    const app = connect(runtime);
    try {
      await app.connect();
      const {
        rows: [access],
      } = await app.query(
        "select lessonlatch.demo_member($1) as member, lessonlatch.demo_member($2) as outsider," +
          "has_function_privilege(current_user,'lessonlatch.pudge_confirm(uuid,uuid,text)','execute') as actual," +
          "has_function_privilege(current_user,'lessonlatch.set_checkpoint_progress_for_learner(uuid,uuid)','execute') as progress," +
          "has_function_privilege('authenticated','lessonlatch.demo_authorize_budget(uuid,bigint)','execute') as direct",
        [people.LEARNER_A, people.INELIGIBLE],
      );
      assert.deepEqual(access, {
        member: true,
        outsider: false,
        actual: false,
        progress: false,
        direct: false,
      });
    } finally {
      await app.end();
    }
    const catalogue = await browser.rpc("demo_catalog");
    assert.ok(!catalogue.error);
    assert.deepEqual(
      catalogue.data.map((c) => [c.slug, Number(c.fullCents)]).sort(),
      [
        ["customer-churn-analysis", 1200],
        ["fiber-micropayments", 1400],
      ],
    );
    console.log(
      JSON.stringify({
        sandbox: ref,
        courses: 2,
        privateObjectsVerified: release.assets.length,
        members: 2,
        educator: 1,
        outsider: 1,
        actualPrograms: 0,
        orders: 0,
      }),
    );
  } finally {
    await db.end();
  }
}

async function installCatalogue(db, release) {
  const course = staging.course;
  await db.query(
    "insert into lessonlatch.courses(id,slug,title,summary,educator_id,published) values($1,$2,$3,$4,$5,false) on conflict(id) do nothing",
    [course.id, course.slug, course.title, course.summary, course.educator_id],
  );
  for (const part of staging.checkpoints)
    await db.query(
      "insert into lessonlatch.checkpoints(id,course_id,ordinal,title,summary,is_preview) values($1,$2,$3,$4,$5,$6) on conflict(id) do nothing",
      [
        part.id,
        part.course_id,
        part.ordinal,
        part.title,
        part.summary,
        part.is_preview,
      ],
    );
  const version = staging.priceVersions[0];
  await db.query(
    "insert into lessonlatch.price_versions(id,course_id,full_cents,full_shannons,commission_bps) values ($1,$2,$3,$4,$5) on conflict(id) do nothing",
    [
      version.id,
      course.id,
      version.full_cents,
      version.full_shannons,
      version.commission_bps,
    ],
  );
  const {
    rows: [already],
  } = await db.query(
    "select published from lessonlatch.price_versions where id=$1",
    [version.id],
  );
  if (!already.published) {
    for (const price of staging.checkpointPrices)
      await db.query(
        "insert into lessonlatch.checkpoint_prices values($1,$2,$3,$4,$5)",
        [
          version.id,
          price.course_id,
          price.checkpoint_id,
          price.cents,
          price.shannons,
        ],
      );
    await db.query(
      "update lessonlatch.price_versions set published=true where id=$1",
      [version.id],
    );
  }
  await db.query("update lessonlatch.courses set summary=$2 where id=$1", [
    release.churn.manifest.course.id,
    churnCatalogueCopy.summary,
  ]);
  for (const checkpoint of release.churn.manifest.checkpoints)
    await db.query(
      "update lessonlatch.checkpoints set summary=$2 where id=$1",
      [checkpoint.id, churnCatalogueCopy[checkpoint.key]],
    );
  for (const asset of release.assets)
    await db.query(
      "insert into lessonlatch.assets(checkpoint_id,object_key,published) values($1,$2,true) on conflict(object_key) do nothing",
      [asset.checkpointId, asset.key],
    );
  await db.query("update lessonlatch.courses set published=true where id=$1", [
    course.id,
  ]);
}

try {
  const plan = releasePlan();
  if (process.argv[2] === "--apply") await apply(process.argv[3], plan);
  else {
    assert.equal(process.argv[2], "--plan");
    console.log(
      JSON.stringify({
        courses: 2,
        churnObjects: plan.churn.assets.length,
        fiberObjects: plan.fiber.length,
        fiberSeal: plan.seal,
      }),
    );
  }
} catch (error) {
  // Never print URL, API bodies, passwords, role statements, or raw DB errors.
  console.error(
    "Sandbox setup stopped:",
    error.code ?? error.name,
    error.code && error.code !== "ERR_ASSERTION"
      ? ""
      : error.name === "AssertionError"
        ? error.message.split("\n")[0]
        : "",
  );
  process.exitCode = 1;
}
