import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const version = "202612120010";
const filename = version + "_pudge_write_ahead_identity.sql";
const checksum =
  "cf72fe5fc33dcc559df1bb4f8fc07cc142a0e7064000a6080097f50519c64f30";
const legacy = "b8b422d6-912f-4b1b-9289-74a17495079f";
const digest = (sql) =>
  createHash("sha256").update(sql.replaceAll("\r\n", "\n")).digest("hex");
const read = (name) => readFileSync("supabase/migrations/" + name, "utf8");

export async function ledgerBaseline(db) {
  const {
    rows: [row],
  } = await db.query(
    `
    with sim as (select i.* from lessonlatch.intents i
      join lessonlatch.programs p on p.id=i.program_id where p.mode='simulation'),
    rec as (select r.* from lessonlatch.receipts r join sim on sim.id=r.intent_id),
    ent as (select e.* from lessonlatch.entitlements e join rec on rec.intent_id=e.receipt_id)
    select
      (select count(*)::int from sim) as purchases,
      (select count(*)::int from rec) as receipts,
      (select count(*)::int from ent) as entitlements,
      (select md5(jsonb_agg(to_jsonb(sim) order by id)::text) from sim) as purchase_fingerprint,
      (select md5(jsonb_agg(to_jsonb(rec) order by intent_id)::text) from rec) as receipt_fingerprint,
      (select md5(jsonb_agg(to_jsonb(ent) order by learner_id,checkpoint_id)::text) from ent) as entitlement_fingerprint,
      (select to_jsonb(i) from lessonlatch.intents i where i.id=$1) as legacy_intent,
      (select to_jsonb(a) from lessonlatch.attempts a where a.intent_id=$1) as legacy_attempt,
      (select to_jsonb(r) from lessonlatch.reservations r where r.intent_id=$1) as legacy_reservation,
      (select jsonb_agg(to_jsonb(pe) order by action) from lessonlatch.permits pe where pe.intent_id=$1) as legacy_permits,
      (select count(*)::int from lessonlatch.receipts where intent_id=$1) as legacy_receipts,
      (select count(*)::int from lessonlatch.entitlements where receipt_id=$1) as legacy_entitlements,
      (select count(*)::int from lessonlatch.programs where mode='pudge' and checkout_enabled) as enabled_pudge,
      (select coalesce(sum(global_held),0)::int from lessonlatch.programs where mode='pudge') as held,
      (select coalesce(sum(global_settled),0)::int from lessonlatch.programs where mode='pudge') as settled,
      not lessonlatch.pudge_armed() as disarmed,
      exists(select 1 from storage.buckets where id='lessonlatch-content' and not public) as private_storage,
      (select relrowsecurity from pg_class where oid='lessonlatch.entitlements'::regclass) as entitlement_rls,
      not has_table_privilege('lessonlatch_app','lessonlatch.intents','SELECT') as denied_raw_intents,
      not has_function_privilege('anon','lessonlatch.pudge_permit(uuid,uuid,uuid,bigint,text,bigint,bigint)','EXECUTE')
        and not has_function_privilege('authenticated','lessonlatch.pudge_permit(uuid,uuid,uuid,bigint,text,bigint,bigint)','EXECUTE') as denied_permits
  `,
    [legacy],
  );
  if (
    row.purchases !== 5 ||
    row.receipts !== 5 ||
    row.entitlements !== 9 ||
    row.legacy_intent?.status !== "pending" ||
    row.legacy_attempt?.state !== "issuance_unknown" ||
    row.legacy_attempt?.invoice_hash !== null ||
    row.legacy_reservation?.principal_held !== 3000000 ||
    row.legacy_reservation?.fee_held !== 1000 ||
    row.legacy_permits?.length !== 1 ||
    row.legacy_permits[0].action !== "issue" ||
    row.legacy_receipts !== 0 ||
    row.legacy_entitlements !== 0 ||
    row.enabled_pudge !== 0 ||
    row.held !== 3001000 ||
    row.settled !== 0 ||
    !row.disarmed ||
    !row.private_storage ||
    !row.entitlement_rls ||
    !row.denied_raw_intents ||
    !row.denied_permits
  ) {
    throw new Error("PHASE4D_BASELINE_MISMATCH");
  }
  return row;
}

export async function verifyIdentitySchema(db) {
  const {
    rows: [checks],
  } = await db.query(`select
    (select relrowsecurity from pg_class where oid='lessonlatch.pudge_issue_identities'::regclass) as rls,
    not exists(select 1 from lessonlatch.pudge_issue_identities) as empty_table,
    exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_issue_identities'::regclass and pg_get_constraintdef(oid)='PRIMARY KEY (intent_id)') as primary_key,
    exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_issue_identities'::regclass and pg_get_constraintdef(oid)='UNIQUE (genesis, expected_hash)') as identity_unique,
    exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_issue_identities'::regclass and pg_get_constraintdef(oid) like 'FOREIGN KEY (intent_id) REFERENCES lessonlatch.attempts%') as attempt_fk,
    not has_table_privilege('lessonlatch_app','lessonlatch.pudge_issue_identities','SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('authenticated','lessonlatch.pudge_issue_identities','SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('anon','lessonlatch.pudge_issue_identities','SELECT,INSERT,UPDATE,DELETE') as protected_table,
    has_function_privilege('lessonlatch_app','lessonlatch.pudge_prepare_issue(uuid,uuid,uuid,bigint,text)','EXECUTE')
      and not has_function_privilege('anon','lessonlatch.pudge_prepare_issue(uuid,uuid,uuid,bigint,text)','EXECUTE')
      and not has_function_privilege('authenticated','lessonlatch.pudge_prepare_issue(uuid,uuid,uuid,bigint,text)','EXECUTE') as scoped_preparation
  `);
  if (Object.values(checks).some((value) => value !== true))
    throw new Error("PHASE4D_IDENTITY_SCHEMA_MISMATCH");
  return checks;
}

export async function migratePhase4D(db) {
  const sql = read(filename);
  if (digest(sql) !== checksum)
    throw new Error("PHASE4D_APPROVED_CHECKSUM_MISMATCH");
  const predecessors = readdirSync("supabase/migrations")
    .filter((name) => /^\d{12}_[a-z_]+\.sql$/.test(name) && name < filename)
    .sort();
  if (predecessors.length !== 9)
    throw new Error("PHASE4D_LOCAL_HISTORY_MISMATCH");
  await db.query("begin isolation level repeatable read");
  try {
    await db.query(
      "select pg_advisory_xact_lock(611202603), pg_advisory_xact_lock(60421301)",
    );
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
    const expected = predecessors.map((name) => ({
      filename: name,
      sha256: digest(read(name)),
    }));
    if (
      JSON.stringify(local) !== JSON.stringify(expected) ||
      JSON.stringify(standard.map((row) => row.version)) !==
        JSON.stringify(predecessors.map((name) => name.slice(0, 12)))
    ) {
      throw new Error("PHASE4D_HOSTED_HISTORY_MISMATCH");
    }
    const dependency = (
      await db.query(`select
      to_regclass('lessonlatch.pudge_issue_identities') is null and
      to_regprocedure('lessonlatch.pudge_prepare_issue(uuid,uuid,uuid,bigint,text)') is null and
      to_regprocedure('lessonlatch.grant_permit(uuid,uuid,bigint,text,bigint,bigint)') is not null and
      to_regprocedure('lessonlatch.pudge_claim(uuid,uuid)') is not null and
      to_regprocedure('lessonlatch.pudge_report(uuid,uuid,uuid,bigint,uuid,jsonb)') is not null as ready
    `)
    ).rows[0].ready;
    if (!dependency) throw new Error("PHASE4D_SCHEMA_DEPENDENCY_MISMATCH");
    const before = await ledgerBaseline(db);
    await db.query(sql);
    await verifyIdentitySchema(db);
    if (JSON.stringify(before) !== JSON.stringify(await ledgerBaseline(db)))
      throw new Error("PHASE4D_LEDGER_CHANGED");
    await db.query(
      "insert into lessonlatch_setup.migrations(filename,sha256) values($1,$2)",
      [filename, checksum],
    );
    await db.query(
      "insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)",
      [version, "pudge_write_ahead_identity", [sql]],
    );
    await db.query("commit");
  } catch (error) {
    await db.query("rollback").catch(() => undefined);
    throw error;
  }
  await db.query("begin read only");
  try {
    const baseline = await ledgerBaseline(db);
    const checks = await verifyIdentitySchema(db);
    const history = (
      await db.query(
        `select
      (select sha256 from lessonlatch_setup.migrations where filename=$1)=$3 as checksum_matches,
      exists(select 1 from supabase_migrations.schema_migrations where version=$2) as listed
    `,
        [filename, version, checksum],
      )
    ).rows[0];
    if (!history.checksum_matches || !history.listed)
      throw new Error("PHASE4D_POSTCOMMIT_HISTORY_MISMATCH");
    console.log(
      JSON.stringify({
        applied: version,
        checksum,
        predecessorChecksumsVerified: 9,
        checks,
        simulatedPurchases: baseline.purchases,
        simulatedReceipts: baseline.receipts,
        simulatedEntitlements: baseline.entitlements,
        legacyHeldShannons: baseline.held,
        settledShannons: baseline.settled,
        issuePermits: 1,
        sendPermits: 0,
        disarmed: true,
      }),
    );
  } finally {
    await db.query("rollback");
  }
}
