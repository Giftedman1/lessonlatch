import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";

const [auth, mail] = process.argv.slice(2);
assert.match(auth, /^http:\/\/lessonlatch-phase7-auth-[a-f0-9]+-api:9999$/);
assert.match(mail, /^http:\/\/lessonlatch-phase7-auth-[a-f0-9]+-mail:8025$/);
const email = "phase7-fixture@example.com";
const first = "Fixture-Password-2026";
const second = "Fixture-Changed-2026";

async function call(path, body, bearer, method = "POST") {
  const headers = { "Content-Type": "application/json" };
  if (bearer) headers.Authorization = "Bearer " + bearer;
  return fetch(auth + path, {
    method,
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
}

async function tokenFromMail(subject) {
  for (let attempt = 0; attempt < 24; attempt++) {
    const response = await fetch(mail + "/api/v1/messages", {
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 200);
    const summary = await response.json();
    const current = summary.messages.find((message) =>
      subject.test(message.Subject),
    );
    if (current) {
      const full = await fetch(mail + "/api/v1/message/" + current.ID);
      const html = (await full.json()).HTML;
      const [, token] = /[?&]token=([a-zA-Z0-9_-]{32,256})/.exec(html) ?? [];
      assert.ok(token, "mail contains a verification token");
      return token;
    }
    await sleep(250);
  }
  throw new Error("Expected fixture message was not delivered");
}

try {
  assert.equal((await call("/signup", { email, password: first })).status, 200);
  assert.equal(
    (await call("/token?grant_type=password", { email, password: first }))
      .status,
    400,
  );
  const confirm = await tokenFromMail(/confirm/i);
  const confirmed = await call("/verify", {
    token_hash: confirm,
    type: "email",
  });
  assert.equal(confirmed.status, 200);
  const confirmedUser = (await confirmed.json()).user;
  assert.ok(confirmedUser.email_confirmed_at);
  assert.equal(
    (await call("/verify", { token_hash: confirm, type: "email" })).status,
    403,
  );
  await sleep(1100);
  assert.equal((await call("/recover", { email })).status, 200);
  assert.equal((await call("/recover", { email })).status, 429);
  const recovery = await tokenFromMail(/reset/i);
  const verified = await call("/verify", {
    token_hash: recovery,
    type: "recovery",
  });
  assert.equal(verified.status, 200);
  assert.equal(
    (
      await call(
        "/user",
        { password: second },
        (await verified.json()).access_token,
        "PUT",
      )
    ).status,
    200,
  );
  assert.equal(
    (await call("/verify", { token_hash: recovery, type: "recovery" })).status,
    403,
  );
  assert.equal(
    (await call("/token?grant_type=password", { email, password: first }))
      .status,
    400,
  );
  const signedIn = await call("/token?grant_type=password", {
    email,
    password: second,
  });
  assert.equal(signedIn.status, 200);
  assert.equal((await signedIn.json()).user.id, confirmedUser.id);
  console.log(
    "Disposable email signup, single-use confirmation and password recovery passed.",
  );
} catch (error) {
  console.error("Disposable Auth workflow failed:", error?.message);
  process.exitCode = 1;
}
