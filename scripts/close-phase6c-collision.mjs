import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import pg from "pg";
import { supabaseRootCa } from "../packages/database/src/supabase-ca.ts";

const project = "ngkowcpbshepxeyvoajs";
const intent = "b00aa9b9-1aef-47dc-804a-93c948479fa6";
const journalPath =
  ".env.phase6c-hosted-worker.local/.env.simulator-state.local";
const setup = parseEnv(readFileSync(".env.phase6c-sandbox.local", "utf8"));
const review = parseEnv(
  readFileSync(".env.phase6c-sandbox-review.local", "utf8"),
);
const uri = new URL(setup.LESSONLATCH_SANDBOX_ADMIN_DATABASE_URL);
assert.ok(
  review.LESSONLATCH_SANDBOX_PROJECT_REF === project &&
    uri.username === "postgres." + project &&
    /^aws-\d+-eu-west-1\.pooler\.supabase\.com$/.test(uri.hostname) &&
    uri.port === "5432" &&
    uri.pathname === "/postgres",
);
assert.ok(["--rehearse", "--apply"].includes(process.argv[2]));
assert.ok(
  !existsSync(journalPath + ".lock") && !existsSync(journalPath + ".next"),
  "The simulator must be stopped with a complete journal",
);
const contents = readFileSync(journalPath);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const { sequence, invoices, payments } = JSON.parse(contents);
assert.ok(
  sequence === 1 && invoices.length === 1 && payments.length === 0,
  "Expected one rejected invoice and no payer payments",
);
const [invoice] = invoices;
assert.ok(
  invoice.status === "Open" &&
    invoice.amount === "2000000" &&
    invoice.genesis === "simulation-network" &&
    invoice.merchantIdentity === "simulation-merchant" &&
    invoice.currency === "Fibt" &&
    invoice.nativeCkb === true &&
    invoice.hash === "0x" + digest("lessonlatch-sim/1") &&
    Number.isSafeInteger(invoice.expiresAt) &&
    invoice.expiresAt <= Date.now(),
  "Expired collision evidence required",
);

const db = new pg.Client({
  host: uri.hostname,
  port: 5432,
  database: "postgres",
  user: uri.username,
  password: decodeURIComponent(uri.password),
  ssl: {
    ca: supabaseRootCa,
    rejectUnauthorized: true,
    servername: uri.hostname,
  },
  statement_timeout: 15000,
  connectionTimeoutMillis: 12000,
});
const preserve = `select md5(jsonb_build_array(
  (select jsonb_agg(to_jsonb(t) order by id) from lessonlatch.intents t where id<>$1),
  (select jsonb_agg(to_jsonb(t) order by intent_id) from lessonlatch.attempts t where intent_id<>$1),
  (select jsonb_agg(to_jsonb(t) order by intent_id) from lessonlatch.reservations t where intent_id<>$1),
  (select jsonb_agg(to_jsonb(t) order by intent_id) from lessonlatch.receipts t),
  (select jsonb_agg(to_jsonb(t) order by learner_id,checkpoint_id) from lessonlatch.entitlements t),
  (select jsonb_agg(to_jsonb(t) order by intent_id,action) from lessonlatch.permits t),
  (select jsonb_agg(to_jsonb(t) order by learner_id) from lessonlatch.budgets t
    where learner_id<>(select learner_id from lessonlatch.intents where id=$1)),
  (select jsonb_agg(to_jsonb(t)-'global_held' order by id) from lessonlatch.programs t),
  (select jsonb_agg(to_jsonb(t) order by learner_id,checkpoint_id) from lessonlatch.learning_progress t)
)::text) as fingerprint`;
const one = async (query, values = []) =>
  (await db.query(query, values)).rows[0];
const resultSql = `select i.status,a.state,j.finished,j.generation::int as generation,
  (j.worker_id is null and j.simulation_instance_id is null and j.expires_at is null) as fenced,
  (r.principal_held+r.fee_held)::int as reserved,b.limit_shannons::int as authorized,
  (b.limit_shannons-b.held-b.settled)::int as available,b.held::int as held,b.settled::int as settled,
  (select count(*)::int from lessonlatch.entitlements where learner_id=i.learner_id) as entitlements,
  (select count(*)::int from lessonlatch.receipts where intent_id=i.id) as receipts,
  (select count(*)::int from lessonlatch.simulation_recovery_audit where intent_id=i.id) as audited
  from lessonlatch.intents i join lessonlatch.attempts a on a.intent_id=i.id
  join lessonlatch.jobs j on j.intent_id=i.id join lessonlatch.reservations r on r.intent_id=i.id
  join lessonlatch.budgets b using(learner_id,program_id) where i.id=$1`;
let connected = false;
let stage = "connect";
try {
  await db.connect();
  connected = true;
  stage = "sandbox transaction";
  await db.query("begin isolation level serializable");
  await db.query("select pg_advisory_xact_lock(60421301)");
  assert.equal(
    (await one("select project_ref from lessonlatch.demo_setup")).project_ref,
    project,
  );
  const before = await one(preserve, [intent]);
  await db.query(`create table if not exists lessonlatch.simulation_recovery_audit (
    intent_id uuid primary key references lessonlatch.intents(id),
    recorded_at timestamptz not null default clock_timestamp(),
    operator_role text not null,reason text not null,
    prior_intent_id uuid not null references lessonlatch.intents(id),
    journal_sha256 text not null,journal_expired_at timestamptz not null,
    released_shannons bigint not null check(released_shannons>0),
    previous_generation bigint not null,terminal_generation bigint not null,
    check(terminal_generation>previous_generation));
    alter table lessonlatch.simulation_recovery_audit enable row level security;
    revoke all on lessonlatch.simulation_recovery_audit from public,anon,authenticated,lessonlatch_app,lessonlatch_demo;`);
  await db.query(
    readFileSync("supabase/sandbox/close-phase6c-collision.sql", "utf8"),
  );
  stage = "guarded recovery";
  const { recovery } = await one(
    "select pg_temp.close_phase6c_collision($1,$2,$3,$4,$5) as recovery",
    [
      intent,
      invoice.hash,
      new Date(invoice.expiresAt),
      digest(contents),
      [review.REVIEW_A_EMAIL, review.REVIEW_B_EMAIL],
    ],
  );
  const after = await one(resultSql, [intent]);
  assert.deepEqual(after, {
    status: "closed_unpaid",
    state: "closed_unpaid",
    finished: true,
    generation: 3,
    fenced: true,
    reserved: 0,
    authorized: 30000000,
    available: 30000000,
    held: 0,
    settled: 0,
    entitlements: 0,
    receipts: 0,
    audited: 1,
  });
  assert.equal(recovery.releasedShannons, 2001000);
  assert.deepEqual(await one(preserve, [intent]), before);
  assert.ok(
    !existsSync(journalPath + ".lock") &&
      readFileSync(journalPath).equals(contents),
  );
  const apply = process.argv[2] === "--apply";
  stage = "commit";
  await db.query(apply ? "commit" : "rollback");
  if (apply) {
    stage = "read-back";
    assert.deepEqual(await one(resultSql, [intent]), after);
    assert.deepEqual(await one(preserve, [intent]), before);
  }
  console.log(
    JSON.stringify({
      committed: apply,
      recovery,
      learner: after,
      otherLedgerRecordsPreserved: true,
    }),
  );
} catch (error) {
  if (connected) await db.query("rollback").catch(() => {});
  console.error(
    "Recovery stopped at " + stage + " (" + (error.code ?? error.name) + ")",
  );
  if (error.code === "P0001") console.error(error.message);
  process.exitCode = 1;
} finally {
  if (connected) await db.end();
}
