import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { verifyFullCourseConfiguration } from "../../scripts/phase4f-full-course.mjs";

const [container, database = "lessonlatch_pudge_scope", mode] =
  process.argv.slice(2);
const upgradeFixture = mode === "upgrade";
const firstFee = upgradeFixture ? 0 : 50;
assert.match(container, /^[a-f\d]{64}$/);
const legacy = "50000000-0000-4000-8000-000000000002";
const independent = "50000000-0000-4000-8000-000000000003";
const payer = "a1000000-0000-4000-8000-000000000001";
const other = "a1000000-0000-4000-8000-000000000002";
const teacher = "a1000000-0000-4000-8000-000000000006";
const learner = upgradeFixture
  ? "714b3c03-e924-47d7-a304-b85d8f14ab54"
  : "a1000000-0000-4000-8000-000000000003";
const legacyWorker = "a1000000-0000-4000-8000-000000000004";
const worker = "83000000-0000-4000-8000-000000000003";
const instance = "a1000000-0000-4000-8000-000000000005";
const course = "20000000-0000-4000-8000-000000000001";
const checkpoint = "30000000-0000-4000-8000-000000000002";
const cap = 1_000_000_000;
const charge = 3_001_000;
const occupied = cap - charge;
const q = (value) => "'" + value + "'";

function sql(query) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "docker",
      [
        "exec",
        "-i",
        container,
        "psql",
        "-XtAq",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "supabase_admin",
        "-d",
        database,
      ],
      { windowsHide: true },
    );
    let out = "",
      error = "";
    child.stdout.on("data", (data) => (out += data.toString()));
    child.stderr.on("data", (data) => (error += data.toString()));
    child.once("error", reject);
    child.once("close", (code) => resolve({ code, out: out.trim(), error }));
    child.stdin.end(query);
  });
}
async function check(statement) {
  const result = await sql(statement);
  assert.equal(result.code, 0, result.error);
  return result.out;
}
const exposure = async () =>
  Number(
    await check("select amount from lessonlatch.pudge_exposure where single;"),
  );
const quote = (user, target = checkpoint) =>
  "lessonlatch.pudge_quote(" +
  q(user) +
  "," +
  q(course) +
  "," +
  (target ? q(target) : "null") +
  ")";
const confirm = (user, offer, key) =>
  "lessonlatch.pudge_confirm(" + [user, offer, key].map(q).join(",") + ")";
const bool = async (expression) =>
  assert.equal(await check("select (" + expression + ")::text;"), "true");

await bool(
  "not lessonlatch.pudge_armed('" +
    independent +
    "') and not exists(select 1 from lessonlatch.pudge_slots where program_id='" +
    independent +
    "')",
);
await check(`
 insert into auth.users(id) values(${q(payer)}),(${q(other)}),(${q(learner)}),(${q(teacher)});
 update lessonlatch.educators set auth_user_id=${q(teacher)} where id=(select educator_id from lessonlatch.courses where id=${q(course)});
 insert into lessonlatch.pudge_slots(slot,learner_id) values(1,${q(payer)}),(2,${q(payer)}),(3,${q(other)});
 insert into lessonlatch.pudge_slots(program_id,slot,learner_id) values(${q(independent)},1,${q(learner)});
 insert into lessonlatch.workers values(${q(legacyWorker)},${q(legacy)},true),(${q(worker)},${q(independent)},true);
 select lessonlatch.pudge_heartbeat(${q(legacyWorker)}); select lessonlatch.pudge_heartbeat(${q(worker)});
`);
await bool(
  "lessonlatch.pudge_worker_program('" +
    worker +
    "')='" +
    independent +
    "' and not lessonlatch.pudge_heartbeat(gen_random_uuid())",
);
assert.match(
  (await sql("select " + quote(learner) + ";")).error,
  /Checkout disabled/,
);
await check(`
 update lessonlatch.programs set checkout_enabled=true where mode='pudge';
 insert into lessonlatch.pudge_window(single,armed_until,program_id) values
 (true,clock_timestamp()+interval '10 minutes',${q(legacy)}),(true,clock_timestamp()+interval '10 minutes',${q(independent)});
 update lessonlatch.programs set global_settled=${occupied} where id=${q(legacy)};
`);
await bool(quote(learner, null) + " is null and " + quote(other) + " is null");
const offer = await check("select " + quote(learner) + "->>'quoteId';");
assert.match(
  (await sql("select " + confirm(learner, offer, "no-consent") + ";")).error,
  /Authorized budget unavailable/,
);
await check(
  [payer, learner]
    .map(
      (user) => `select set_config('request.jwt.claim.sub',${q(user)},false);
 select public.authorize_budget(15000000);`,
    )
    .join("\n"),
);
const excess =
  await sql(`select set_config('request.jwt.claim.sub',${q(learner)},false);
 select public.authorize_budget(15000001);`);
assert.match(excess.error, /Budget exceeds allowed range/);
const legacyOffer = await check("select " + quote(payer) + "->>'quoteId';");
const results = await Promise.all([
  sql(
    "select " + confirm(payer, legacyOffer, "legacy-race") + "->>'purchaseId';",
  ),
  sql(
    "select " +
      confirm(learner, offer, "independent-race") +
      "->>'purchaseId';",
  ),
]);
assert.equal(results.filter((row) => row.code === 0).length, 1);
assert.match(
  results.find((row) => row.code !== 0).error,
  /Authorized budget unavailable/,
);
assert.equal(await exposure(), cap);
await bool(
  "not has_table_privilege('lessonlatch_app','lessonlatch.pudge_exposure','SELECT') and not has_function_privilege('authenticated','lessonlatch.pudge_room(bigint)','EXECUTE')",
);

const independentWon = results[1].code === 0;
const firstWorker = independentWon ? worker : legacyWorker;
const wrongWorker = independentWon ? legacyWorker : worker;
const won = results.find((row) => row.code === 0).out;
await bool(`lessonlatch.pudge_claim(${q(wrongWorker)},${q(instance)}) is null`);
await bool(
  `not lessonlatch.pudge_prepare_issue(${q(wrongWorker)},${q(instance)},${q(won)},1,'0x'||repeat('a',64))`,
);
await bool(
  `lessonlatch.pudge_permit(${q(wrongWorker)},${q(instance)},${q(won)},1,'issue',null,null) is null`,
);
await bool(
  `not lessonlatch.pudge_report(${q(wrongWorker)},${q(instance)},${q(won)},1,gen_random_uuid(),'{"kind":"ambiguous","action":"issue"}')`,
);

// Keep the losing program from progressing until the aggregate ledger has real room.
await check(
  "update lessonlatch.programs set global_settled=global_settled-3001000 where id=" +
    q(legacy),
);
const loser = independentWon ? payer : learner;
const loserOffer = independentWon ? legacyOffer : offer;
const otherOrder = await check(
  "select " +
    confirm(loser, loserOffer, "second-after-room") +
    "->>'purchaseId';",
);
assert.match(otherOrder, /^[a-f\d-]{36}$/);
assert.equal(await exposure(), cap);
const order = independentWon ? won : otherOrder;
await bool(
  quote(learner) + " is null and " + quote(learner, null) + " is null",
);
await bool(confirm(payer, offer, "unauthorized") + " is null");
await bool(`lessonlatch.pudge_purchase(${q(payer)},${q(order)}) is null`);
await bool(`lessonlatch.pudge_claim(${q(firstWorker)},null) is null`);
const claimed = JSON.parse(
  await check(`select lessonlatch.pudge_claim(${q(worker)},${q(instance)});`),
);
assert.equal(claimed.jobId, order);
assert.equal(claimed.action, "issue");
let generation = claimed.generation;
const expected = upgradeFixture
  ? "0xc7376e016cf6845dfad25e16911a8016f0b0b76b1e2caf409c779f6f118f6612"
  : "0x" + "ab".repeat(32);
const wrong = "0x" + "cd".repeat(32);
const permit = (action, local = "null", fee = "null") =>
  `lessonlatch.pudge_permit(${q(worker)},${q(instance)},${q(order)},${generation},${q(action)},${local},${fee})`;
const prepare = (hash) =>
  `lessonlatch.pudge_prepare_issue(${q(worker)},${q(instance)},${q(order)},${generation},${q(hash)})`;
const report = (value) =>
  `lessonlatch.pudge_report(${q(worker)},${q(instance)},${q(order)},${generation},gen_random_uuid(),${q(JSON.stringify(value))})`;
await bool(permit("issue") + " is null");
await bool(prepare(expected));
await bool("not " + prepare(wrong));
await bool(permit("issue") + " is not null");
await bool(permit("issue") + " is null");
await bool("not " + prepare(wrong));
const receipt = {
  hash: expected,
  status: "Open",
  currency: "Fibt",
  nativeCkb: true,
  amountShannons: "3000000",
  hashAlgorithm: "sha256",
  merchantIdentity:
    "02dcbbc83e613b8e37e93a4d891b2f7d4de3f2f25433e72a23257fa092e8594719",
  genesis: "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606",
  expiresAt: Date.now() + 600000,
};
await bool(
  "not " + report({ kind: "invoice", receipt: { ...receipt, hash: wrong } }),
);
await bool(report({ kind: "invoice", receipt }));
generation = JSON.parse(
  await check(`select lessonlatch.pudge_claim(${q(worker)},${q(instance)});`),
).generation;
await bool(permit("send", "503001000", "1001") + " is null");
await bool(permit("send", "503001000", "50") + " is not null");
await bool(permit("send", "503001000", "50") + " is null");
await bool(report({ kind: "ambiguous", action: "send" }));
await check(
  `update lessonlatch.jobs set available_at=clock_timestamp() where intent_id=${q(order)};`,
);
const observe = JSON.parse(
  await check(`select lessonlatch.pudge_claim(${q(worker)},${q(instance)});`),
);
assert.equal(observe.action, "observe");
generation = observe.generation;
await bool(
  report({ kind: "invoice", receipt: { ...receipt, status: "Received" } }),
);
await bool(
  `not exists(select 1 from lessonlatch.receipts where intent_id=${q(order)})`,
);
assert.equal(await exposure(), cap);
await bool(
  report({ kind: "invoice", receipt: { ...receipt, status: "Paid" } }),
);
await bool(
  report({ kind: "invoice", receipt: { ...receipt, status: "Paid" } }),
);
await bool(
  `exists(select 1 from lessonlatch.reservations where intent_id=${q(order)} and principal_held=0 and fee_held=1000)`,
);
assert.equal(await exposure(), cap);
await bool(
  report({
    kind: "payer",
    hash: expected,
    state: "Success",
    feeShannons: String(firstFee),
    drained: true,
  }),
);
assert.equal(await exposure(), cap - (1000 - firstFee));
await bool(`(select count(*) from lessonlatch.receipts where intent_id=${q(order)})=1 and
 (select count(*) from lessonlatch.entitlements where receipt_id=${q(order)})=1 and
 (select sum(global_held+global_settled) from lessonlatch.programs where mode='pudge')=(select amount from lessonlatch.pudge_exposure where single)`);
const educator =
  await check(`select set_config('request.jwt.claim.sub',(select auth_user_id::text from lessonlatch.educators limit 1),false);
 select public.my_pudge_educator_earnings()->>'settlements';
 select public.my_educator_earnings()->>'settlements';`);
assert.deepEqual(educator.split("\n").slice(-2), ["1", "0"]);
const otherEducator = "a1000000-0000-4000-8000-000000000007";
const privateReports = await check(
  "begin; insert into auth.users(id) values(" +
    q(otherEducator) +
    "); " +
    "insert into lessonlatch.educators(auth_user_id,name) values(" +
    q(otherEducator) +
    ",'Isolated second educator'); " +
    "set local role authenticated; select set_config('request.jwt.claim.sub'," +
    q(otherEducator) +
    ",true); " +
    "select jsonb_build_array(public.my_pudge_educator_earnings(),public.my_educator_earnings()); rollback;",
);
for (const report of JSON.parse(privateReports.split("\n").at(-1))) {
  assert.deepEqual(
    [
      report.settlements,
      report.uniqueLearners,
      report.grossShannons,
      report.courses,
    ],
    [0, 0, "0", []],
  );
}
console.log(
  "PASS both educator reporting modes isolate another authenticated educator's course and receipt attribution.",
);
console.log(
  "PASS concurrent legacy and independent reservations share one 10 CKB cap; delayed settlement, exact fee and repeated Paid reports reconcile once. Independent slot, consent, worker, credentials boundary, hash and permits remain fenced.",
);

if (upgradeFixture) {
  const draft = readFileSync(
    "supabase/proposed/202612120012_pudge_learn_to_own.sql",
    "utf8",
  );
  // Mirror the hosted legacy state: issuance authorized, no payment hash or send authorization.
  const legacyOrder = independentWon ? otherOrder : won;
  await check(
    "update lessonlatch.attempts set state='issuance_unknown' where intent_id=" +
      q(legacyOrder) +
      "; " +
      "insert into lessonlatch.permits(intent_id,action,worker_id,generation,execute_by) values(" +
      q(legacyOrder) +
      ",'issue'," +
      q(legacyWorker) +
      ",1,clock_timestamp()); " +
      "update lessonlatch.jobs set available_at='infinity' where intent_id=" +
      q(legacyOrder) +
      ";",
  );
  // Undo only the artificial settled stress balance of the legacy fixture.
  await check(
    "update lessonlatch.programs set checkout_enabled=false, global_settled=case when id=" +
      q(legacy) +
      " then 0 else global_settled end where mode='pudge'; update lessonlatch.pudge_window set armed_until=clock_timestamp();",
  );
  assert.equal(await exposure(), 6001000);
  const snapshot = () =>
    check(
      "select jsonb_build_array((select to_jsonb(r) from lessonlatch.receipts r where intent_id=" +
        q(order) +
        "),(select to_jsonb(e) from lessonlatch.entitlements e where receipt_id=" +
        q(order) +
        "), (select to_jsonb(s) from lessonlatch.pudge_slots s where program_id=" +
        q(independent) +
        " and slot=1))::text;",
    );
  const history = await snapshot();
  await check("begin; " + draft + "; commit;");
  assert.equal(await snapshot(), history);
  await bool(
    "not lessonlatch.pudge_armed(" +
      q(independent) +
      ") and not lessonlatch.pudge_armed(" +
      q(legacy) +
      ")",
  );
  assert.equal(await exposure(), 6001000);
  assert.match(
    (await sql("select " + quote(learner, null) + ";")).error,
    /Checkout disabled/,
  );
  await bool(
    "not has_function_privilege('lessonlatch_app','lessonlatch.pudge_upgrade_credit(uuid)','EXECUTE')",
  );
  await check(
    "update lessonlatch.programs set checkout_enabled=true where id=" +
      q(independent) +
      "; update lessonlatch.pudge_window set armed_until=clock_timestamp()+interval '10 minutes' where program_id=" +
      q(independent) +
      "; select lessonlatch.pudge_heartbeat(" +
      q(worker) +
      ");",
  );
  await bool(quote(learner) + " is null");
  assert.match(
    (await sql("select " + quote(other, null) + ";")).error,
    /Checkout disabled/,
  );
  const quoteOne = JSON.parse(
    await check("select " + quote(learner, null) + ";"),
  );
  const quoteTwo = JSON.parse(
    await check("select " + quote(learner, null) + ";"),
  );
  assert.deepEqual(
    [
      quoteOne.kind,
      quoteOne.principalShannons,
      quoteOne.feeCapShannons,
      quoteOne.maxDebitShannons,
      quoteOne.referenceCreditCents,
      quoteOne.referencePriceCents,
    ],
    ["upgrade", "9000000", "1000", "9001000", "300", "900"],
  );
  const remaining = [
    "30000000-0000-4000-8000-000000000003",
    "30000000-0000-4000-8000-000000000004",
  ];
  assert.deepEqual(quoteOne.uncoveredCheckpointIds, remaining);
  await bool(
    "(select lessonlatch.pudge_scope(q) is null from jsonb_populate_record(null::lessonlatch.quotes,(select to_jsonb(q) from lessonlatch.quotes q where id=" +
      q(quoteOne.quoteId) +
      ') || \'{"coverage":["30000000-0000-4000-8000-000000000002","30000000-0000-4000-8000-000000000004"]}\') q)',
  );
  await bool(
    "(select lessonlatch.pudge_scope(q) is null from jsonb_populate_record(null::lessonlatch.quotes,(select to_jsonb(q) from lessonlatch.quotes q where id=" +
      q(quoteOne.quoteId) +
      ') || \'{"price_version_id":"40000000-0000-4000-8000-000000000002"}\') q)',
  );
  const first =
    "select " +
    confirm(learner, quoteOne.quoteId, "upgrade-one") +
    "->>'purchaseId';";
  const second =
    "select " +
    confirm(learner, quoteTwo.quoteId, "upgrade-two") +
    "->>'purchaseId';";
  const race = await Promise.all([sql(first), sql(first), sql(second)]);
  const paidSlot = race.find((x) => x.code === 0)?.out;
  assert.match(paidSlot ?? "", /^[a-f0-9-]{36}$/);
  assert.ok(
    race.some((x) => x.code !== 0 && /Checkout disabled/.test(x.error)),
  );
  assert.ok(race.filter((x) => x.code === 0).every((x) => x.out === paidSlot));
  await bool(
    "(select count(*)=2 from lessonlatch.intents where program_id=" +
      q(independent) +
      ")",
  );
  assert.equal(await exposure(), 15002000);
  await bool(
    "lessonlatch.pudge_claim(" +
      q(legacyWorker) +
      "," +
      q(instance) +
      ") is null",
  );
  const claimUpgrade = async () =>
    JSON.parse(
      await check(
        "select lessonlatch.pudge_claim(" +
          q(worker) +
          "," +
          q(instance) +
          ");",
      ),
    );
  let fence = (await claimUpgrade()).generation;
  const upgradeHash = "0x" + "ed".repeat(32);
  const allow = (action, local = "null", fee = "null") =>
    "lessonlatch.pudge_permit(" +
    [q(worker), q(instance), q(paidSlot), fence, q(action), local, fee].join(
      ",",
    ) +
    ")";
  const observeUpgrade = (payload) =>
    "lessonlatch.pudge_report(" +
    [
      q(worker),
      q(instance),
      q(paidSlot),
      fence,
      "gen_random_uuid()",
      q(JSON.stringify(payload)),
    ].join(",") +
    ")";
  await bool(allow("issue") + " is null");
  await bool(
    "lessonlatch.pudge_prepare_issue(" +
      [q(worker), q(instance), q(paidSlot), fence, q(upgradeHash)].join(",") +
      ")",
  );
  await bool(allow("issue") + " is not null");
  await bool(allow("issue") + " is null");
  const invoice = { ...receipt, hash: upgradeHash, amountShannons: "9000000" };
  await bool(observeUpgrade({ kind: "invoice", receipt: invoice }));
  fence = (await claimUpgrade()).generation;
  await bool(allow("send", "509001000", "1001") + " is null");
  await bool(allow("send", "509000999", "0") + " is null");
  await bool(allow("send", "509001000", "0") + " is not null");
  await bool(allow("send", "509001000", "0") + " is null");
  await bool(
    observeUpgrade({
      kind: "invoice",
      receipt: { ...invoice, status: "Paid" },
    }),
  );
  await bool(
    observeUpgrade({
      kind: "invoice",
      receipt: { ...invoice, status: "Paid" },
    }),
  );
  await bool(
    observeUpgrade({
      kind: "payer",
      hash: upgradeHash,
      state: "Success",
      feeShannons: "0",
      drained: true,
    }),
  );
  assert.equal(await exposure(), 15001000);
  assert.equal(await snapshot(), history);
  const final = await check(
    "select count(*) from lessonlatch.entitlements where learner_id=" +
      q(learner) +
      "; select count(*) from lessonlatch.receipts where learner_id=" +
      q(learner) +
      "; select limit_shannons||':'||settled||':'||held from lessonlatch.budgets where learner_id=" +
      q(learner) +
      ";",
  );
  assert.deepEqual(final.split("\n"), ["3", "2", "15000000:12000000:0"]);
  console.log(
    "PASS staged 4E migration: preserved history, exact scope, concurrent upgrade and one-time execution, paid replay, fee release, and two new entitlements.",
  );
  const fullLearner = "a1000000-0000-4000-8000-000000000007";
  const fullDraft = readFileSync(
    "supabase/proposed/202612120013_pudge_direct_full_course.sql",
    "utf8",
  );
  await check(`
  update lessonlatch.programs set checkout_enabled=false where mode='pudge';
  update lessonlatch.pudge_window set armed_until=clock_timestamp();
  alter table auth.users add column if not exists email_confirmed_at timestamptz;
  insert into auth.users(id,email,email_confirmed_at) values('${fullLearner}','lessonlatch-pudge-full-course@example.invalid',now());
  `);
  const priorFingerprint = () =>
    check(`
    select md5(jsonb_build_array(
      (select jsonb_agg(to_jsonb(i) order by id) from lessonlatch.intents i where learner_id<>'${fullLearner}'),
      (select jsonb_agg(to_jsonb(r) order by intent_id) from lessonlatch.receipts r where learner_id<>'${fullLearner}'),
      (select jsonb_agg(to_jsonb(e) order by receipt_id, checkpoint_id) from lessonlatch.entitlements e where learner_id<>'${fullLearner}'),
      (select jsonb_agg(to_jsonb(s) order by slot) from lessonlatch.pudge_slots s where program_id='${independent}' and slot<3),
      (select to_jsonb(h) from lessonlatch.reservations h where intent_id='${legacyOrder}')
    )::text);
  `);
  const beforeFull = await priorFingerprint();
  assert.match(
    (await sql("begin; " + fullDraft)).error,
    /approved confirmed and unused Auth identity/,
  );
  await check(
    "begin; select set_config('lessonlatch.phase4f_learner'," +
      q(fullLearner) +
      ",true); " +
      fullDraft +
      "; commit;",
  );
  assert.equal(await priorFingerprint(), beforeFull);
  const launcherDb = {
    async query(statement, params) {
      const working = statement.replace(/\$(\d+)/g, (_placeholder, index) => {
        const value = params[Number(index) - 1];
        return Array.isArray(value)
          ? "array[" + value.map(q).join(",") + "]"
          : q(value);
      });
      return { rows: [{ ready: (await check(working)) === "t" }] };
    },
  };
  await verifyFullCourseConfiguration(launcherDb, fullLearner);
  await assert.rejects(
    verifyFullCourseConfiguration(launcherDb, learner),
    /not ready/,
  );

  await bool(`not lessonlatch.pudge_armed('${independent}')
    and not lessonlatch.pudge_armed('${legacy}')
    and lessonlatch.learner_program('${fullLearner}')='${independent}'
    and (lessonlatch.pudge_next('${independent}')).slot=3
    and not exists(select 1 from lessonlatch.budgets where learner_id='${fullLearner}')
    and not has_function_privilege('authenticated','lessonlatch.pudge_full_course_new_learner(uuid)','EXECUTE')`);
  await check(`
    update lessonlatch.programs set checkout_enabled=true where id='${independent}';
    update lessonlatch.pudge_window set armed_until=clock_timestamp()+interval '10 minutes' where program_id='${independent}';
    select lessonlatch.pudge_heartbeat('${worker}');
  `);
  await bool(
    quote(fullLearner) + " is null and " + quote(learner, null) + " is null",
  );
  const fullOffer = JSON.parse(
    await check("select " + quote(fullLearner, null) + ";"),
  );
  const fullOffer2 = JSON.parse(
    await check("select " + quote(fullLearner, null) + ";"),
  );
  assert.deepEqual(
    [
      fullOffer.kind,
      fullOffer.referenceCreditCents,
      fullOffer.referencePriceCents,
      fullOffer.principalShannons,
      fullOffer.feeCapShannons,
      fullOffer.maxDebitShannons,
    ],
    ["full_course", "0", "1200", "12000000", "1000", "12001000"],
  );
  assert.deepEqual(fullOffer.uncoveredCheckpointIds, [
    checkpoint,
    ...remaining,
  ]);
  const scope = (
    delta,
  ) => `(select lessonlatch.pudge_scope(q) from jsonb_populate_record(null::lessonlatch.quotes,
    (select to_jsonb(q) from lessonlatch.quotes q where id='${fullOffer.quoteId}')||${q(JSON.stringify(delta))}::jsonb) q)`;
  await bool(scope({}) + "=3");
  for (const invalid of [
    { learner_id: learner },
    { target_checkpoint: checkpoint },
    { coverage: remaining },
    { price_version_id: "40000000-0000-4000-8000-000000000002" },
    { course_id: "20000000-0000-4000-8000-000000000002" },
    { principal: 9000000 },
    { fee_cap: 1001 },
    { reference_cents: 900 },
  ])
    await bool(scope(invalid) + " is null");
  await bool(confirm(learner, fullOffer.quoteId, "cross-learner") + " is null");
  assert.match(
    (
      await sql(
        "select " + confirm(fullLearner, fullOffer.quoteId, "no-consent") + ";",
      )
    ).error,
    /Authorized budget unavailable/,
  );
  await check(
    `select set_config('request.jwt.claim.sub','${fullLearner}',false); select public.authorize_budget(15000000);`,
  );
  const confirmFull = (offer, key) =>
    "select " + confirm(fullLearner, offer, key) + "->>'purchaseId';";
  const one = confirmFull(fullOffer.quoteId, "phase4f-one");
  const two = confirmFull(fullOffer2.quoteId, "phase4f-other");
  const racing = await Promise.all([sql(one), sql(one), sql(two)]);
  const fullOrder = racing.find((r) => r.code === 0)?.out;
  assert.match(fullOrder ?? "", /^[a-f0-9-]{36}$/);
  assert.ok(
    racing.some((r) => r.code !== 0 && /Checkout disabled/.test(r.error)),
  );
  const winner = racing[2].code === 0 ? two : one;
  const losing = racing[2].code === 0 ? one : two;
  assert.equal(await check(winner), fullOrder);
  assert.match((await sql(losing)).error, /Checkout disabled/);
  assert.ok(
    racing.filter((r) => r.code === 0).every((r) => r.out === fullOrder),
  );
  assert.equal(await exposure(), 27002000);
  await bool(
    `lessonlatch.pudge_claim('${legacyWorker}','${instance}') is null`,
  );
  await bool(`lessonlatch.pudge_purchase('${learner}','${fullOrder}') is null
    and lessonlatch.pudge_purchase('${fullLearner}','${paidSlot}') is null`);
  let gen = (await claimUpgrade()).generation;
  const fullHash = "0x" + "fe".repeat(32);
  const fullPermit = (action, local = "null", fee = "null") =>
    `lessonlatch.pudge_permit('${worker}','${instance}','${fullOrder}',${gen},'${action}',${local},${fee})`;
  const fullReport = (payload) =>
    `lessonlatch.pudge_report('${worker}','${instance}','${fullOrder}',${gen},gen_random_uuid(),${q(JSON.stringify(payload))})`;
  await bool(fullPermit("issue") + " is null");
  await bool(
    `lessonlatch.pudge_prepare_issue('${worker}','${instance}','${fullOrder}',${gen},'${fullHash}')`,
  );
  await bool(
    `not lessonlatch.pudge_prepare_issue('${worker}','${instance}','${fullOrder}',${gen},'0x'||repeat('d',64))`,
  );
  await bool(fullPermit("issue") + " is not null");
  await bool(fullPermit("issue") + " is null");
  const fullInvoice = {
    ...invoice,
    hash: fullHash,
    amountShannons: "12000000",
  };
  await bool(fullReport({ kind: "invoice", receipt: fullInvoice }));
  gen = (await claimUpgrade()).generation;
  await bool(fullPermit("send", "512000999", "0") + " is null");
  await bool(fullPermit("send", "512001000", "1001") + " is null");
  await bool(fullPermit("send", "512001000", "0") + " is not null");
  await bool(fullPermit("send", "512001000", "0") + " is null");
  await bool(
    fullReport({
      kind: "invoice",
      receipt: { ...fullInvoice, status: "Paid" },
    }),
  );
  await bool(
    fullReport({
      kind: "payer",
      hash: fullHash,
      state: "Success",
      feeShannons: "0",
      drained: true,
    }),
  );
  assert.equal(await exposure(), 27001000);
  assert.equal(await priorFingerprint(), beforeFull);
  const fullState = await check(`
    select count(*) from lessonlatch.entitlements where learner_id='${fullLearner}' and receipt_id='${fullOrder}';
    select count(*) from lessonlatch.receipts where learner_id='${fullLearner}';
    select limit_shannons||':'||settled||':'||held from lessonlatch.budgets where learner_id='${fullLearner}';
    select set_config('request.jwt.claim.sub','${teacher}',false);
    select public.my_pudge_educator_earnings();
  `);
  const fullRows = fullState.split("\n");
  assert.deepEqual(fullRows.slice(0, 3), ["3", "1", "15000000:12000000:0"]);
  const report = JSON.parse(fullRows.at(-1));
  assert.deepEqual(
    [
      report.uniqueLearners,
      report.settlements,
      report.checkpointPurchases,
      report.upgrades,
      report.fullCoursePurchases,
      report.grossCents,
      report.illustrativeCommissionCents,
      report.hypotheticalNetCents,
      report.grossShannons,
    ],
    [2, 3, 1, 1, 1, "2400", "288", "2112", "24000000"],
  );
  console.log(
    "PASS staged 4F migration: new learner isolation, exact quote, consent, concurrent confirmation, one-time execution, all entitlements, cap and educator totals.",
  );
}
