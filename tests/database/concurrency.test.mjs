import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
const [container, database] = process.argv.slice(2);
assert.match(container, /^[a-f\d]{64}$/);
assert.equal(database, "lessonlatch_phase1");
const learners = Array.from({ length: 4 }, () => randomUUID());
const course = "20000000-0000-4000-8000-000000000001";
const checkpoint = "30000000-0000-4000-8000-000000000002";
const sql = (query) =>
  new Promise((resolve, reject) => {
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
async function checked(query) {
  const result = await sql(query);
  if (result.code !== 0)
    throw new Error("Disposable database assertion failed\n" + result.error);
  return result.out;
}
await checked(`
  insert into auth.users(id) values ${learners.map((id) => "('" + id + "')").join(",")};
  insert into lessonlatch.simulation_members values ${learners.map((id) => "('" + id + "')").join(",")};
  ${learners.map((id) => "select set_config('request.jwt.claim.sub','" + id + "',false);select public.authorize_budget(15000000);").join("\n")}
  update lessonlatch.workers set simulation_heartbeat_at=clock_timestamp();
`);
async function quote(learner) {
  const id = await checked(
    "select lessonlatch.sim_quote('" +
      learner +
      "','" +
      course +
      "','" +
      checkpoint +
      "')->>'quoteId';",
  );
  assert.match(id, /^[a-f\d-]{36}$/);
  return id;
}
const confirm = (learner, quoteId, key) =>
  sql(
    "select lessonlatch.sim_confirm('" +
      learner +
      "','" +
      quoteId +
      "','" +
      key +
      "')->>'purchaseId';",
  );
const [first, second, third, fourth] = await Promise.all(learners.map(quote));

// Quote expiry and changed fee cap are distinct reasons for the same stale-quote guard.
const expired = await quote(learners[0]);
await checked(
  "update lessonlatch.quotes set expires_at=clock_timestamp()-interval '1 second' where id='" +
    expired +
    "';",
);
assert.match(
  (await confirm(learners[0], expired, "expired")).error,
  /Quote expired or changed/,
);
await checked(
  "update lessonlatch.programs set fee_cap=fee_cap+1 where mode='simulation';",
);
assert.match(
  (await confirm(learners[1], second, "stale-fee")).error,
  /Quote expired or changed/,
);
await checked(
  "update lessonlatch.programs set fee_cap=fee_cap-1 where mode='simulation';",
);

const initial = await checked(
  "select global_held from lessonlatch.programs where mode='simulation';",
);
const [duplicateA, duplicateB, independent] = await Promise.all([
  confirm(learners[0], first, "same-key"),
  confirm(learners[0], first, "same-key"),
  confirm(learners[1], second, "other-learner"),
]);
for (const result of [duplicateA, duplicateB, independent])
  assert.equal(result.code, 0, result.error);
assert.match(duplicateA.out, /^[a-f\d-]{36}$/);
assert.equal(duplicateA.out, duplicateB.out);
assert.notEqual(duplicateA.out, independent.out);
assert.equal(
  await checked(
    "select global_held from lessonlatch.programs where mode='simulation';",
  ),
  String(BigInt(initial) + 6002000n),
);

await checked(
  "update lessonlatch.programs set global_cap=global_held+global_settled+3001000 where mode='simulation';",
);
const oneSlot = await Promise.all([
  confirm(learners[2], third, "cap-a"),
  confirm(learners[3], fourth, "cap-b"),
]);
assert.equal(oneSlot.filter((result) => result.code === 0).length, 1);
assert.match(
  oneSlot.find((result) => result.code !== 0).error,
  /Authorized budget unavailable/,
);
assert.equal(
  await checked(
    "select (global_held+global_settled=global_cap)::text from lessonlatch.programs where mode='simulation';",
  ),
  "true",
);

const pending = await checked(`
  select set_config('request.jwt.claim.sub','${learners[0]}',false);
  set role authenticated;
  select public.my_purchase_activity()->0->>'status';
`);
assert.equal(pending.split("\n").at(-1), "pending");
assert.equal(
  await checked(`
  select (not has_table_privilege('authenticated','lessonlatch.simulation_observations','SELECT')
    and not has_table_privilege('lessonlatch_app','lessonlatch.simulation_observations','SELECT')
    and has_table_privilege(current_user,'lessonlatch.simulation_observations','SELECT'))::text;
`),
  "true",
);

await checked("update lessonlatch.workers set simulation_heartbeat_at=null;");
const offline = await quote(learners[3]);
assert.match(
  (await confirm(learners[3], offline, "offline")).error,
  /Simulation worker offline/,
);
assert.equal(
  (await confirm(learners[0], first, "same-key")).out,
  duplicateA.out,
);
console.log(
  "PASS independent SQL connections, concurrent idempotency, distinct purchases, shared cap, expiry, stale fee cap, offline confirmation, and administrative evidence isolation.",
);
