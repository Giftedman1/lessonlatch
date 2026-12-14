import assert from "node:assert/strict";
import test from "node:test";
import { setTimeout } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";

const names = [
  "LL_STORAGE_TEST_URL",
  "LL_STORAGE_TEST_KEY",
  "LL_STORAGE_OWNER_EMAIL",
  "LL_STORAGE_OWNER_PASSWORD",
  "LL_STORAGE_OTHER_EMAIL",
  "LL_STORAGE_OTHER_PASSWORD",
  "LL_STORAGE_PAID_OBJECT",
];
const configured = names.every((name) => Boolean(process.env[name]));

test(
  "private Storage denies non-owner signing and expires a valid bearer URL",
  {
    skip: configured
      ? false
      : "requires an isolated Supabase Storage service and owner/non-owner test credentials",
  },
  async () => {
    async function account(role) {
      const client = createClient(
        process.env.LL_STORAGE_TEST_URL,
        process.env.LL_STORAGE_TEST_KEY,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false,
            detectSessionInUrl: false,
          },
        },
      );
      const result = await client.auth.signInWithPassword({
        email: process.env["LL_STORAGE_" + role + "_EMAIL"],
        password: process.env["LL_STORAGE_" + role + "_PASSWORD"],
      });
      assert.ok(
        result.data.user && !result.error,
        "fixture user sign-in failed",
      );
      return client.storage.from("lessonlatch-content");
    }

    const objectKey = process.env.LL_STORAGE_PAID_OBJECT;
    const [owner, other] = await Promise.all([
      account("OWNER"),
      account("OTHER"),
    ]);
    assert.ok(
      (await other.createSignedUrl(objectKey, 2)).error,
      "non-owner signing succeeded",
    );
    const issued = await owner.createSignedUrl(objectKey, 3);
    assert.ok(issued.data?.signedUrl && !issued.error, "owner signing failed");
    const url = issued.data.signedUrl;
    const authorizedBearer = await fetch(url, { cache: "no-store" });
    assert.ok(authorizedBearer.ok, "valid bearer URL unavailable");
    await authorizedBearer.body?.cancel();
    await setTimeout(4200);
    const expiredBearer = await fetch(url, { cache: "no-store" });
    assert.ok(
      [400, 401, 403].includes(expiredBearer.status),
      "expired bearer URL was not rejected",
    );
    await expiredBearer.body?.cancel();
  },
);
