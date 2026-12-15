export function authToken(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{32,256}$/.test(value);
}
