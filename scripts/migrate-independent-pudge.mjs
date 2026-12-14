import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { ledgerBaseline, verifyIdentitySchema } from "./migrate-phase4d.mjs";

const version = "202612120011";
const filename = version + "_independent_pudge_acceptance.sql";
const checksum =
  "69175697a39e1293d001d949f0e45871d8c05dab8f84b8e2f2e1b0448a5dceaa";
const independent = "50000000-0000-4000-8000-000000000003";
const legacy = "50000000-0000-4000-8000-000000000002";
const digest = (sql) =>
  createHash("sha256").update(sql.replaceAll("\r\n", "\n")).digest("hex");
const read = (name) => readFileSync("supabase/migrations/" + name, "utf8");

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
  if (
    JSON.stringify(local) !== JSON.stringify(expected) ||
    JSON.stringify(standard.map((row) => row.version)) !==
      JSON.stringify(expected.map((row) => row.filename.slice(0, 12)))
  ) {
    throw new Error("PHASE4D_011_MIGRATION_HISTORY_MISMATCH");
  }
}

async function legacyScope(db, migrated) {
  const column = migrated ? "where program_id=$1" : "";
  const args = migrated ? [legacy] : [];
  const slots = (
    await db.query(
      "select slot,learner_id,intent_id from lessonlatch.pudge_slots " +
        column +
        " order by slot",
      args,
    )
  ).rows;
  const window = (
    await db.query(
      "select single,armed_until from lessonlatch.pudge_window " +
        column +
        " order by single",
      args,
    )
  ).rows;
  const {
    rows: [p],
  } = await db.query(
    "select to_jsonb(p) as program from lessonlatch.programs p where id=$1",
    [legacy],
  );
  if (
    slots.length !== 3 ||
    slots[0]?.intent_id !== "b8b422d6-912f-4b1b-9289-74a17495079f" ||
    !p?.program ||
    p.program.checkout_enabled ||
    window.some((w) => +new Date(w.armed_until) >= Date.now())
  )
    throw new Error("PHASE4D_011_LEGACY_SCOPE_MISMATCH");
  return { slots, window, program: p.program };
}

async function verifySchema(db) {
  const {
    rows: [checks],
  } = await db.query(
    `select
    (select count(*)=2 from lessonlatch.programs where mode='pudge' and not checkout_enabled) as both_disabled,
    (lessonlatch.pudge_program($1)).id=$1 and not lessonlatch.pudge_armed($1) and not lessonlatch.pudge_armed() as route_pins,
    (select count(*)=1 and min(amount)=3001000 from lessonlatch.pudge_exposure) as exposure_initialized,
    (select relrowsecurity from pg_class where oid='lessonlatch.pudge_exposure'::regclass) as exposure_rls,
    (select count(*)=3 from lessonlatch.pudge_slots where program_id=(lessonlatch.pudge_program()).id)
      and not exists(select 1 from lessonlatch.pudge_slots where program_id=$1) as slots_unmodified_until_registration,
    not exists(select 1 from lessonlatch.pudge_window where program_id=$1)
      and not exists(select 1 from lessonlatch.intents where program_id=$1)
      and not exists(select 1 from lessonlatch.workers where program_id=$1) as independent_unarmed,
    exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_slots'::regclass and pg_get_constraintdef(oid)='PRIMARY KEY (program_id, slot)')
      and exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_slots'::regclass and conname='pudge_scoped_slot' and convalidated)
      and exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_window'::regclass and pg_get_constraintdef(oid)='PRIMARY KEY (program_id)') as scope_constraints,
    exists(select 1 from pg_trigger where tgrelid='lessonlatch.programs'::regclass and tgname='track_pudge_exposure' and tgenabled='O') as exposure_trigger,
    not has_table_privilege('lessonlatch_app','lessonlatch.pudge_exposure','SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('authenticated','lessonlatch.pudge_exposure','SELECT,INSERT,UPDATE,DELETE')
      and not has_table_privilege('anon','lessonlatch.pudge_exposure','SELECT,INSERT,UPDATE,DELETE')
      and not has_function_privilege('lessonlatch_app','lessonlatch.pudge_room(bigint)','EXECUTE') as private_exposure,
    has_function_privilege('lessonlatch_app','lessonlatch.pudge_claim(uuid,uuid)','EXECUTE')
      and has_function_privilege('lessonlatch_app','lessonlatch.pudge_heartbeat(uuid)','EXECUTE')
      and not has_function_privilege('authenticated','lessonlatch.pudge_claim(uuid,uuid)','EXECUTE')
      and not has_function_privilege('anon','lessonlatch.pudge_heartbeat(uuid)','EXECUTE') as worker_access
  `,
    [independent],
  );
  if (Object.values(checks).some((value) => value !== true))
    throw new Error("PHASE4D_011_SCHEMA_VERIFICATION_FAILED");
  return checks;
}

export async function migrateIndependentPudge(db, web) {
  if (
    process.env.LESSONLATCH_PUDGE_ADMISSION === "1" ||
    web.LESSONLATCH_PUDGE_ADMISSION === "1" ||
    process.env.LESSONLATCH_PUDGE_EXECUTE === "1"
  )
    throw new Error("PHASE4D_011_REQUIRES_DISABLED_EXECUTION");
  const sql = read(filename);
  if (digest(sql) !== checksum)
    throw new Error("PHASE4D_011_APPROVED_CHECKSUM_MISMATCH");
  const predecessors = readdirSync("supabase/migrations")
    .filter((name) => /^\d{12}_[a-z_]+\.sql$/.test(name) && name < filename)
    .sort();
  if (predecessors.length !== 10)
    throw new Error("PHASE4D_011_LOCAL_HISTORY_MISMATCH");
  const prior = predecessors.map((name) => ({
    filename: name,
    sha256: digest(read(name)),
  }));
  const expected = [...prior, { filename, sha256: checksum }];
  let before, scope;
  // These transaction locks serialize deployment and ledger mutation. Any assertion
  // failure before commit rolls back both the migration and its history rows.
  await db.query("begin");
  try {
    await db.query(
      "select pg_advisory_xact_lock(611202603), pg_advisory_xact_lock(60421301)",
    );
    await histories(db, prior);
    const {
      rows: [deps],
    } = await db.query(
      `select
      to_regclass('lessonlatch.pudge_exposure') is null and
      to_regclass('lessonlatch.pudge_issue_identities') is not null and
      to_regprocedure('lessonlatch.pudge_program(uuid)') is null and
      to_regprocedure('lessonlatch.pudge_prepare_issue(uuid,uuid,uuid,bigint,text)') is not null and
      to_regprocedure('lessonlatch.grant_permit(uuid,uuid,bigint,text,bigint,bigint)') is not null and
      to_regprocedure('lessonlatch.pudge_claim(uuid,uuid)') is not null and
      to_regprocedure('lessonlatch.pudge_report(uuid,uuid,uuid,bigint,uuid,jsonb)') is not null and
      (select count(*)=1 from lessonlatch.programs where mode='pudge') and
      not exists(select 1 from lessonlatch.programs where id=$1) and
      exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_slots'::regclass and conname='pudge_slots_pkey' and pg_get_constraintdef(oid)='PRIMARY KEY (slot)') and
      exists(select 1 from pg_constraint where conrelid='lessonlatch.pudge_window'::regclass and conname='pudge_window_pkey' and pg_get_constraintdef(oid)='PRIMARY KEY (single)') as ready
    `,
      [independent],
    );
    if (!deps.ready) throw new Error("PHASE4D_011_DEPENDENCY_MISMATCH");
    before = await ledgerBaseline(db);
    scope = await legacyScope(db, false);
    await verifyIdentitySchema(db);
    console.log(
      JSON.stringify({
        preflight: "passed",
        predecessors: 10,
        checksum,
        legacyHeldShannons: before.held,
        settledShannons: before.settled,
        issuePermits: 1,
        sendPermits: 0,
        simulatedPurchases: before.purchases,
        simulatedReceipts: before.receipts,
        simulatedEntitlements: before.entitlements,
      }),
    );
    await db.query(sql);
    await verifySchema(db);
    const {
      rows: [room],
    } = await db.query(
      `select lessonlatch.pudge_room(996999000) and not lessonlatch.pudge_room(996999001) as exact_cap`,
    );
    if (
      !room.exact_cap ||
      JSON.stringify(before) !== JSON.stringify(await ledgerBaseline(db)) ||
      JSON.stringify(scope) !== JSON.stringify(await legacyScope(db, true))
    )
      throw new Error("PHASE4D_011_PRECOMMIT_LEDGER_MISMATCH");
    await db.query(
      "insert into lessonlatch_setup.migrations(filename,sha256) values($1,$2)",
      [filename, checksum],
    );
    await db.query(
      "insert into supabase_migrations.schema_migrations(version,name,statements) values($1,$2,$3)",
      [version, "independent_pudge_acceptance", [sql]],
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
    const checks = await verifySchema(db);
    const identity = await verifyIdentitySchema(db);
    if (
      JSON.stringify(before) !== JSON.stringify(await ledgerBaseline(db)) ||
      JSON.stringify(scope) !== JSON.stringify(await legacyScope(db, true))
    )
      throw new Error("PHASE4D_011_POSTCOMMIT_LEDGER_MISMATCH");
    console.log(
      JSON.stringify({
        applied: version,
        checksum,
        predecessors: 10,
        checks,
        identity,
        aggregateCapShannons: 1000000000,
        availableShannons: 996999000,
      }),
    );
  } finally {
    await db.query("rollback");
  }
}

export async function verifyIndependentPudge(db) {
  await db.query("begin read only");
  try {
    const baseline = await ledgerBaseline(db);
    const identity = await verifyIdentitySchema(db);
    const {
      rows: [row],
    } = await db.query(
      `select
      (select amount::text from lessonlatch.pudge_exposure where single) as used,
      (select (1000000000-amount)::text from lessonlatch.pudge_exposure where single) as available,
      (select count(*)::int from lessonlatch.programs where mode='pudge') as programs,
      (select count(*)::int from lessonlatch.programs where mode='pudge' and checkout_enabled) as enabled,
      coalesce((lessonlatch.pudge_program($1)).id=$1,false) as pins_match,
      not lessonlatch.pudge_armed($1) as independent_disarmed,
      (select count(*)::int from lessonlatch.pudge_slots where program_id=$1) as slots,
      (select count(*)::int from lessonlatch.pudge_slots s where s.program_id=$1 and s.slot=1 and s.intent_id is null
        and lessonlatch.learner_program(s.learner_id)=$1
        and not exists(select 1 from lessonlatch.simulation_members m where m.learner_id=s.learner_id)
        and not exists(select 1 from lessonlatch.budgets b where b.program_id=$1 and b.learner_id=s.learner_id)) as dedicated_without_consent,
      (select count(*)::int from lessonlatch.intents where program_id=$1) as independent_orders,
      (select count(*)::int from lessonlatch.pudge_window where program_id=$1) as independent_windows,
      (select count(*)::int from lessonlatch.workers w where w.id=$2 and w.enabled and w.program_id=$1 and w.simulation_heartbeat_at is not null
        and lessonlatch.pudge_worker_program(w.id)=$1) as scoped_worker_heartbeat,
      (select max(simulation_heartbeat_at) from lessonlatch.workers where id=$2 and program_id=$1) as heartbeat_at,
      (select count(*)::int from lessonlatch.workers where program_id=$1) as independent_workers,
      (select count(*)::int from lessonlatch.permits pe join lessonlatch.intents i on i.id=pe.intent_id join lessonlatch.programs p on p.id=i.program_id
        where p.mode='pudge' and pe.action='issue') as actual_issue_permits,
      (select count(*)::int from lessonlatch.permits pe join lessonlatch.intents i on i.id=pe.intent_id join lessonlatch.programs p on p.id=i.program_id
        where p.mode='pudge' and pe.action='send') as actual_send_permits,
      (select count(*)::int from lessonlatch.receipts r join lessonlatch.intents i on i.id=r.intent_id
        join lessonlatch.programs p on p.id=i.program_id where p.mode='pudge') as actual_receipts
    `,
      [independent, "83000000-0000-4000-8000-000000000003"],
    );
    if (
      row.used !== "3001000" ||
      row.available !== "996999000" ||
      row.programs !== 2 ||
      row.enabled !== 0 ||
      !row.pins_match ||
      !row.independent_disarmed ||
      row.slots !== 1 ||
      row.dedicated_without_consent !== 1 ||
      row.independent_orders !== 0 ||
      row.independent_windows !== 0 ||
      row.scoped_worker_heartbeat !== 1 ||
      !row.heartbeat_at ||
      row.independent_workers !== 1 ||
      row.actual_issue_permits !== 1 ||
      row.actual_send_permits !== 0 ||
      row.actual_receipts !== 0
    )
      throw new Error("PHASE4D_011_DISARMED_READINESS_MISMATCH");
    console.log(
      JSON.stringify({
        ...row,
        sharedCapShannons: 1000000000,
        legacyHeldShannons: baseline.held,
        settledShannons: baseline.settled,
        simulatedPurchases: baseline.purchases,
        simulatedReceipts: baseline.receipts,
        simulatedEntitlements: baseline.entitlements,
        identity,
      }),
    );
  } finally {
    await db.query("rollback");
  }
}
