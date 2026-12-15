import assert from "node:assert/strict";
import test from "node:test";
import { validateMarketUpload } from "../apps/web/lib/marketplace-file-input";
import {
  authEmailWorkflows,
  marketplaceEnabled,
} from "../apps/web/lib/public-auth";

test("marketplace opt-in remains separate from deferred email workflows and old projects", () => {
  const env = {
    LESSONLATCH_PUBLIC_AUTH: "1",
    LESSONLATCH_PUBLIC_AUTH_PROJECT: "local",
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    LESSONLATCH_MARKETPLACE: "1",
  };
  assert.equal(marketplaceEnabled(env), true);
  assert.equal(authEmailWorkflows(env), false);
  assert.equal(
    authEmailWorkflows({ ...env, LESSONLATCH_AUTH_EMAIL_WORKFLOWS: "1" }),
    true,
  );
  assert.equal(
    marketplaceEnabled({
      ...env,
      LESSONLATCH_SANDBOX_PROJECT_REF: "ngkowcpbshepxeyvoajs",
    }),
    false,
  );
});

test("private resource intake accepts bounded plain UTF-8 or PNG and rejects active formats", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/YioAAAAASUVORK5CYII=",
    "base64",
  );
  assert.equal(
    validateMarketUpload("cover.png", "image/png", png, true)?.extension,
    "png",
  );
  assert.equal(
    validateMarketUpload(
      "readme.txt",
      "text/plain",
      Buffer.from("A learner’s exercise"),
      false,
    )?.extension,
    "txt",
  );
  assert.equal(
    validateMarketUpload(
      "active.svg",
      "image/svg+xml",
      Buffer.from("<svg>"),
      true,
    ),
    null,
  );
  assert.equal(
    validateMarketUpload(
      "fake.png",
      "image/png",
      Buffer.from("Not a cover"),
      true,
    ),
    null,
  );
  assert.equal(
    validateMarketUpload(
      "binary.txt",
      "text/plain",
      Buffer.from([0, 0, 0]),
      false,
    ),
    null,
  );
  assert.equal(
    validateMarketUpload(
      "large.txt",
      "text/plain",
      Buffer.alloc(512001, 65),
      false,
    ),
    null,
  );
  assert.equal(
    validateMarketUpload(
      "../secret.txt",
      "text/plain",
      Buffer.from("secret"),
      false,
    ),
    null,
  );
});
