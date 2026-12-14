import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";

const [container, database] = process.argv.slice(2);
assert.match(container, /^[a-f\d]{64}$/);
assert.equal(database, "lessonlatch_multi_course");
function sql(input) {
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
    child.stdout.on("data", (data) => {
      out += data;
    });
    child.stderr.on("data", (data) => {
      error += data;
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, out: out.trim(), error }));
    child.stdin.end(input);
  });
}
async function checked(input) {
  const result = await sql(input);
  assert.equal(result.code, 0, result.error);
  return result.out.split("\n").at(-1);
}
const [learner, other, educator] = Array.from({ length: 3 }, () =>
  randomUUID(),
);
const worker = "81000000-0000-4000-8000-000000000001";
const observer = "81000000-0000-4000-8000-000000000002";
const [instance, replacement] = [randomUUID(), randomUUID()];
const courseFixture = (slug, prices) => ({
  id: randomUUID(),
  slug,
  price: randomUUID(),
  parts: [0, ...prices].map((amount) => ({ id: randomUUID(), amount })),
  total: prices.reduce((sum, value) => sum + value, 0),
});
const alpha = courseFixture("fixture-alpha", [2, 5]);
const beta = courseFixture("fixture-beta", [1, 2, 3]);
const keyFor = (course) => course.slug + "/v1.0.0/step-1/exercise.txt";
const as = (user, query) =>
  "select set_config('request.jwt.claim.sub','" +
  user +
  "',false); set role authenticated; " +
  query;
await checked(
  "insert into auth.users(id) values ('" +
    learner +
    "'),('" +
    other +
    "');" +
    "insert into lessonlatch.simulation_members values ('" +
    learner +
    "'),('" +
    other +
    "');" +
    "insert into lessonlatch.educators(id,name) values ('" +
    educator +
    "','Synthetic educator');" +
    [alpha, beta]
      .map(
        (course) =>
          "insert into lessonlatch.courses(id,educator_id,slug,title,summary,published) values ('" +
          course.id +
          "','" +
          educator +
          "','" +
          course.slug +
          "','Fixture " +
          course.slug +
          "','Disposable only',true);" +
          "insert into lessonlatch.checkpoints(id,course_id,ordinal,title,summary,is_preview) values " +
          course.parts
            .map(
              (part, index) =>
                "('" +
                part.id +
                "','" +
                course.id +
                "'," +
                (index + 1) +
                ",'Step " +
                index +
                "','Synthetic checkpoint'," +
                (index === 0) +
                ")",
            )
            .join(",") +
          ";" +
          "insert into lessonlatch.price_versions(id,course_id,full_cents,full_shannons) values ('" +
          course.price +
          "','" +
          course.id +
          "'," +
          course.total * 100 +
          "," +
          course.total * 1000000 +
          ");" +
          "insert into lessonlatch.checkpoint_prices values " +
          course.parts
            .slice(1)
            .map(
              (part) =>
                "('" +
                course.price +
                "','" +
                course.id +
                "','" +
                part.id +
                "'," +
                part.amount * 100 +
                "," +
                part.amount * 1000000 +
                ")",
            )
            .join(",") +
          ";" +
          "update lessonlatch.price_versions set published=true where id='" +
          course.price +
          "';" +
          "insert into lessonlatch.assets(checkpoint_id,object_key,published) values ('" +
          course.parts[1].id +
          "','" +
          keyFor(course) +
          "',true);",
      )
      .join("\n") +
    "update lessonlatch.programs set checkout_enabled=true, global_cap=13002000 where mode='simulation';" +
    "insert into lessonlatch.workers(id,program_id,enabled) values ('" +
    worker +
    "',(lessonlatch.sim_program()).id,true),('" +
    observer +
    "',(lessonlatch.sim_program()).id,true) on conflict (id) do update set enabled=true;" +
    "select lessonlatch.sim_heartbeat('" +
    worker +
    "');",
);
for (const user of [learner, other])
  await checked(as(user, "select public.authorize_budget(15000000);"));
const uuidSql = (value) => "'" + value + "'";
const quote = async (user, course, part) =>
  JSON.parse(
    await checked(
      "select lessonlatch.sim_quote_details(" +
        [user, course.id].map(uuidSql).join(",") +
        "," +
        (part ? uuidSql(part.id) : "null") +
        ");",
    ),
  );
const confirm = (user, quoteId, name) =>
  sql(
    "select lessonlatch.sim_confirm(" +
      [user, quoteId, name].map(uuidSql).join(",") +
      ")->>'purchaseId';",
  );
const claim = async (who, boot) =>
  JSON.parse(
    await checked(
      "select lessonlatch.sim_claim(" +
        [who, boot].map(uuidSql).join(",") +
        ");",
    ),
  );
const permit = async (who, boot, id, gen, action) =>
  JSON.parse(
    (await checked(
      "select lessonlatch.sim_permit(" +
        [who, boot, id].map(uuidSql).join(",") +
        "," +
        gen +
        ",'" +
        action +
        "');",
    )) || "null",
  );
const report = (who, boot, id, generation, content, event = randomUUID()) =>
  checked(
    "select lessonlatch.sim_report(" +
      [who, boot, id].map(uuidSql).join(",") +
      "," +
      generation +
      ",'" +
      event +
      "', $$" +
      JSON.stringify(content) +
      "$$::jsonb);",
  );
const invoice = (id, amount) => ({
  kind: "invoice",
  receipt: {
    hash: "0x" + createHash("sha256").update(id).digest("hex"),
    merchantIdentity: "simulation-merchant",
    genesis: "simulation-network",
    status: "Open",
    currency: "Fibt",
    nativeCkb: true,
    amountShannons: String(amount),
    expiresAt: Date.now() + 300000,
  },
});
async function beginPayment(id, amount) {
  const job = await claim(worker, instance);
  assert.equal(job.jobId, id);
  assert.equal(job.action, "issue");
  assert.ok(await permit(worker, instance, id, job.generation, "issue"));
  const evidence = invoice(id, amount);
  assert.equal(
    await report(worker, instance, id, job.generation, evidence),
    "t",
  );
  const send = await claim(worker, instance);
  assert.equal(send.jobId, id);
  assert.equal(send.action, "send");
  assert.ok(await permit(worker, instance, id, send.generation, "send"));
  return { evidence, send };
}
async function finishPayment(
  id,
  evidence,
  generation,
  who = worker,
  boot = instance,
) {
  const paid = {
    ...evidence,
    receipt: { ...evidence.receipt, status: "Paid" },
  };
  const event = randomUUID();
  assert.equal(await report(who, boot, id, generation, paid, event), "t");
  assert.equal(
    await report(who, boot, id, generation, {
      kind: "payer",
      hash: evidence.receipt.hash,
      state: "Success",
      feeShannons: "0",
    }),
    "t",
  );
  assert.equal(await report(who, boot, id, generation, paid, event), "t");
}
const first = await quote(learner, alpha, alpha.parts[1]);
assert.equal(first.kind, "checkpoint");
assert.equal(first.referenceCreditCents, "0");
const checkpoint = await confirm(learner, first.quoteId, "fixture-checkpoint");
assert.equal(checkpoint.code, 0, checkpoint.error);
const opened = await beginPayment(checkpoint.out, 2000000);
await finishPayment(checkpoint.out, opened.evidence, opened.send.generation);
assert.equal(
  await checked(
    as(
      learner,
      "select public.can_read_lesson_asset('lessonlatch-content','" +
        keyFor(alpha) +
        "');",
    ),
  ),
  "t",
);
assert.equal(
  await checked(
    as(
      learner,
      "select public.can_read_lesson_asset('lessonlatch-content','" +
        keyFor(beta) +
        "');",
    ),
  ),
  "f",
);
assert.equal(
  await checked(
    as(
      other,
      "select public.can_read_lesson_asset('lessonlatch-content','" +
        keyFor(alpha) +
        "');",
    ),
  ),
  "f",
);
assert.equal(
  await checked(
    as(
      other,
      "select public.my_purchase_receipt('" + checkpoint.out + "') is null;",
    ),
  ),
  "t",
);
assert.match(
  (
    await sql(
      as(
        learner,
        "select public.set_checkpoint_progress('" +
          beta.parts[1].id +
          "',true);",
      ),
    )
  ).error,
  /Checkpoint access required/,
);
await checked(
  as(
    learner,
    "select public.set_checkpoint_progress('" + alpha.parts[1].id + "',true);",
  ),
);
assert.equal(
  await checked(
    as(learner, "select jsonb_array_length(public.my_learning_progress());"),
  ),
  "1",
);

const upgrade = await quote(learner, alpha);
const full = await quote(learner, beta);
assert.equal(upgrade.kind, "upgrade");
assert.equal(upgrade.referenceCreditCents, "200");
assert.equal(upgrade.principalShannons, "5000000");
assert.equal(full.kind, "full_course");
assert.equal(full.referenceCreditCents, "0");
assert.equal(full.principalShannons, "6000000");
assert.equal(full.uncoveredCheckpointIds.length, 3);
const [a, b] = await Promise.all([
  confirm(learner, upgrade.quoteId, "upgrade-a"),
  confirm(learner, full.quoteId, "full-b"),
]);
assert.equal(a.code, 0, a.error);
assert.equal(b.code, 0, b.error);
assert.notEqual(a.out, b.out);
const budget = async () =>
  checked(
    "select held||':'||settled from lessonlatch.budgets where learner_id='" +
      learner +
      "' and program_id=(lessonlatch.sim_program()).id;",
  );
assert.equal(await budget(), "11002000:2000000");
const blocked = await quote(other, beta, beta.parts[1]);
assert.match(
  (await confirm(other, blocked.quoteId, "over-shared-cap")).error,
  /Authorized budget unavailable/,
);
await checked(
  "update lessonlatch.jobs set available_at=clock_timestamp()+interval '2 minutes' where intent_id='" +
    b.out +
    "';",
);
const delayed = await beginPayment(a.out, 5000000);
await checked(
  "update lessonlatch.attempts set review_after=clock_timestamp()-interval '1 second' where intent_id='" +
    a.out +
    "'; update lessonlatch.jobs set expires_at=clock_timestamp()-interval '1 second' where intent_id='" +
    a.out +
    "';",
);
assert.equal(
  await checked(
    "select lessonlatch.sim_purchase('" +
      learner +
      "','" +
      a.out +
      "')->>'pendingReason';",
  ),
  "under_review",
);
assert.equal(await budget(), "11002000:2000000");
assert.equal(
  await checked(
    "select count(*) from lessonlatch.receipts where intent_id in ('" +
      a.out +
      "','" +
      b.out +
      "');",
  ),
  "0",
);
const observation = await claim(observer, replacement);
assert.equal(observation.jobId, a.out);
assert.equal(observation.action, "observe");
assert.equal(
  await permit(observer, replacement, a.out, observation.generation, "send"),
  null,
);
await finishPayment(
  a.out,
  delayed.evidence,
  observation.generation,
  observer,
  replacement,
);
assert.equal(await budget(), "6001000:7000000");
await checked(
  "update lessonlatch.jobs set available_at=clock_timestamp() where intent_id='" +
    b.out +
    "';",
);
const courseBundle = await beginPayment(b.out, 6000000);
await finishPayment(b.out, courseBundle.evidence, courseBundle.send.generation);
assert.equal(await budget(), "0:13000000");
const library = JSON.parse(
  await checked(as(learner, "select public.my_learning_library();")),
);
assert.deepEqual(
  library
    .filter((row) => [alpha.id, beta.id].includes(row.courseId))
    .map((row) => [
      row.courseId,
      row.referenceCreditCents,
      row.fullCoverage,
      row.checkpoints.length,
    ])
    .sort(),
  [
    [alpha.id, "700", true, 2],
    [beta.id, "600", true, 3],
  ].sort(),
);
assert.equal(
  await checked(
    as(learner, "select jsonb_array_length(public.my_learning_progress());"),
  ),
  "1",
);
assert.equal(
  await checked(
    "select count(*) from lessonlatch.intents i join lessonlatch.programs p on i.program_id=p.id where p.mode='pudge';",
  ),
  "0",
);
console.log(
  "PASS synthetic multi-course checkout scopes, different prices and coverage, cross-account asset/receipt denial, independent progress, parallel intents, shared cap and delayed reconciliation.",
);
