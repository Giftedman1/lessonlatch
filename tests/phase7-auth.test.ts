import assert from "node:assert/strict";
import test from "node:test";
import {
  authEmailWorkflows,
  marketplaceEnabled,
  publicAuthEnabled,
  publicRegistrationEnabled,
} from "../apps/web/lib/public-auth";
import { authToken } from "../apps/web/lib/email-token";
import {
  authorizedSignInDestination,
  requestedSignInDestination,
} from "../apps/web/lib/sign-in-destination";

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

test("the production opt-in requires the approved project and excludes simulation", () => {
  const project = "ngkowcpbshepxeyvoajs";
  const production = {
    LESSONLATCH_MARKETPLACE_PRODUCTION: "1",
    LESSONLATCH_MARKETPLACE: "1",
    LESSONLATCH_PUBLIC_AUTH: "1",
    LESSONLATCH_PUBLIC_AUTH_PROJECT: project,
    NEXT_PUBLIC_SUPABASE_URL: "https://" + project + ".supabase.co",
    LESSONLATCH_SIMULATION_ENABLED: "0",
  };
  assert.equal(publicAuthEnabled(production), true);
  assert.equal(publicRegistrationEnabled(enabled), true);
  assert.equal(publicRegistrationEnabled(production), false);
  assert.equal(
    publicRegistrationEnabled({
      ...production,
      LESSONLATCH_PUBLIC_REGISTRATION: "1",
    }),
    true,
  );
  assert.equal(authEmailWorkflows(production), false);
  const emailPilot = { ...production, LESSONLATCH_AUTH_EMAIL_WORKFLOWS: "1" };
  assert.equal(authEmailWorkflows(emailPilot), true);
  assert.equal(marketplaceEnabled(emailPilot), true);
  for (const change of [
    { LESSONLATCH_MARKETPLACE_PRODUCTION: undefined },
    { LESSONLATCH_SIMULATION_ENABLED: "1" },
    { LESSONLATCH_SANDBOX_PROJECT_REF: project },
    { LESSONLATCH_MARKETPLACE: "0" },
    { LESSONLATCH_HOSTED_READ_ONLY: "1" },
    { LESSONLATCH_DATABASE_URL: "postgresql://test.invalid" },
    { LESSONLATCH_PUBLIC_AUTH_PROJECT: "jrnwogugiyeofmuzmwtx" },
    { NEXT_PUBLIC_SUPABASE_URL: "https://jrnwogugiyeofmuzmwtx.supabase.co" },
  ]) {
    assert.equal(publicAuthEnabled({ ...production, ...change }), false);
    assert.equal(authEmailWorkflows({ ...emailPilot, ...change }), false);
  }
});

test("post-sign-in destinations honor verified roles and safe course return paths", () => {
  const learner = { admin: false, educator: false };
  const educator = { admin: false, educator: true };
  const admin = { admin: true, educator: false };
  const lesson =
    "/courses/qa-course/learn/c465c477-956b-4417-a71d-8f6e53b376d8";
  assert.equal(
    authorizedSignInDestination(requestedSignInDestination("/admin"), learner),
    "/account",
  );
  assert.equal(
    authorizedSignInDestination(
      requestedSignInDestination("/educator"),
      learner,
    ),
    "/account",
  );
  assert.equal(
    authorizedSignInDestination(requestedSignInDestination("/admin"), educator),
    "/educator",
  );
  assert.equal(authorizedSignInDestination(undefined, educator), "/educator");
  assert.equal(authorizedSignInDestination(undefined, admin), "/admin");
  assert.equal(
    authorizedSignInDestination(requestedSignInDestination(lesson), learner),
    lesson,
  );
  for (const path of [
    "//outside.invalid",
    "https://outside.invalid",
    "/courses/../admin",
    "/courses/a?next=/admin",
    "/courses/%2f%2foutside.invalid",
    "/admin?next=//outside.invalid",
  ])
    assert.equal(requestedSignInDestination(path), undefined);
});
