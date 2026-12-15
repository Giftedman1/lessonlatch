import assert from "node:assert/strict";

const [auth] = process.argv.slice(2);
assert.match(auth, /^http:\/\/lessonlatch-phase7-auth-[a-f0-9]+-api:9999$/);
const email = "market-fixture@example.com",
  password = "Fixture-Password-2026",
  replacement = "Fixture-Changed-2026";
async function call(path, body, method = "POST", bearer) {
  const headers = { "Content-Type": "application/json" };
  if (bearer) headers.Authorization = "Bearer " + bearer;
  return fetch(auth + path, {
    method,
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
}
try {
  const signup = await call("/signup", { email, password });
  assert.equal(signup.status, 200);
  const created = await signup.json();
  assert.ok(created.access_token);
  const signin = await call("/token?grant_type=password", { email, password });
  assert.equal(signin.status, 200);
  const session = await signin.json();
  assert.equal(session.user.id, created.user.id);
  const change = await call(
    "/user",
    { password: replacement },
    "PUT",
    session.access_token,
  );
  assert.equal(change.status, 200);
  assert.equal(
    (await call("/token?grant_type=password", { email, password })).status,
    400,
  );
  const fresh = await call("/token?grant_type=password", {
    email,
    password: replacement,
  });
  assert.equal(fresh.status, 200);
  assert.equal((await fresh.json()).user.id, session.user.id);
  console.log(
    "Immediate signup and fresh login after authenticated password change passed.",
  );
} catch (error) {
  console.error("Disposable immediate authentication failed:", error.message);
  process.exitCode = 1;
}
