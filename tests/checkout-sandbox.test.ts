import assert from "node:assert/strict";
import { test } from "node:test";
import { checkoutSandbox } from "../packages/database/src/checkout-sandbox";

const ref = "abcdefghijklmnopqrst";
const bindings = {
  LESSONLATCH_SANDBOX_PROJECT_REF: ref,
  NEXT_PUBLIC_SUPABASE_URL: `https://${ref}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
  LESSONLATCH_HOSTED_READ_ONLY: "1",
  LESSONLATCH_DATABASE_URL: `postgres://lessonlatch_demo.${ref}:fixture@aws-0-eu-central-1.pooler.supabase.com:6543/postgres`,
};

test("sandbox uses a dedicated role and aligns database and Auth projects", () => {
  assert.equal(checkoutSandbox({}).mode, "standard");
  assert.equal(checkoutSandbox(bindings).mode, "sandbox");
  assert.equal(
    checkoutSandbox({
      ...bindings,
      LESSONLATCH_DATABASE_URL: `postgres://lessonlatch_demo:fixture@db.${ref}.supabase.co/postgres`,
    }).mode,
    "sandbox",
  );
});

test("sandbox fails closed for missing, crossed or actual payment bindings", () => {
  for (const invalid of [
    { LESSONLATCH_SANDBOX_PROJECT_REF: "" },
    { LESSONLATCH_SANDBOX_PROJECT_REF: "jrnwogugiyeofmuzmwtx" },
    { NEXT_PUBLIC_SUPABASE_URL: "https://jrnwogugiyeofmuzmwtx.supabase.co" },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_invalid" },
    { LESSONLATCH_DATABASE_URL: undefined },
    {
      LESSONLATCH_DATABASE_URL: bindings.LESSONLATCH_DATABASE_URL.replace(
        ref,
        "jrnwogugiyeofmuzmwtx",
      ),
    },
    {
      LESSONLATCH_DATABASE_URL: bindings.LESSONLATCH_DATABASE_URL.replace(
        "lessonlatch_demo",
        "lessonlatch_app",
      ),
    },
    {
      LESSONLATCH_DATABASE_URL:
        bindings.LESSONLATCH_DATABASE_URL + "?sslmode=disable",
    },
    { LESSONLATCH_HOSTED_READ_ONLY: "0" },
    { LESSONLATCH_PUDGE_ADMISSION: "1" },
    { LESSONLATCH_PUDGE_EXECUTE: "1" },
    { LESSONLATCH_LOCAL_DB_TEST: "1" },
    { LESSONLATCH_PUDGE_WORKER_TOKEN: "fixture" },
    { LESSONLATCH_INDEPENDENT_PUDGE_WORKER_TOKEN: "fixture" },
  ])
    assert.equal(checkoutSandbox({ ...bindings, ...invalid }).mode, "invalid");
});
