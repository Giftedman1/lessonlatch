import pg from "pg";
import { supabaseRootCa } from "./supabase-ca";

let pool: pg.Pool | undefined;
function runtimePool() {
  const value = process.env.LESSONLATCH_DATABASE_URL;
  if (!value) throw new Error("Simulation database is unavailable");
  if (pool) return pool;
  const url = new URL(value);
  const local =
    url.hostname === "127.0.0.1" &&
    process.env.LESSONLATCH_LOCAL_DB_TEST === "1";
  const username = decodeURIComponent(url.username);
  if (
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    !url.password ||
    (local
      ? username !== "lessonlatch_app"
      : !(
          (/^aws-\d+-eu-central-1\.pooler\.supabase\.com$/.test(url.hostname) &&
            username === "lessonlatch_app.jrnwogugiyeofmuzmwtx") ||
          (url.hostname === "db.jrnwogugiyeofmuzmwtx.supabase.co" &&
            username === "lessonlatch_app")
        ))
  ) {
    throw new Error("Unexpected simulation database target");
  }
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
  const result = await runtimePool().query<{ result: unknown }>(
    statements[operation],
    [...values],
  );
  return result.rows[0]?.result ?? null;
}
