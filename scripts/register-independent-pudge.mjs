import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const program = "50000000-0000-4000-8000-000000000003";
const worker = "83000000-0000-4000-8000-000000000003";
const filename = "202612120011_independent_pudge_acceptance.sql";

export async function registerIndependentPudge({
  db,
  browser,
  privileged,
  snapshot,
  save,
  testPath,
  webPath,
}) {
  const digest = createHash("sha256")
    .update(
      readFileSync("supabase/migrations/" + filename, "utf8").replaceAll(
        "\r\n",
        "\n",
      ),
    )
    .digest("hex");
  const {
    rows: [history],
  } = await db.query(
    "select sha256 from lessonlatch_setup.migrations where filename=$1",
    [filename],
  );
  if (history?.sha256 !== digest)
    throw new Error("INDEPENDENT_PUDGE_MIGRATION_NOT_APPROVED_AND_APPLIED");

  const web = snapshot(webPath);
  const path = "apps/worker/.env.pudge-independent.local";
  const local = snapshot(path);
  if (
    web.LESSONLATCH_PUDGE_ADMISSION === "1" ||
    process.env.LESSONLATCH_PUDGE_ADMISSION === "1" ||
    local.LESSONLATCH_PUDGE_EXECUTE === "1" ||
    process.env.LESSONLATCH_PUDGE_EXECUTE === "1"
  ) {
    throw new Error("INDEPENDENT_PUDGE_REQUIRES_DISARMED_CONFIGURATION");
  }
  const token =
    local.LESSONLATCH_PUDGE_WORKER_TOKEN ??
    web.LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN ??
    randomBytes(32).toString("hex");
  if (
    !/^[a-f0-9]{64}$/.test(token) ||
    token === web.LESSONLATCH_WORKER_TOKEN ||
    token === web.LESSONLATCH_PUDGE_WORKER_TOKEN
  )
    throw new Error("INDEPENDENT_PUDGE_TOKEN_SCOPE");

  const account = snapshot(testPath);
  const emailField = "LESSONLATCH_TEST_PUDGE_INDEPENDENT_EMAIL";
  const passwordField = "LESSONLATCH_TEST_PUDGE_INDEPENDENT_PASSWORD";
  const email =
    account[emailField] ?? "lessonlatch-pudge-independent@example.invalid";
  const password =
    account[passwordField] ?? randomBytes(24).toString("base64url");

  await db.query("begin");
  try {
    await db.query("select pg_catalog.pg_advisory_xact_lock(60421301)");
    const {
      rows: [ready],
    } = await db.query(
      `select
      coalesce((lessonlatch.pudge_program($1)).id=$1,false)
      and not exists(select 1 from lessonlatch.programs where mode='pudge' and checkout_enabled)
      and not exists(select 1 from lessonlatch.pudge_window where program_id=$1)
      and not exists(select 1 from lessonlatch.intents where program_id=$1)
      and (select amount<=1000000000 from lessonlatch.pudge_exposure where single) as ready`,
      [program],
    );
    if (!ready.ready) throw new Error("INDEPENDENT_PUDGE_REGISTRATION_GUARD");
    save(testPath, { [emailField]: email, [passwordField]: password });
    let login = await browser.auth.signInWithPassword({ email, password });
    if (login.error) {
      const created = await privileged.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (created.error)
        throw new Error("INDEPENDENT_PUDGE_LEARNER_CREATION_FAILED");
      login = await browser.auth.signInWithPassword({ email, password });
    }
    const learner = login.data.user?.id;
    if (login.error || !learner || login.data.user.email !== email)
      throw new Error("INDEPENDENT_PUDGE_LEARNER_SIGN_IN_FAILED");
    await db.query(
      `insert into lessonlatch.pudge_slots(program_id,slot,learner_id)
      values($1,1,$2) on conflict(program_id,slot) do nothing`,
      [program, learner],
    );
    await db.query(
      `insert into lessonlatch.workers(id,program_id,enabled)
      values($2,$1,true) on conflict(id) do update set enabled=true where workers.program_id=$1`,
      [program, worker],
    );
    const {
      rows: [membership],
    } = await db.query(
      `select
      exists(select 1 from lessonlatch.pudge_slots where program_id=$1 and slot=1 and learner_id=$2 and intent_id is null)
      and not exists(select 1 from lessonlatch.budgets where program_id=$1 and learner_id=$2)
      and lessonlatch.pudge_worker_program($3)=$1 as scoped`,
      [program, learner, worker],
    );
    if (!membership.scoped)
      throw new Error("INDEPENDENT_PUDGE_MEMBERSHIP_CONFLICT");
    save(path, {
      LESSONLATCH_PUDGE_WORKER_TOKEN: token,
      LESSONLATCH_PUDGE_WORKER_API_URL: "http://127.0.0.1:3000",
      LESSONLATCH_PUDGE_ROUTE: "independent",
      LESSONLATCH_PUDGE_EXECUTE: "0",
    });
    save(webPath, { LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN: token });
    await db.query("commit");
  } catch (error) {
    await db.query("rollback").catch(() => undefined);
    throw error;
  }
  console.log(
    "Independent learner slot and worker registered. No budget consent, armed window, or actual execution was created.",
  );
}
