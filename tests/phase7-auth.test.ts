import assert from "node:assert/strict";
import test from "node:test";
import { publicAuthEnabled } from "../apps/web/lib/public-auth";
import { authToken } from "../apps/web/lib/email-token";

const project = "abcdefghijklmnopqrst";
const enabled = {
  LESSONLATCH_PUBLIC_AUTH: "1",
  LESSONLATCH_PUBLIC_AUTH_PROJECT: project,
  NEXT_PUBLIC_SUPABASE_URL: "https://" + project + ".supabase.co",
};

test("public authentication requires isolated project binding and explicit opt-in", () => {
  assert.equal(publicAuthEnabled(enabled), true);
  for (const override of [
    { LESSONLATCH_PUBLIC_AUTH: "0" },
    { LESSONLATCH_PUBLIC_AUTH_PROJECT: undefined },
    { LESSONLATCH_HOSTED_READ_ONLY: "1" },
    { LESSONLATCH_SANDBOX_PROJECT_REF: "" },
    { LESSONLATCH_DATABASE_URL: "postgresql://test.invalid" },
    {
      NEXT_PUBLIC_SUPABASE_URL:
        "https://" + project + ".supabase.co.evil.invalid",
    },
    {
      NEXT_PUBLIC_SUPABASE_URL: enabled.NEXT_PUBLIC_SUPABASE_URL + "/callback",
    },
  ])
    assert.equal(publicAuthEnabled({ ...enabled, ...override }), false);
  for (const accepted of ["jrnwogugiyeofmuzmwtx", "ngkowcpbshepxeyvoajs"])
    assert.equal(
      publicAuthEnabled({
        LESSONLATCH_PUBLIC_AUTH: "1",
        LESSONLATCH_PUBLIC_AUTH_PROJECT: accepted,
        NEXT_PUBLIC_SUPABASE_URL: "https://" + accepted + ".supabase.co",
      }),
      false,
    );
});

test("confirmation and recovery reject malformed or repeated token inputs", () => {
  assert.equal(authToken("a".repeat(64)), true);
  for (const value of [
    null,
    ["a".repeat(64)],
    "a".repeat(257),
    "<script>",
    "a".repeat(64) + "\n",
  ])
    assert.equal(authToken(value), false);
});
