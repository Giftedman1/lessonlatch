import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const version = "202612120012";
const filename = version + "_pudge_learn_to_own.sql";
const checksum =
  "1b5ebf58a0ef2061dcabaa8a6320868258179ba6d8f6c378db7d6b0d87c719e3";
export const upgradePurchase = {
  learner: "714b3c03-e924-47d7-a304-b85d8f14ab54",
  program: "50000000-0000-4000-8000-000000000003",
  prior: "c327765b-7f38-4c63-b0a5-e8598af9def8",
  legacy: "b8b422d6-912f-4b1b-9289-74a17495079f",
  course: "20000000-0000-4000-8000-000000000001",
  price: "40000000-0000-4000-8000-000000000001",
  coverage: [
    "30000000-0000-4000-8000-000000000003",
    "30000000-0000-4000-8000-000000000004",
  ],
};
const { learner, program, prior, legacy } = upgradePurchase;
const args = [learner, program, prior, legacy];
const sha = (value) => createHash("sha256").update(value).digest("hex");
const normal = (value) => value.replaceAll("\r\n", "\n");
const read = (file) => readFileSync(file, "utf8");
const first = async (db, sql, params = []) =>
  (await db.query(sql, params)).rows[0];

async function histories(db, expected) {
  const local = (
    await db.query(
      "select filename,sha256 from lessonlatch_setup.migrations order by filename",
    )
  ).rows;
  const standard = (
    await db.query(
      "select version from supabase_migrations.schema_migrations order by version",
    )
  ).rows;
  assert.deepEqual(local, expected, "Custom migration checksums differ");
  assert.deepEqual(
    standard.map((r) => r.version),
    expected.map((r) => r.filename.slice(0, 12)),
    "Supabase migration versions differ",
  );
}

export async function verifyUpgradeBaseline(db) {
  const state = await first(db, SQL_BASELINE, args);
  assert.deepEqual(
    [
      state.disarmed,
      state.legacyHeld,
      state.legacyState,
      state.legacyIssuance,
      state.legacySends,
      state.legacySettled,
      state.actualReceipts,
      state.actualEntitlements,
      state.simReceipts,
      state.simEntitlements,
      state.simPurchases,
      state.occupied,
      state.priorSlot,
      state.budget,
      state.credit,
      state.remaining,
      state.available,
    ],
    [
      true,
      "3001000",
      "issuance_unknown",
      1,
      0,
      "0",
      1,
      1,
      5,
      9,
      5,
      "6001000",
      prior,
      "15000000",
      "300",
      "900",
      "12000000",
    ],
    "Disarmed financial and learning baseline differs",
  );
  return state;
}

export async function verifyUpgradeConfiguration(db) {
  const actual = await first(db, SQL_SCOPE, args.slice(0, 3));
  assert.ok(
    actual && Object.values(actual).every((v) => v === true),
    "Upgrade scope or schema verification failed",
  );
  return actual;
}

export async function migratePudgeUpgrade(db, web) {
  assert.ok(
    process.env.LESSONLATCH_PUDGE_EXECUTE !== "1" &&
      process.env.LESSONLATCH_PUDGE_ADMISSION !== "1" &&
      web.LESSONLATCH_PUDGE_ADMISSION !== "1",
    "Execution must be disabled",
  );
  assert.equal(
    read(".env.phase4d-browser-window.local/admission").trim(),
    "closed",
  );
  const sql = normal(read("supabase/proposed/" + filename));
  assert.equal(sha(sql), checksum, "Approved migration checksum differs");
  const predecessorFiles = readdirSync("supabase/migrations")
    .filter((name) => /^\d{12}_[a-z_]+\.sql$/.test(name) && name < filename)
    .sort();
  assert.equal(predecessorFiles.length, 11);
  const predecessors = predecessorFiles.map((name) => ({
    filename: name,
    sha256: sha(normal(read("supabase/migrations/" + name))),
  }));
  const expected = [...predecessors, { filename, sha256: checksum }];
  let before, checks;
  await db.query("begin");
  try {
    await db.query(
      "select pg_advisory_xact_lock(611202603), pg_advisory_xact_lock(60421301)",
    );
    await histories(db, predecessors);
    const deps = await first(db, SQL_DEPS, [program]);
    assert.equal(deps.ready, true, "Migration 011 dependencies differ");
    before = await verifyUpgradeBaseline(db);
    console.log(
      JSON.stringify({
        preflight: "passed",
        predecessors: 11,
        checksum,
        recovery:
          "transaction and both history rows roll back together before commit; approved disarmed forward correction after commit",
        baseline: before,
      }),
    );
    await db.query(sql);
    checks = await verifyUpgradeConfiguration(db);
    assert.deepEqual(
      await verifyUpgradeBaseline(db),
      before,
      "Migration changed the financial or learning baseline",
    );
    const room = await first(
      db,
      "select lessonlatch.pudge_room(993999000) and not lessonlatch.pudge_room(993999001) as exact_cap",
    );
    assert.equal(room.exact_cap, true, "Shared cap boundary differs");
    await db.query(
      "insert into lessonlatch_setup.migrations(filename,sha256) values($1,$2)",
      [filename, checksum],
    );
    await db.query(
      "insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)",
      [version, "pudge_learn_to_own", [sql]],
    );
    await histories(db, expected);
    await db.query("commit");
  } catch (error) {
    await db.query("rollback").catch(() => undefined);
    throw error;
  }
  await db.query("begin read only");
  try {
    await histories(db, expected);
    assert.deepEqual(await verifyUpgradeConfiguration(db), checks);
    assert.deepEqual(await verifyUpgradeBaseline(db), before);
    console.log(
      JSON.stringify({
        applied: version,
        checksum,
        checks,
        preservedBaseline: true,
        sharedCapShannons: 1000000000,
        sharedAvailableShannons: 993999000,
      }),
    );
  } finally {
    await db.query("rollback");
  }
}

const SQL_DEPS = `select
  (lessonlatch.pudge_program($1)).global_cap=3001000 and
  to_regprocedure('lessonlatch.pudge_upgrade_credit(uuid)') is null and
  to_regprocedure('lessonlatch.pudge_scope(lessonlatch.quotes)') is not null and
  to_regprocedure('lessonlatch.pudge_prepare_issue(uuid,uuid,uuid,bigint,text)') is not null and
  to_regprocedure('lessonlatch.pudge_permit(uuid,uuid,uuid,bigint,text,bigint,bigint)') is not null and
  to_regprocedure('lessonlatch.pudge_next(uuid)') is not null and
  to_regclass('lessonlatch.pudge_issue_identities') is not null and
  exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_slots'::regclass and conname='pudge_scoped_slot' and convalidated) and
  exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_slots'::regclass and pg_get_constraintdef(oid)='PRIMARY KEY (program_id, slot)') and
  exists(select 1 from pg_trigger where tgrelid='lessonlatch.programs'::regclass and tgname='track_pudge_exposure' and tgenabled='O') and
  (select count(*)=1 from lessonlatch.pudge_slots where program_id=$1)
  as ready`;
const SQL_BASELINE =
  'with scope as (select i.id,p.mode from lessonlatch.intents i join lessonlatch.programs p on p.id=i.program_id)\nselect\n  (select count(*)=2 and bool_and(not checkout_enabled and not lessonlatch.pudge_armed(id)) from lessonlatch.programs where mode=\'pudge\')\n    and not exists(select 1 from lessonlatch.pudge_window where armed_until>clock_timestamp()) as disarmed,\n  (select (principal_held+fee_held)::text from lessonlatch.reservations where intent_id=$4) as "legacyHeld",\n  (select state from lessonlatch.attempts where intent_id=$4) as "legacyState",\n  (select count(*)::int from lessonlatch.permits where intent_id=$4 and action=\'issue\') as "legacyIssuance",\n  (select count(*)::int from lessonlatch.permits where intent_id=$4 and action=\'send\') as "legacySends",\n  (select coalesce(sum(principal+coalesce(payer_fee,0)),0)::text from lessonlatch.receipts where intent_id=$4) as "legacySettled",\n  (select count(*)::int from lessonlatch.receipts r join scope s on s.id=r.intent_id where s.mode=\'pudge\') as "actualReceipts",\n  (select count(*)::int from lessonlatch.entitlements e join scope s on s.id=e.receipt_id where s.mode=\'pudge\') as "actualEntitlements",\n  (select count(*)::int from lessonlatch.receipts r join scope s on s.id=r.intent_id where s.mode=\'simulation\') as "simReceipts",\n  (select count(*)::int from lessonlatch.entitlements e join scope s on s.id=e.receipt_id where s.mode=\'simulation\') as "simEntitlements",\n  (select count(*)::int from scope where mode=\'simulation\') as "simPurchases",\n  (select amount::text from lessonlatch.pudge_exposure where single) as occupied,\n  (select intent_id from lessonlatch.pudge_slots where program_id=$2 and slot=1 and learner_id=$1) as "priorSlot",\n  (select limit_shannons::text from lessonlatch.budgets where program_id=$2 and learner_id=$1) as budget,\n  (select reference_cents::text from lessonlatch.receipts where intent_id=$3) as credit,\n  (select (v.full_cents-r.reference_cents)::text from lessonlatch.receipts r join lessonlatch.price_versions v on v.id=r.price_version_id where r.intent_id=$3) as remaining,\n  (select (limit_shannons-held-settled)::text from lessonlatch.budgets where program_id=$2 and learner_id=$1) as available,\n  md5(jsonb_build_array(\n    (select jsonb_agg(to_jsonb(t) order by id) from lessonlatch.intents t),\n    (select jsonb_agg(to_jsonb(t) order by intent_id) from lessonlatch.receipts t),\n    (select jsonb_agg(to_jsonb(t) order by learner_id,checkpoint_id) from lessonlatch.entitlements t),\n    (select jsonb_agg(to_jsonb(t) order by intent_id) from lessonlatch.reservations t),\n    (select jsonb_agg(to_jsonb(t) order by intent_id) from lessonlatch.attempts t),\n    (select jsonb_agg(to_jsonb(t) order by intent_id,action) from lessonlatch.permits t),\n    (select jsonb_agg(to_jsonb(t) order by intent_id) from lessonlatch.pudge_issue_identities t),\n    (select jsonb_agg(to_jsonb(t) order by learner_id,program_id) from lessonlatch.budgets t),\n    (select jsonb_agg(to_jsonb(t) order by program_id,slot) from lessonlatch.pudge_slots t where program_id<>$2 or slot=1),\n    (select jsonb_agg(to_jsonb(t) order by program_id) from lessonlatch.pudge_window t)\n  )::text) as fingerprint';
const SQL_SCOPE = `with base as (
  select to_jsonb(q) || jsonb_build_object('target_checkpoint',null,'coverage',
    array['30000000-0000-4000-8000-000000000003','30000000-0000-4000-8000-000000000004'],
    'reference_cents',900,'principal',9000000,'fee_cap',1000) as terms
  from lessonlatch.intents i join lessonlatch.quotes q on q.id=i.quote_id where i.id=$3
)
select
  lessonlatch.pudge_upgrade_credit($1) and lessonlatch.learner_program($1)=$2 as credit,
  (lessonlatch.pudge_program($2)).global_cap=12001000 and not lessonlatch.pudge_armed($2) as pinned_disarmed,
  (select count(*)=2 from lessonlatch.pudge_slots where program_id=$2)
    and exists(select 1 from lessonlatch.pudge_slots where program_id=$2 and slot=2 and learner_id=$1 and intent_id is null) as exact_slot,
  (select lessonlatch.pudge_scope(q)=2 from base cross join lateral jsonb_populate_record(null::lessonlatch.quotes,terms) q) as exact_offer,
  (select bool_and(lessonlatch.pudge_scope(q) is null) from base cross join
    (values ('{"principal":3000000}'::jsonb),('{"principal":12000000}'),('{"fee_cap":1001}'),('{"reference_cents":1200}'),
      ('{"target_checkpoint":"30000000-0000-4000-8000-000000000003"}'),
      ('{"coverage":["30000000-0000-4000-8000-000000000002","30000000-0000-4000-8000-000000000004"]}'),
      ('{"price_version_id":"40000000-0000-4000-8000-000000000002"}'),
      ('{"learner_id":"714b3c03-e924-47d7-a304-b85d8f14ab55"}'),
      ('{"course_id":"20000000-0000-4000-8000-000000000002"}')) as bad(delta)
    cross join lateral jsonb_populate_record(null::lessonlatch.quotes,terms||bad.delta) q) as rejects_wrong_offer,
  not has_function_privilege('lessonlatch_app','lessonlatch.pudge_upgrade_credit(uuid)','EXECUTE')
    and not has_function_privilege('authenticated','lessonlatch.pudge_upgrade_credit(uuid)','EXECUTE') as scope_predicate_private`;
