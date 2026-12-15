import pg from "pg";
import { supabaseRootCa } from "../../../packages/database/src/supabase-ca";

const queries = {
  offline: "select lessonlatch.market_worker_offline($1,$2) as result",
  heartbeat:
    "select lessonlatch.market_worker_heartbeat($1,$2,$3,$4,$5,$6,$7) as result",
  claim: "select lessonlatch.market_worker_claim($1,$2) as result",
  prepare: "select lessonlatch.market_prepare_issue($1,$2,$3,$4,$5) as result",
  permit:
    "select lessonlatch.market_worker_permit($1,$2,$3,$4,$5,$6,$7) as result",
  report:
    "select lessonlatch.market_worker_report($1,$2,$3,$4,$5,$6) as result",
  take: "select lessonlatch.market_take_send($1,$2,$3,$4,$5,$6,$7,$8) as result",
} as const;

export function marketCloudDatabase(
  env: NodeJS.ProcessEnv,
  role: "worker" | "payer" | "merchant",
) {
  const login = "lessonlatch_market_" + role + "_login";
  const project = env.LESSONLATCH_MARKET_DB_PROJECT ?? "";
  const url = new URL(env.LESSONLATCH_MARKET_DATABASE_URL ?? "");
  if (
    project !== "ngkowcpbshepxeyvoajs" ||
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !/^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(url.hostname) ||
    url.port !== "5432" ||
    url.pathname !== "/postgres" ||
    url.search ||
    url.hash ||
    decodeURIComponent(url.username) !== login + "." + project ||
    !url.password
  )
    throw Error("Invalid scoped marketplace database configuration");

  const pool = new pg.Pool({
    host: url.hostname,
    port: 5432,
    database: "postgres",
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ssl: {
      ca: supabaseRootCa,
      rejectUnauthorized: true,
      servername: url.hostname,
    },
    max: 1,
    connectionTimeoutMillis: 2500,
    statement_timeout: 2500,
    query_timeout: 3500,
  });
  pool.on("error", () => {});
  return {
    async query(
      operation: keyof typeof queries,
      values: readonly unknown[],
    ): Promise<unknown> {
      if ((role === "worker") === (operation === "take"))
        throw Error("Unexpected database operation");
      try {
        return (
          await pool.query<{ result: unknown }>(
            operation === "take" && role === "merchant"
              ? "select lessonlatch.market_take_issue($1,$2,$3,$4,$5,$6,$7,$8) as result"
              : queries[operation],
            [...values],
          )
        ).rows[0]?.result;
      } catch {
        throw Error("Marketplace control connection unavailable");
      }
    },
    close: () => pool.end(),
  };
}
