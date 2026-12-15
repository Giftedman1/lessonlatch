import pg from "pg";
import { checkoutSandbox } from "./checkout-sandbox";
import { supabaseRootCa } from "./supabase-ca";

let pool: pg.Pool | undefined;
let poolTarget: string | undefined;
function runtimePool(sandbox: ReturnType<typeof checkoutSandbox>) {
  const value = process.env.LESSONLATCH_DATABASE_URL;
  if (!value) throw new Error("Simulation database is unavailable");
  const url = sandbox.mode === "sandbox" ? sandbox.database : new URL(value);
  const local =
    url.hostname === "127.0.0.1" &&
    process.env.LESSONLATCH_LOCAL_DB_TEST === "1";
  const username = decodeURIComponent(url.username);
  if (
    sandbox.mode !== "sandbox" &&
    (!["postgresql:", "postgres:"].includes(url.protocol) ||
      !url.password ||
      (local
        ? username !== "lessonlatch_app"
        : !(
            (/^aws-\d+-eu-central-1\.pooler\.supabase\.com$/.test(
              url.hostname,
            ) &&
              username === "lessonlatch_app.jrnwogugiyeofmuzmwtx") ||
            (url.hostname === "db.jrnwogugiyeofmuzmwtx.supabase.co" &&
              username === "lessonlatch_app")
          )))
  ) {
    throw new Error("Unexpected simulation database target");
  }
  if (pool) {
    if (poolTarget !== value)
      throw new Error("Simulation database target changed");
    return pool;
  }
  poolTarget = value;
  pool = new pg.Pool({
    host: url.hostname,
    port: Number(url.port || 5432),
    database: decodeURIComponent(url.pathname.slice(1)),
    user: username,
    password: decodeURIComponent(url.password),
    ssl: local
      ? false
      : {
          ca: supabaseRootCa,
          rejectUnauthorized: true,
          servername: url.hostname,
        },
    max: 1,
    connectionTimeoutMillis: 8_000,
    statement_timeout: 8_000,
  });
  pool.on("error", () => {
    /* The next request opens a replacement connection. */
  });
  return pool;
}

const statements = {
  demoMember: "select lessonlatch.demo_member($1) as result",
  authorizeBudget:
    "select lessonlatch.authorize_budget_for_learner($1,$2) as result",
  setCheckpointProgress:
    "select lessonlatch.set_checkpoint_progress_for_learner($1,$2) as result",
  pudgeQuote: "select lessonlatch.pudge_quote($1,$2,$3) as result",
  pudgeConfirm: "select lessonlatch.pudge_confirm($1,$2,$3) as result",
  pudgeHeartbeat: "select lessonlatch.pudge_heartbeat($1) as result",
  pudgeClaim: "select lessonlatch.pudge_claim($1,$2) as result",
  pudgePrepareIssue:
    "select lessonlatch.pudge_prepare_issue($1,$2,$3,$4,$5) as result",
  pudgePermit:
    "select lessonlatch.pudge_permit($1,$2,$3,$4,$5,$6,$7) as result",
  pudgeReport: "select lessonlatch.pudge_report($1,$2,$3,$4,$5,$6) as result",
  quote: "select lessonlatch.sim_quote_details($1,$2,$3) as result",
  confirm: "select lessonlatch.sim_confirm($1,$2,$3) as result",
  purchase:
    "select coalesce(lessonlatch.sim_purchase($1,$2),lessonlatch.pudge_purchase($1,$2)) as result",
  heartbeat: "select lessonlatch.sim_heartbeat($1) as result",
  claim: "select lessonlatch.sim_claim($1,$2) as result",
  permit: "select lessonlatch.sim_permit($1,$2,$3,$4,$5) as result",
  report: "select lessonlatch.sim_report($1,$2,$3,$4,$5,$6) as result",
} as const;

export async function simulationQuery(
  operation: keyof typeof statements,
  values: readonly (string | null)[],
): Promise<unknown> {
  const sandbox = checkoutSandbox();
  if (
    sandbox.mode === "invalid" ||
    (sandbox.mode === "sandbox" &&
      (operation.startsWith("pudge") || operation === "setCheckpointProgress"))
  )
    throw new Error("Sandbox operation unavailable");
  let statement: string = statements[operation];
  if (sandbox.mode === "sandbox" && operation === "authorizeBudget")
    statement = "select lessonlatch.demo_authorize_budget($1,$2) as result";
  if (sandbox.mode === "sandbox" && operation === "purchase")
    statement = "select lessonlatch.sim_purchase($1,$2) as result";
  const result = await runtimePool(sandbox).query<{ result: unknown }>(
    statement,
    [...values],
  );
  return result.rows[0]?.result ?? null;
}
