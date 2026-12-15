import { checkoutSandbox } from "@lessonlatch/database/checkout-sandbox";

export function sameOrigin(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  const expected = new URL(host ? url.protocol + "//" + host : url.origin);
  if (origin === expected.origin) return true;

  // Next.js can canonicalize IPv4 loopback to localhost. Accept those exact
  // origins on the same local HTTP port and keep other origins distinct.
  if (expected.protocol !== "http:") return false;
  if (expected.hostname === "localhost")
    return (
      origin === "http://127.0.0.1" + (expected.port ? ":" + expected.port : "")
    );
  if (expected.hostname === "127.0.0.1")
    return (
      origin === "http://localhost" + (expected.port ? ":" + expected.port : "")
    );
  return false;
}

export function accountWritesEnabled() {
  return (
    checkoutSandbox().mode === "standard" &&
    process.env.LESSONLATCH_HOSTED_READ_ONLY !== "1" &&
    Boolean(process.env.LESSONLATCH_DATABASE_URL)
  );
}

export function supabaseConfig() {
  if (checkoutSandbox().mode === "invalid") return null;
  // Resolve these values together at runtime on the server, never from a build-time project.
  const environment = process.env;
  const url = Reflect.get(environment, "NEXT_PUBLIC_SUPABASE_URL") as
    string | undefined;
  const key = Reflect.get(
    environment,
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ) as string | undefined;
  return url && key ? { url, key } : null;
}
