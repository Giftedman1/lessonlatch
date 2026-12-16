const productionProject = "ngkowcpbshepxeyvoajs";
const acceptedProjects = new Set([
  "jrnwogugiyeofmuzmwtx",
  "ngkowcpbshepxeyvoajs",
]);

export function validPublicAuthProject(
  project: string | undefined,
  url: string | undefined,
) {
  if (!project || !url || acceptedProjects.has(project)) return false;
  if (project === "local") return url === "http://127.0.0.1:54321";
  return (
    /^[a-z0-9]{20}$/.test(project) &&
    url === "https://" + project + ".supabase.co"
  );
}

export function publicAuthEnabled(env = process.env) {
  const production = env.LESSONLATCH_MARKETPLACE_PRODUCTION === "1";
  const bound = production
    ? env.LESSONLATCH_PUBLIC_AUTH_PROJECT === productionProject &&
      env.NEXT_PUBLIC_SUPABASE_URL ===
        "https://" + productionProject + ".supabase.co" &&
      env.LESSONLATCH_MARKETPLACE === "1" &&
      env.LESSONLATCH_SIMULATION_ENABLED === "0"
    : validPublicAuthProject(
        env.LESSONLATCH_PUBLIC_AUTH_PROJECT,
        env.NEXT_PUBLIC_SUPABASE_URL,
      );
  return (
    bound &&
    env.LESSONLATCH_PUBLIC_AUTH === "1" &&
    env.LESSONLATCH_HOSTED_READ_ONLY !== "1" &&
    env.LESSONLATCH_SANDBOX_PROJECT_REF === undefined &&
    !env.LESSONLATCH_DATABASE_URL
  );
}

export function authEmailWorkflows(env = process.env) {
  return publicAuthEnabled(env) && env.LESSONLATCH_AUTH_EMAIL_WORKFLOWS === "1";
}

export function marketplaceEnabled(env = process.env) {
  return publicAuthEnabled(env) && env.LESSONLATCH_MARKETPLACE === "1";
}

export function publicRegistrationEnabled(env = process.env) {
  return (
    publicAuthEnabled(env) &&
    (env.LESSONLATCH_MARKETPLACE_PRODUCTION !== "1" ||
      env.LESSONLATCH_PUBLIC_REGISTRATION === "1")
  );
}
