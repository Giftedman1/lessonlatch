const historicalProject = "jrnwogugiyeofmuzmwtx";

export function checkoutSandbox(env: NodeJS.ProcessEnv = process.env) {
  const ref = env.LESSONLATCH_SANDBOX_PROJECT_REF;
  if (ref === undefined) return { mode: "standard" as const };
  const authUrl = `https://${ref}.supabase.co`;
  if (
    !/^[a-z0-9]{20}$/.test(ref) ||
    ref === historicalProject ||
    env.NEXT_PUBLIC_SUPABASE_URL !== authUrl ||
    !env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_") ||
    env.LESSONLATCH_HOSTED_READ_ONLY !== "1" ||
    env.LESSONLATCH_LOCAL_DB_TEST === "1" ||
    env.LESSONLATCH_PUDGE_ADMISSION === "1" ||
    env.LESSONLATCH_PUDGE_EXECUTE === "1" ||
    env.LESSONLATCH_PUDGE_WORKER_TOKEN ||
    env.LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN
  )
    return { mode: "invalid" as const };

  try {
    const database = new URL(env.LESSONLATCH_DATABASE_URL ?? "");
    const pooled = /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(
      database.hostname,
    );
    const direct = database.hostname === `db.${ref}.supabase.co`;
    const port = database.port || "5432";
    if (
      !["postgres:", "postgresql:"].includes(database.protocol) ||
      database.pathname !== "/postgres" ||
      database.search ||
      database.hash ||
      !database.password ||
      !(
        (pooled &&
          database.username === `lessonlatch_demo.${ref}` &&
          ["5432", "6543"].includes(port)) ||
        (direct && database.username === "lessonlatch_demo" && port === "5432")
      )
    )
      return { mode: "invalid" as const };
    return { mode: "sandbox" as const, database };
  } catch {
    return { mode: "invalid" as const };
  }
}
