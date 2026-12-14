import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { parseEnv } from "node:util";
import pg from "pg";
import { supabaseRootCa } from "../packages/database/src/supabase-ca.ts";
import { createClient } from "@supabase/supabase-js";

const ref = "jrnwogugiyeofmuzmwtx";
const project = "https://" + ref + ".supabase.co";
const adminPath = ".env.supabase-admin.local";
const webPath = "apps/web/.env.local";
const workerPath = "apps/worker/.env.local";
const testPath = ".env.supabase-test.local";
const workerId = "83000000-0000-4000-8000-000000000001";
const snapshot = (path) =>
  existsSync(path) ? parseEnv(readFileSync(path, "utf8")) : {};
const save = (path, values) => {
  if (!existsSync(path)) writeFileSync(path, "", { flag: "wx", mode: 0o600 });
  const current = snapshot(path);
  for (const [name, value] of Object.entries(values)) {
    if (current[name] && current[name] !== value)
      throw new Error("LOCAL_VALUE_CONFLICT");
  }
  // Only update this generated file's named values, preserving other local settings and comments.
  let text = readFileSync(path, "utf8").trimEnd();
  for (const [name, value] of Object.entries(values)) {
    const line = name + "=" + JSON.stringify(value);
    const re = new RegExp("^" + name + "=.*$", "m");
    text = re.test(text) ? text.replace(re, () => line) : text + "\n" + line;
  }
  writeFileSync(path, text.trimStart() + "\n", { mode: 0o600 });
};

let step = "credentials";
let db;
try {
  const admin = snapshot(adminPath);
  const web = snapshot(webPath);
  if (!admin.LESSONLATCH_MIGRATION_DATABASE_URL)
    throw new Error("MIGRATION_URI_MISSING");
  if (web.NEXT_PUBLIC_SUPABASE_URL !== project)
    throw new Error("WEB_URL_MISMATCH");
  if (!web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_"))
    throw new Error("PUBLISHABLE_KEY_MISSING");
  const url = new URL(admin.LESSONLATCH_MIGRATION_DATABASE_URL);
  const isPooler =
    /^aws-[0-9]+-eu-central-1\.pooler\.supabase\.com$/.test(url.hostname) &&
    url.username === "postgres." + ref;
  const isDirect =
    url.hostname === "db." + ref + ".supabase.co" &&
    url.username === "postgres";
  if (
    !(isPooler || isDirect) ||
    !["5432", ""].includes(url.port) ||
    url.pathname !== "/postgres" ||
    !url.password
  ) {
    throw new Error("ADMIN_TARGET_MISMATCH");
  }
  const options = (target) => ({
    host: target.hostname,
    port: Number(target.port || 5432),
    database: "postgres",
    user: decodeURIComponent(target.username),
    password: decodeURIComponent(target.password),
    ssl: {
      ca: supabaseRootCa,
      rejectUnauthorized: true,
      servername: target.hostname,
    },
    connectionTimeoutMillis: 12_000,
    statement_timeout: 30_000,
  });

  step = "publishable key";
  const browser = createClient(
    project,
    web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  // This endpoint is valid before application migrations and never takes admin credentials.
  const health = await fetch(project + "/auth/v1/settings", {
    headers: { apikey: web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
    signal: AbortSignal.timeout(10_000),
  });
  if (!health.ok) throw new Error("PUBLISHABLE_KEY_REJECTED");

  const reconnect = async () => {
    const client = new pg.Client(options(url));
    client.on("error", () => {});
    try {
      await client.connect();
      return client;
    } catch (error) {
      await client.end().catch(() => undefined);
      throw error;
    }
  };

  step = "verified Postgres connection";
  db = new pg.Client(options(url));
  await db.connect();
  const platform = (
    await db.query(`select current_database() = 'postgres' as expected_database,
    current_user='postgres' as expected_role, to_regclass('auth.users') is not null as auth_ready,
    to_regclass('storage.buckets') is not null as storage_ready`)
  ).rows[0];
  if (Object.values(platform).some((value) => !value))
    throw new Error("DATABASE_IDENTITY_MISMATCH");
  console.log(
    "Verified project API and PostgreSQL using " +
      (isPooler ? "session pooler" : "direct connection") +
      ".",
  );

  if (process.argv.includes("--apply-phase4d-010")) {
    step = "approved Phase 4D migration";
    const { migratePhase4D } = await import("./migrate-phase4d.mjs");
    await migratePhase4D(db);
  } else if (process.argv.includes("--apply-phase4d-011")) {
    if (process.argv.slice(2).length !== 1)
      throw new Error("EXACT_PHASE4D_011_COMMAND_REQUIRED");
    step = "approved independent Pudge migration";
    const { migrateIndependentPudge } =
      await import("./migrate-independent-pudge.mjs");
    await migrateIndependentPudge(db, web);
  } else if (process.argv.includes("--apply-phase4e-012")) {
    if (process.argv.slice(2).length !== 1)
      throw new Error("EXACT_PHASE4E_012_COMMAND_REQUIRED");
    step = "approved Phase 4E migration";
    const { migratePudgeUpgrade } = await import("./migrate-pudge-upgrade.mjs");
    await migratePudgeUpgrade(db, web);
  } else if (process.argv.includes("--publish-customer-churn-v1.0.0")) {
    if (process.argv.slice(2).length !== 1)
      throw new Error("EXACT_CONTENT_PUBLICATION_COMMAND_REQUIRED");
    step = "approved Customer Churn v1.0.0 content publication";
    if (!admin.LESSONLATCH_SUPABASE_ADMIN_KEY?.startsWith("sb_secret_"))
      throw new Error("ADMIN_KEY_REQUIRED");
    const privileged = createClient(
      project,
      admin.LESSONLATCH_SUPABASE_ADMIN_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { publishCustomerChurn } =
      await import("./publish-customer-churn.mjs");
    await publishCustomerChurn({ db, browser, privileged, web });
  } else if (process.argv.includes("--verify-phase4e-launcher")) {
    if (process.argv.slice(2).length !== 1)
      throw new Error("EXACT_PHASE4E_VERIFY_COMMAND_REQUIRED");
    step = "read-only Phase 4E launcher verification";
    const { verifyUpgradeBaseline, verifyUpgradeConfiguration } =
      await import("./migrate-pudge-upgrade.mjs");
    await db.query("begin read only");
    try {
      console.log(
        JSON.stringify({
          baseline: await verifyUpgradeBaseline(db),
          scope: await verifyUpgradeConfiguration(db),
        }),
      );
    } finally {
      await db.query("rollback");
    }
  } else if (
    process.argv.includes("--operate-independent-full-course-window")
  ) {
    step = "single independent full-course browser window";
    const { operateIndependentBrowserWindow } =
      await import("./operate-independent-browser-window.mjs");
    const fullCourseLearner = process.env.LESSONLATCH_PHASE4F_LEARNER_UUID;
    if (!fullCourseLearner) throw new Error("PHASE4F_LEARNER_UUID_REQUIRED");
    await operateIndependentBrowserWindow({
      db,
      snapshot,
      webPath,
      reconnect,
      fullCourseLearner,
    });
  } else if (process.argv.includes("--operate-independent-upgrade-window")) {
    if (process.argv.slice(2).length !== 1)
      throw new Error("EXACT_PHASE4E_WINDOW_COMMAND_REQUIRED");
    step = "single independent upgrade browser window";
    const { operateIndependentBrowserWindow } =
      await import("./operate-independent-browser-window.mjs");
    await operateIndependentBrowserWindow({
      db,
      snapshot,
      webPath,
      upgrade: true,
      reconnect,
      resumeUntil: process.env.LESSONLATCH_PUDGE_RESUME_UNTIL,
    });
  } else if (process.argv.includes("--operate-independent-browser-window")) {
    if (process.argv.slice(2).length !== 1)
      throw new Error("EXACT_BROWSER_WINDOW_COMMAND_REQUIRED");
    step = "single independent browser acceptance window";
    const { operateIndependentBrowserWindow } =
      await import("./operate-independent-browser-window.mjs");
    await operateIndependentBrowserWindow({ db, snapshot, webPath, reconnect });
  } else if (process.argv.includes("--verify-independent-pudge")) {
    step = "hosted disarmed independent Pudge verification";
    const { verifyIndependentPudge } =
      await import("./migrate-independent-pudge.mjs");
    await verifyIndependentPudge(db);
  } else if (process.argv.includes("--configure-independent-pudge")) {
    step = "disarmed independent Pudge registration";
    if (!admin.LESSONLATCH_SUPABASE_ADMIN_KEY?.startsWith("sb_secret_"))
      throw new Error("ADMIN_KEY_REQUIRED");
    const privileged = createClient(
      project,
      admin.LESSONLATCH_SUPABASE_ADMIN_KEY,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      },
    );
    const { registerIndependentPudge } =
      await import("./register-independent-pudge.mjs");
    await registerIndependentPudge({
      db,
      browser,
      privileged,
      snapshot,
      save,
      testPath,
      webPath,
    });
  } else if (process.argv.includes("--disarm-pudge")) {
    step = "disarm actual Testnet";
    await db.query("begin");
    try {
      await db.query("select pg_advisory_xact_lock(60421301)");
      await db.query(
        "update lessonlatch.programs set checkout_enabled=false where id=(lessonlatch.pudge_program()).id",
      );
      await db.query(
        "update lessonlatch.pudge_window as w set armed_until=clock_timestamp() where coalesce(to_jsonb(w)->>'program_id',(lessonlatch.pudge_program()).id::text)=(lessonlatch.pudge_program()).id::text",
      );
      await db.query("commit");
      console.log(
        "Pudge admission and new execution permits disabled. Read-only reconciliation remains available.",
      );
    } catch (error) {
      await db.query("rollback");
      throw error;
    }
  } else if (process.argv.includes("--arm-pudge")) {
    step = "arm bounded Pudge acceptance";
    await db.query("begin");
    try {
      await db.query("select pg_advisory_xact_lock(60421301)");
      const {
        rows: [state],
      } = await db.query(`
        select (select count(*) from lessonlatch.pudge_slots s where coalesce(to_jsonb(s)->>'program_id',(lessonlatch.pudge_program()).id::text)=(lessonlatch.pudge_program()).id::text)=3 as assigned,
          not exists(select 1 from lessonlatch.pudge_slots s where coalesce(to_jsonb(s)->>'program_id',(lessonlatch.pudge_program()).id::text)=(lessonlatch.pudge_program()).id::text and intent_id is not null) as untouched,
          not exists(select 1 from lessonlatch.pudge_window w where coalesce(to_jsonb(w)->>'program_id',(lessonlatch.pudge_program()).id::text)=(lessonlatch.pudge_program()).id::text) as first_window,
          exists(select 1 from lessonlatch.workers w where w.program_id=(lessonlatch.pudge_program()).id
            and w.enabled and w.simulation_heartbeat_at>clock_timestamp()-interval '10 seconds') as worker_ready
      `);
      if (Object.values(state).some((value) => !value))
        throw new Error("PUDGE_ARM_CONDITIONS");
      await db.query(
        "insert into lessonlatch.pudge_window values(true,clock_timestamp()+interval '25 minutes')",
      );
      await db.query(
        "update lessonlatch.programs set checkout_enabled=true where id=(lessonlatch.pudge_program()).id",
      );
      await db.query("commit");
      console.log(
        "Armed the original three-slot acceptance window for 25 minutes.",
      );
    } catch (error) {
      await db.query("rollback");
      throw error;
    }
  } else if (process.argv.includes("--phase4-evidence")) {
    step = "phase 4 evidence";
    await db.query("begin read only");
    try {
      const {
        rows: [control],
      } = await db.query(`
        select lessonlatch.pudge_armed() as armed,
          (lessonlatch.pudge_program()).checkout_enabled as checkout_enabled,
          (lessonlatch.pudge_program()).global_held::text as held_shannons,
          (lessonlatch.pudge_program()).global_settled::text as settled_shannons,
          (select count(*)::int from lessonlatch.payer_gates g where g.genesis=(lessonlatch.pudge_program()).genesis
            and g.payer_identity=(lessonlatch.pudge_program()).payer_identity) as route_payer_gates,
          (select count(*)::int from lessonlatch.intents i
            where i.program_id=(lessonlatch.pudge_program()).id and i.status='pending') as pending_orders,
          (lessonlatch.pudge_next()).slot as next_eligible_slot
      `);
      const { rows } = await db.query(`
        select s.slot,i.id as purchase_reference,r.intent_id as receipt_reference,
          a.state,a.genesis,coalesce(r.payment_hash,a.invoice_hash) as payment_hash,
          (select j.available_at='infinity'::timestamptz from lessonlatch.jobs j where j.intent_id=i.id) as worker_parked,
          (select count(*)::int from lessonlatch.payer_gates g where g.intent_id=i.id) as purchase_payer_gates,
          q.principal::text as quoted_principal_shannons,r.principal::text as principal_shannons,
          q.fee_cap::text as maximum_fee_shannons,
          reserve.principal_held::text as principal_held_shannons,reserve.fee_held::text as fee_held_shannons,
          (select count(*)::int from lessonlatch.permits where intent_id=i.id and action='issue') as issue_permits,
          (select a.granted_at from lessonlatch.permits a where a.intent_id=i.id and a.action='issue') as issue_permit_granted_at,
          (select a.execute_by from lessonlatch.permits a where a.intent_id=i.id and a.action='issue') as issue_permit_execute_by,
          (select coalesce(jsonb_agg(jsonb_build_object('kind',e.evidence->>'kind','action',e.evidence->>'action',
            'status',coalesce(e.evidence#>>'{receipt,status}',e.evidence->>'state'),'diagnostic',e.evidence->>'diagnostic','candidate_hash',e.evidence->>'candidateHash','recorded_at',e.recorded_at)
            order by e.recorded_at),'[]'::jsonb) from lessonlatch.pudge_observations e where e.intent_id=i.id) as observation_summary,
          r.payer_fee::text as routing_fee_shannons,r.reference_cents::text,r.commission_cents::text,
          r.commission_shannons::text,r.merchant_paid_at,
          (select e.evidence->>'state' from lessonlatch.pudge_observations e
            where e.intent_id=i.id and e.evidence->>'kind'='payer' and e.evidence->>'drained'='true'
            order by e.recorded_at desc limit 1) as authoritative_payer_status,
          (select e.evidence#>>'{receipt,status}' from lessonlatch.pudge_observations e
            where e.intent_id=i.id and e.evidence#>>'{receipt,status}'='Paid'
            order by e.recorded_at desc limit 1) as merchant_status,
          (select count(*)::int from lessonlatch.entitlements where receipt_id=i.id) as entitlements,
          (select count(*)::int from lessonlatch.permits where intent_id=i.id and action='send') as send_permits
        from lessonlatch.pudge_slots s left join lessonlatch.intents i on i.id=s.intent_id
        left join lessonlatch.attempts a on a.intent_id=i.id left join lessonlatch.receipts r on r.intent_id=i.id
        left join lessonlatch.quotes q on q.id=i.quote_id left join lessonlatch.reservations reserve on reserve.intent_id=i.id
        where coalesce(to_jsonb(s)->>'program_id',(lessonlatch.pudge_program()).id::text)=(lessonlatch.pudge_program()).id::text
        order by s.slot
      `);
      console.log(JSON.stringify({ control, slots: rows }, null, 2));
    } finally {
      await db.query("rollback");
    }
  } else if (process.argv.includes("--review-simulator")) {
    step = "read-only operator review";
    await db.query("begin read only");
    try {
      const { rows } = await db.query(`
        select i.id as "purchaseId", i.confirmed_at as "submittedAt",
          a.review_after as "reviewAfter", r.principal_held::text as "principalHeldShannons",
          r.fee_held::text as "feeHeldShannons"
        from lessonlatch.intents i
        join lessonlatch.attempts a on a.intent_id=i.id
        join lessonlatch.reservations r on r.intent_id=i.id
        where i.program_id=(lessonlatch.sim_program()).id and i.status='pending'
          and (a.state='issuance_unknown' or
               (a.state in ('dispatching','in_flight','reconciling') and a.review_after<=now()))
        order by i.confirmed_at limit 100
      `);
      console.log(JSON.stringify({ simulatedReview: rows }));
    } finally {
      await db.query("rollback");
    }
  } else {
    step = "checked migrations";
    const directory = "supabase/migrations";
    const names = readdirSync(directory)
      .filter((name) => /^\d{12}_[a-z_]+\.sql$/.test(name))
      .sort();
    if (names.length < 4) throw new Error("MIGRATION_FILES_MISSING");
    await db.query("begin");
    try {
      await db.query("select pg_advisory_xact_lock(611202603)");
      const baseline = (
        await db.query(`select to_regnamespace('lessonlatch') is not null as schema_exists,
      to_regclass('lessonlatch_setup.migrations') is not null as history_exists`)
      ).rows[0];
      if (baseline.schema_exists && !baseline.history_exists)
        throw new Error("UNRECORDED_EXISTING_SCHEMA");
      await db.query(`create schema if not exists supabase_migrations;
      create table if not exists supabase_migrations.schema_migrations
        (version text primary key, statements text[], name text);
      alter table supabase_migrations.schema_migrations add column if not exists statements text[];
      alter table supabase_migrations.schema_migrations add column if not exists name text;
      create schema if not exists lessonlatch_setup;
      revoke all on schema lessonlatch_setup from public, anon, authenticated;
      create table if not exists lessonlatch_setup.migrations
        (filename text primary key, sha256 text not null, applied_at timestamptz not null default now());`);
      const applied = new Map(
        (
          await db.query(
            "select filename,sha256 from lessonlatch_setup.migrations",
          )
        ).rows.map(({ filename, sha256 }) => [filename, sha256]),
      );
      const approvedUpgrade = "202612120012_pudge_learn_to_own.sql";
      if (applied.has(approvedUpgrade)) names.push(approvedUpgrade);
      if ([...applied].some(([name]) => !names.includes(name)))
        throw new Error("UNRECOGNIZED_MIGRATION_HISTORY");
      const standard = new Set(
        (
          await db.query(
            "select version from supabase_migrations.schema_migrations",
          )
        ).rows.map((row) => row.version),
      );
      if (standard.has("202612120012") !== applied.has(approvedUpgrade))
        throw new Error("SUPABASE_MIGRATION_HISTORY_MISMATCH");
      for (const name of names) {
        if (standard.has(name.split("_", 1)[0]) !== applied.has(name))
          throw new Error("SUPABASE_MIGRATION_HISTORY_MISMATCH");
      }
      let added = 0;
      for (const name of names) {
        const source =
          name === approvedUpgrade ? "supabase/proposed" : directory;
        const sql = readFileSync(source + "/" + name, "utf8");
        const digest = createHash("sha256")
          .update(sql.replaceAll("\r\n", "\n"))
          .digest("hex");
        if (applied.has(name)) {
          if (applied.get(name) !== digest)
            throw new Error("MIGRATION_CHECKSUM_CHANGED");
          continue;
        }
        if (name === "202612120011_independent_pudge_acceptance.sql")
          throw new Error("INDEPENDENT_PUDGE_MIGRATION_REQUIRES_APPROVAL");
        await db.query(sql);
        const separator = name.indexOf("_");
        await db.query(
          "insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)",
          [name.slice(0, separator), name.slice(separator + 1, -4), [sql]],
        );
        await db.query(
          "insert into lessonlatch_setup.migrations(filename,sha256) values($1,$2)",
          [name, digest],
        );
        added++;
      }
      const checks = (
        await db.query(`select
      exists(select 1 from storage.buckets where id='lessonlatch-content' and not public) as private_bucket,
      not exists(select 1 from lessonlatch.programs where mode='pudge' and checkout_enabled) as no_live_checkout,
      not has_function_privilege('anon','lessonlatch.claim_job(uuid)','EXECUTE') as anon_denied,
      not has_function_privilege('authenticated','lessonlatch.confirm_purchase(uuid,uuid,text,boolean)','EXECUTE') as authenticated_denied,
      not has_table_privilege('lessonlatch_app','lessonlatch.intents','SELECT') as app_raw_intents_denied,
      (select relrowsecurity from pg_class where oid='lessonlatch.entitlements'::regclass) as entitlements_rls`)
      ).rows[0];
      if (Object.values(checks).some((value) => !value))
        throw new Error("PERMISSION_CHECK_FAILED");
      await db.query("commit");
      console.log(
        "Applied " +
          added +
          " migrations. Verified " +
          names.length +
          " checksums, private Storage and core privileges.",
      );
    } catch (error) {
      await db.query("rollback").catch(() => undefined);
      throw error;
    }
    const catalog = await browser.rpc("demo_catalog");
    if (
      catalog.error ||
      !Array.isArray(catalog.data) ||
      catalog.data.length !== 1
    )
      throw new Error("PUBLISHED_CATALOG_UNAVAILABLE");

    if (process.argv.includes("--configure-pudge")) {
      step = "dedicated Testnet fixtures";
      if (!admin.LESSONLATCH_SUPABASE_ADMIN_KEY?.startsWith("sb_secret_"))
        throw new Error("ADMIN_KEY_REQUIRED");
      const privileged = createClient(
        project,
        admin.LESSONLATCH_SUPABASE_ADMIN_KEY,
        {
          auth: { persistSession: false, autoRefreshToken: false },
        },
      );
      const settings = snapshot(testPath);
      const users = [];
      for (const slot of ["PUDGE_A", "PUDGE_B"]) {
        const prefix = "LESSONLATCH_TEST_" + slot;
        const email =
          settings[prefix + "_EMAIL"] ??
          "lessonlatch-" +
            slot.toLowerCase().replace("_", "-") +
            "@example.invalid";
        const password =
          settings[prefix + "_PASSWORD"] ??
          randomBytes(24).toString("base64url");
        save(testPath, {
          [prefix + "_EMAIL"]: email,
          [prefix + "_PASSWORD"]: password,
        });
        let login = await browser.auth.signInWithPassword({ email, password });
        if (login.error) {
          const provision = await privileged.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
          });
          if (provision.error) throw new Error("PUDGE_ACCOUNT_SETUP_FAILED");
          login = await browser.auth.signInWithPassword({ email, password });
        }
        if (login.error || login.data.user?.email !== email)
          throw new Error("PUDGE_ACCOUNT_LOGIN_FAILED");
        users.push(login.data.user.id);
      }
      const actualWorker = "83000000-0000-4000-8000-000000000002";
      const localWorker = "apps/worker/.env.pudge.local";
      const token =
        snapshot(localWorker).LESSONLATCH_PUDGE_WORKER_TOKEN ??
        randomBytes(32).toString("hex");
      if (
        !/^[a-f0-9]{64}$/.test(token) ||
        token === web.LESSONLATCH_WORKER_TOKEN
      )
        throw new Error("PUDGE_TOKEN_SCOPE");
      save(localWorker, {
        LESSONLATCH_PUDGE_WORKER_TOKEN: token,
        LESSONLATCH_PUDGE_WORKER_API_URL: "http://127.0.0.1:3000",
      });
      save(webPath, {
        LESSONLATCH_PUDGE_WORKER_TOKEN: token,
        LESSONLATCH_PUDGE_WORKER_ID: actualWorker,
      });
      await db.query("begin");
      try {
        const { rows } = await db.query(
          "select slot,learner_id from lessonlatch.pudge_slots s where coalesce(to_jsonb(s)->>'program_id',(lessonlatch.pudge_program()).id::text)=(lessonlatch.pudge_program()).id::text order by slot",
        );
        const expected = [users[0], users[0], users[1]];
        if (rows.length === 0)
          await db.query(
            "insert into lessonlatch.pudge_slots(slot,learner_id) values(1,$1),(2,$1),(3,$2)",
            users,
          );
        else if (
          rows.length !== 3 ||
          rows.some((row, index) => row.learner_id !== expected[index])
        )
          throw new Error("PUDGE_COHORT_CONFLICT");
        await db.query(
          `
          insert into lessonlatch.workers(id,program_id,enabled)
          select $1,id,true from lessonlatch.pudge_program() where id is not null
          on conflict(id) do update set enabled=true where workers.program_id=excluded.program_id
        `,
          [actualWorker],
        );
        await db.query("commit");
      } catch (error) {
        await db.query("rollback");
        throw error;
      }
      console.log(
        "Verified two dedicated Testnet learners and registered their scoped worker. Admission is disabled.",
      );
    }
    if (process.argv.includes("--verify-rls")) {
      step = "hosted transactional permissions proof";
      await db.query("begin");
      try {
        // Hold the settlement lock so the rollback-only fixture cannot interact
        // with a connected worker or an active hosted purchase.
        await db.query("select pg_advisory_xact_lock(60421301)");
        const active = await db.query(`
        select exists(select 1 from lessonlatch.intents
          where program_id=(lessonlatch.sim_program()).id and status='pending') as pending
      `);
        if (active.rows[0]?.pending)
          throw new Error("SIMULATION_REVIEW_IN_PROGRESS");
        await db.query(
          "update lessonlatch.programs set checkout_enabled=false where id=(lessonlatch.sim_program()).id",
        );
        await db.query(
          "update lessonlatch.workers set simulation_heartbeat_at=null where program_id=(lessonlatch.sim_program()).id",
        );
        for (const file of [
          "foundation.test.sql",
          "simulated-checkout.test.sql",
        ]) {
          await db.query(readFileSync("tests/database/" + file, "utf8"));
        }
      } finally {
        await db.query("rollback");
      }
      console.log(
        "Verified hosted cross-account RLS, Storage policy, role scope and simulation transactions. Fixture changes rolled back.",
      );
    }

    if (process.argv.includes("--configure-simulation")) {
      step = "test accounts";
      if (!admin.LESSONLATCH_SUPABASE_ADMIN_KEY?.startsWith("sb_secret_")) {
        console.log(
          "Admin key absent. Create test users through Auth before configuring the simulator.",
        );
      } else {
        const privileged = createClient(
          project,
          admin.LESSONLATCH_SUPABASE_ADMIN_KEY,
          { auth: { persistSession: false, autoRefreshToken: false } },
        );
        const current = snapshot(testPath);
        // Local test passwords are stored only in the ignored test credential file.
        const users = {};
        for (const slot of [
          "OWNER",
          "OTHER",
          "EDUCATOR",
          ...(process.argv.includes("--include-browser-fixture")
            ? ["BROWSER"]
            : []),
        ]) {
          const emailKey = "LESSONLATCH_TEST_" + slot + "_EMAIL";
          const passwordKey = "LESSONLATCH_TEST_" + slot + "_PASSWORD";
          const email =
            current[emailKey] ??
            "lessonlatch-" + slot.toLowerCase() + "@example.invalid";
          const password =
            current[passwordKey] ?? randomBytes(24).toString("base64url");
          // Write before account creation so a lost response can be recovered by sign-in.
          save(testPath, { [emailKey]: email, [passwordKey]: password });
          const client = createClient(
            project,
            web.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
            { auth: { persistSession: false, autoRefreshToken: false } },
          );
          let login = await client.auth.signInWithPassword({ email, password });
          if (login.error) {
            const result = await privileged.auth.admin.createUser({
              email,
              password,
              email_confirm: true,
            });
            if (result.error)
              throw new Error("AUTH_USER_CREATE_OR_MATCH_FAILED");
            login = await client.auth.signInWithPassword({ email, password });
          }
          const user = login.data.user;
          if (login.error || !user || user.email !== email)
            throw new Error("AUTH_SIGN_IN_FAILED");
          users[slot] = user.id;
          // Only the public user ID persists in the database test cohort.
        }
        step = "runtime role";
        const settings = snapshot(webPath);
        const newRuntime = !settings.LESSONLATCH_DATABASE_URL;
        const conn = settings.LESSONLATCH_DATABASE_URL
          ? new URL(settings.LESSONLATCH_DATABASE_URL)
          : new URL(url);
        const password = settings.LESSONLATCH_DATABASE_URL
          ? decodeURIComponent(conn.password)
          : randomBytes(24).toString("hex");
        if (!/^[a-f0-9]{48}$/.test(password) || conn.hostname !== url.hostname)
          throw new Error("RUNTIME_URI_FORMAT");
        conn.username = isPooler ? "lessonlatch_app." + ref : "lessonlatch_app";
        conn.password = password;
        conn.search = "";
        conn.hash = "";
        const workerLocal = snapshot(workerPath);
        const token =
          settings.LESSONLATCH_WORKER_TOKEN ?? randomBytes(32).toString("hex");
        if (
          !/^[a-f0-9]{64}$/.test(token) ||
          (workerLocal.LESSONLATCH_WORKER_TOKEN &&
            workerLocal.LESSONLATCH_WORKER_TOKEN !== token)
        ) {
          throw new Error("WORKER_CREDENTIAL_CONFLICT");
        }
        save(webPath, {
          LESSONLATCH_DATABASE_URL: conn.toString(),
          LESSONLATCH_WORKER_TOKEN: token,
          LESSONLATCH_WORKER_ID: workerId,
        });
        save(workerPath, {
          LESSONLATCH_WORKER_TOKEN: token,
          LESSONLATCH_WORKER_API_URL: "http://127.0.0.1:3000",
          LESSONLATCH_WORKER_LOCAL_SIMULATION: "1",
        });
        // Send a verifier in DDL. The plaintext database password stays in local connection settings.
        const salt = randomBytes(16);
        const salted = pbkdf2Sync(password, salt, 4096, 32, "sha256");
        const client = createHmac("sha256", salted)
          .update("Client Key")
          .digest();
        const stored = createHash("sha256").update(client).digest("base64");
        const server = createHmac("sha256", salted)
          .update("Server Key")
          .digest("base64");
        const verifier =
          "SCRAM-SHA-256$4096:" +
          salt.toString("base64") +
          "$" +
          stored +
          ":" +
          server;

        step = "private storage fixture";
        const key = "fixture/customer-churn-synthetic.csv";
        const payload = readFileSync(
          "content/customer-churn/synthetic-sample.csv",
        );
        const bucket = privileged.storage.from("lessonlatch-content");
        const upload = await bucket.upload(key, payload, {
          contentType: "text/csv",
          upsert: false,
        });
        if (upload.error) {
          const prior = await bucket.download(key);
          if (
            prior.error ||
            !prior.data ||
            !Buffer.from(await prior.data.arrayBuffer()).equals(payload)
          ) {
            throw new Error("PROTECTED_FIXTURE_UPLOAD_OR_MATCH_FAILED");
          }
        }
        const denied = await browser.storage
          .from("lessonlatch-content")
          .createSignedUrl(key, 3);
        if (!denied.error) throw new Error("ANONYMOUS_STORAGE_SIGNING_ALLOWED");

        step = "runtime role and fixture bindings";
        await db.query("begin");
        try {
          // Keep the existing verifier stable when adding or rechecking fixtures.
          if (newRuntime || process.argv.includes("--repair-runtime-login"))
            await db.query(
              "alter role lessonlatch_app login password '" + verifier + "'",
            );
          await db.query(
            `insert into lessonlatch.assets(checkpoint_id,object_key,published)
          values('30000000-0000-4000-8000-000000000002',$1,true) on conflict(object_key) do nothing`,
            [key],
          );
          const asset = await db.query(
            `select exists(select 1 from lessonlatch.assets where object_key=$1 and published
          and checkpoint_id='30000000-0000-4000-8000-000000000002') as matched`,
            [key],
          );
          if (!asset.rows[0]?.matched)
            throw new Error("ASSET_BINDING_CONFLICT");
          const member =
            await db.query(`select auth_user_id from lessonlatch.educators
          where id='10000000-0000-4000-8000-000000000001' for update`);
          if (
            member.rows[0]?.auth_user_id &&
            member.rows[0].auth_user_id !== users.EDUCATOR
          ) {
            throw new Error("EDUCATOR_ALREADY_LINKED");
          }
          await db.query(
            `update lessonlatch.educators set auth_user_id=$1
         where id='10000000-0000-4000-8000-000000000001'`,
            [users.EDUCATOR],
          );
          await db.query(
            `insert into lessonlatch.simulation_members(learner_id) select unnest($1::uuid[]) on conflict do nothing`,
            [
              [
                users.OWNER,
                users.OTHER,
                ...(users.BROWSER ? [users.BROWSER] : []),
              ],
            ],
          );
          await db.query(
            `insert into lessonlatch.workers(id,program_id,enabled)
          select $1,id,true from lessonlatch.sim_program()
          where id is not null on conflict(id) do update set enabled=true where workers.program_id=excluded.program_id`,
            [workerId],
          );
          await db.query(
            "update lessonlatch.programs set checkout_enabled=true where id=(lessonlatch.sim_program()).id",
          );
          await db.query("commit");
        } catch (error) {
          await db.query("rollback").catch(() => undefined);
          throw error;
        }
        const runtime = new pg.Client(options(conn));
        try {
          await runtime.connect();
          const { rows } =
            await runtime.query(`select current_user='lessonlatch_app' as own_role,
          has_function_privilege(current_user,'lessonlatch.sim_claim(uuid,uuid)','EXECUTE') as scoped,
          not has_table_privilege(current_user,'lessonlatch.receipts','SELECT') as raw_denied`);
          if (Object.values(rows[0]).some((value) => !value))
            throw new Error("RUNTIME_PRIVILEGES_MISMATCH");
        } finally {
          await runtime.end().catch(() => undefined);
        }
        save(webPath, { LESSONLATCH_SIMULATION_ENABLED: "1" });
        console.log(
          "Verified password test accounts, educator ownership and the narrow simulation database role.",
        );
      }
    }
  }
} catch (error) {
  // Public output intentionally excludes error detail, URI, provider responses and all credentials.
  const code = /^[A-Z0-9_]{2,45}$/.test(error?.code ?? "")
    ? error.code
    : /^[A-Z0-9_]{2,45}$/.test(error?.message ?? "")
      ? error.message
      : "UNAVAILABLE";
  console.error("Stopped during " + step + " (" + code + ").");
  process.exitCode = 1;
} finally {
  await db?.end().catch(() => undefined);
}
