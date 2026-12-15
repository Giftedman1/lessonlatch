import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { createServerClient } from "@supabase/ssr";

export async function verifyPurchaseBrowser({
  send,
  js,
  until,
  width,
  navigate,
  click,
  key,
  output,
  base,
}) {
  const fixture = "http://127.0.0.1:3236";
  const course = "/courses/customer-churn-analysis";
  const receiptId = "26b88811-9a42-435c-80be-09f6e1428aef";
  const config = parseEnv(await readFile("apps/web/.env.local", "utf8"));
  const credentials = parseEnv(
    await readFile(".env.supabase-test.local", "utf8"),
  );
  const results = [];
  const evaluate = (fn, ...args) =>
    js("(" + fn + ")(..." + JSON.stringify(args) + ")");
  const has = (text, selector = "body") =>
    evaluate(
      (value, scope) =>
        document.querySelector(scope)?.innerText.includes(value) ?? false,
      text,
      selector,
    );
  const waitFor = (text, selector) => until(() => has(text, selector));
  let stage = "test start";
  let run;
  await send("Network.enable");

  async function capture(name, { anchor, hideIdentity = false } = {}) {
    await evaluate(
      async (selector, hide) => {
        if (hide) {
          const style = document.createElement("style");
          style.id = "phase5d-mask";
          style.textContent =
            ".member-link span {display:none !important} .learner-heading > p strong,#settings > p strong {visibility:hidden !important}";
          document.head.append(style);
        }
        await document.fonts.ready;
        window.scrollTo(0, 0);
        const target = selector && document.querySelector(selector);
        if (target) target.scrollIntoView({ block: "start" });
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
      },
      anchor ?? null,
      hideIdentity,
    );
    const image = await send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 89,
      captureBeyondViewport: false,
    });
    await js("document.getElementById('phase5d-mask')?.remove(); true");
    await writeFile(
      join(output, name + ".jpg"),
      Buffer.from(image.data, "base64"),
    );
  }

  async function enter(scenario) {
    run = randomUUID();
    await send("Network.clearBrowserCookies");
    for (const [name, value] of [
      ["phase5d_test_run", run],
      ["phase5d_test_scenario", scenario],
    ])
      await send("Network.setCookie", {
        url: fixture,
        name,
        value,
        path: "/",
        sameSite: "Lax",
      });
    const location = fixture + "/?fixture=" + scenario;
    await send("Page.navigate", { url: location });
    await until(() =>
      js(
        "location.href===" +
          JSON.stringify(location) +
          " && document.readyState==='complete'",
      ),
    );
    await waitFor("Customer Churn Analysis");
  }
  async function stats() {
    const response = await fetch(fixture + "/api/v1/purchases", {
      headers: { cookie: "phase5d_test_run=" + run },
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  function dialog(button) {
    return click(button).then(() =>
      waitFor("Review your purchase", "dialog[open]"),
    );
  }
  const labels = () =>
    evaluate(() =>
      Array.from(
        document.querySelectorAll("dialog .checkout-coverage > ul > li"),
      ).map((item) => ({
        title: item.querySelector("strong").textContent,
        state: item.querySelector(".tag").textContent,
        lessons: item.querySelectorAll(".checkout-lessons li").length,
      })),
    );
  const confirmDisabled = () =>
    js(
      "[...document.querySelectorAll('dialog[open] button')].some(x=>x.textContent.startsWith('Confirm')&&x.disabled)",
    );

  async function authenticate(slot) {
    await send("Network.clearBrowserCookies");
    const cookies = new Map();
    const client = createServerClient(
      config.NEXT_PUBLIC_SUPABASE_URL,
      config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        cookies: {
          getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
          setAll: (entries) =>
            entries.forEach(({ name, value }) => cookies.set(name, value)),
        },
      },
    );
    const email = credentials["LESSONLATCH_TEST_" + slot + "_EMAIL"];
    const password = credentials["LESSONLATCH_TEST_" + slot + "_PASSWORD"];
    assert.ok(email && password, "Test-account credentials are configured");
    const auth = await client.auth.signInWithPassword({ email, password });
    assert.ok(!auth.error && auth.data.user, "Isolated test sign-in succeeded");
    for (const [name, value] of cookies)
      await send("Network.setCookie", {
        url: base,
        name,
        value,
        path: "/",
        sameSite: "Lax",
      });
    return {
      email,
      client,
      cookie: [...cookies]
        .map(([name, value]) => name + "=" + encodeURIComponent(value))
        .join("; "),
    };
  }

  try {
    stage = "public course checkout entry";
    await width(1440);
    await navigate(course, "Sign in to check eligibility");
    await click("Sign in to check eligibility");
    await until(() => js("location.pathname==='/sign-in'"));
    await waitFor("Welcome back");
    assert.ok(
      await js(
        "document.querySelector('#password').type==='password' && document.querySelector('#password').autocomplete==='current-password'",
      ),
    );
    assert.ok(
      await js("matchMedia('(prefers-reduced-motion: reduce)').matches"),
    );
    await key("Tab", "Tab");
    assert.notEqual(
      await js("getComputedStyle(document.activeElement).outlineStyle"),
      "none",
    );
    await js("document.activeElement?.blur(); true");
    await capture("authentication");
    results.push(
      "Anonymous checkout routes to the existing sign-in screen with keyboard focus, password semantics and reduced motion.",
    );

    stage = "responsive checkpoint quotes";
    for (const value of [320, 390, 640, 768, 1024, 1280, 1440]) {
      await width(value);
      await enter("checkpoint");
      await dialog("Buy checkpoint");
      assert.ok(
        await js(
          "innerWidth+1>=document.documentElement.scrollWidth && document.querySelector('dialog').clientWidth+1>=document.querySelector('dialog').scrollWidth",
        ),
      );
      assert.ok(await has("review-learner@example.invalid", "dialog"));
      assert.ok(await has("Sign out to switch accounts", "dialog"));
      assert.ok(await has("Quote expires", "dialog"));
      assert.ok(await has("0.03001 CKB", "dialog"));
      assert.deepEqual(
        (await labels()).map((x) => x.state),
        ["Included in this purchase", "Remains locked", "Remains locked"],
      );
      assert.equal((await labels())[0].lessons, 3);
      assert.equal((await stats()).confirmations, 0);
      if (value === 390) await capture("mobile-checkout");
      if (value === 1440) await capture("desktop-checkpoint-checkout");
      await click("Cancel", "dialog button");
      await until(() =>
        js(
          "!document.querySelector('dialog').open && document.activeElement.textContent.includes('Buy checkpoint')",
        ),
      );
      results.push(
        value +
          " CSS px. Isolated checkpoint quote, keyboard focus return and no page or dialog horizontal overflow.",
      );
    }

    stage = "upgrade and full-course quotes";
    await enter("upgrade");
    await dialog("Review course upgrade");
    const upgrade = await labels();
    assert.deepEqual(
      upgrade.map((x) => x.state),
      [
        "Already owned",
        "Included in this purchase",
        "Included in this purchase",
      ],
    );
    assert.deepEqual(
      upgrade.map((x) => x.lessons),
      [0, 3, 3],
    );
    for (const expected of [
      "$3.00",
      "$9.00 USD",
      "0.09 CKB",
      "0.09001 CKB",
      "$0.00",
    ])
      assert.ok(await has(expected, "dialog"));
    await capture("learn-to-own-upgrade");
    await enter("full");
    await dialog("Buy full course");
    assert.deepEqual(
      (await labels()).map((x) => x.lessons),
      [3, 3, 3],
    );
    assert.ok(
      (await labels()).every((x) => x.state === "Included in this purchase"),
    );
    for (const expected of ["$12.00 USD", "0.12 CKB", "0.12001 CKB", "$0.00"])
      assert.ok(await has(expected, "dialog"));
    await capture("direct-full-course");
    results.push(
      "Isolated upgrade and full-course quotes. Exact covered checkpoints, nine-lesson full coverage, owned exclusion, credit and remaining prices.",
    );

    stage = "spending consent and insufficient budget";
    await enter("consent");
    assert.ok(
      await js("!document.querySelector('input[name=authorized]').checked"),
    );
    await dialog("Buy full course");
    assert.ok(
      await has("Authorize a learning budget before confirming", "dialog"),
    );
    assert.ok(await confirmDisabled());
    await click("Cancel", "dialog button");
    await capture("spending-consent", { anchor: "#budget" });
    await js("document.querySelector('input[name=authorized]').click(); true");
    await click("Save budget", "#budget button");
    await waitFor("Budget saved.");
    assert.equal((await stats()).confirmations, 0);
    assert.equal((await stats()).quotes, 1);
    await dialog("Buy full course");
    assert.ok(!(await confirmDisabled()));
    assert.equal((await stats()).confirmations, 0);
    await enter("insufficient");
    await dialog("Buy full course");
    assert.ok(await has("below the maximum total charge", "dialog"));
    assert.ok(await confirmDisabled());
    await capture("insufficient-budget");
    results.push(
      "Isolated spending consent stays separate from confirmation. Consent missing and insufficient capacity prevent confirmation. Saving the budget creates no quote or purchase.",
    );

    stage = "expired quote and duplicate confirmation";
    await enter("expired");
    await dialog("Buy checkpoint");
    await waitFor("This quote expired.", "dialog");
    assert.ok(
      await js(
        "![...document.querySelectorAll('dialog[open] button')].some(x=>x.textContent.startsWith('Confirm'))",
      ),
    );
    await capture("expired-quote");
    await click("Get fresh quote", "dialog button");
    await until(() =>
      js(
        "[...document.querySelectorAll('dialog[open] button')].some(x=>x.textContent.startsWith('Confirm')&&!x.disabled)",
      ),
    );
    assert.equal((await stats()).confirmations, 0);
    await js(
      "(()=>{const button=[...document.querySelectorAll('dialog[open] button')].find(x=>x.textContent.startsWith('Confirm'));button.click();button.click();return true;})()",
    );
    await until(() => js("location.pathname.startsWith('/account/payments/')"));
    await waitFor("Purchase submitted.");
    assert.deepEqual(await stats(), {
      quotes: 2,
      confirmations: 1,
      distinctKeys: 1,
    });
    assert.ok(await has("Access locked", "main"));
    await capture("pending-purchase");
    await enter("unavailable");
    await click("Buy checkpoint");
    await waitFor("Checkout is paused.");
    assert.equal((await stats()).confirmations, 0);
    results.push(
      "Isolated expired quote loses its confirmation action. Refresh requires a separate confirmation. Rapid double activation sends one request with one idempotency key. Pending access stays locked.",
    );

    stage = "hosted actual receipt and verified settlement";
    const owner = await authenticate("PUDGE_FULL_COURSE");
    await navigate("/account", "Full ownership");
    assert.ok(await has(owner.email, ".learner-heading"));
    assert.ok(await has("Full course purchase", "#history"));
    assert.ok(await has("0.03 CKB", "#budget"));
    await capture("purchase-history", {
      anchor: "#history",
      hideIdentity: true,
    });
    await capture("spending-budget", { anchor: "#budget", hideIdentity: true });
    await capture("account-settings", {
      anchor: "#settings",
      hideIdentity: true,
    });
    await navigate(
      "/account/payments/" + receiptId,
      "Merchant settlement verified. Your access is ready.",
    );
    assert.ok(await has("Access unlocked", "main"));
    await capture("verified-settlement", { hideIdentity: true });
    await navigate("/account/receipts/" + receiptId, "Purchase receipt");
    assert.ok(await has("ACTUAL FIBER TESTNET RECEIPT", "main"));
    assert.ok(await has("Total settled", "main"));
    assert.ok(await has("Dashboard and recommendations", "main"));
    assert.ok(await has("Copy payment hash", "main"));
    await capture("testnet-receipt", { hideIdentity: true });
    assert.equal(
      (
        await fetch(base + "/api/v1/receipts/" + receiptId, {
          headers: { cookie: owner.cookie },
        })
      ).status,
      200,
    );
    results.push(
      "Hosted actual settlement and receipt show verified access, receipt coverage and amount. History, available budget and account identity match the full-course learner.",
    );

    for (const widthTarget of [
      { path: "/account#budget", text: "Learning budget" },
      { path: "/account/payments/" + receiptId, text: "Payment status" },
      { path: "/account/receipts/" + receiptId, text: "Purchase receipt" },
    ]) {
      await navigate(widthTarget.path, widthTarget.text);
      for (const pixels of [320, 390, 640, 768, 1024, 1280, 1440]) {
        await width(pixels);
        assert.ok(
          await js("document.documentElement.scrollWidth <= innerWidth + 1"),
          "Hosted account, status or receipt overflow",
        );
      }
    }
    results.push(
      "Hosted account, settlement status and receipt checked at all seven widths without page-level overflow.",
    );
    stage = "hosted receipt isolation and legacy under review";
    await navigate("/account", "Full ownership");
    await click("Sign out", "#settings button");
    await until(() => js("location.pathname==='/sign-in'"));
    assert.equal(
      (await fetch(base + "/api/v1/receipts/" + receiptId)).status,
      401,
    );
    const other = await authenticate("PUDGE_A");
    const denied = await fetch(base + "/api/v1/receipts/" + receiptId, {
      headers: { cookie: other.cookie },
    });
    assert.equal(denied.status, 404);
    await navigate(
      "/account/receipts/" + receiptId,
      "This page could not be found",
    );
    const activity = await other.client.rpc("my_purchase_activity");
    const legacy = activity.data?.find(
      (order) => order.pendingReason === "under_review",
    );
    assert.ok(legacy, "Hosted legacy purchase is still under review");
    await navigate(
      "/account/payments/" + legacy.purchaseId,
      "Under review. Keep this page",
    );
    assert.ok(await has("Access locked", "main"));
    assert.ok(!(await has("View receipt", "main")));
    await capture("under-review-purchase", { hideIdentity: true });
    results.push(
      "Hosted sign-out; anonymous receipt API denial 401 and cross-account receipt page/API denial 404; legacy under review with no unlocked access or receipt.",
    );

    stage = "hosted simulated receipt";
    let simulated;
    for (const slot of ["BROWSER", "OWNER", "OTHER"]) {
      const reader = await authenticate(slot);
      const activity = await reader.client.rpc("my_purchase_activity");
      simulated = activity.data?.find(
        (order) => order.mode === "simulation" && order.receiptId,
      );
      if (simulated) break;
    }
    assert.ok(
      simulated,
      "An existing simulated receipt is available to its owner",
    );
    await navigate(
      "/account/receipts/" + simulated.receiptId,
      "Purchase receipt",
    );
    assert.ok(await has("Simulated settlement verified.", "main"));
    assert.ok(await has("Simulation payment reference", "main"));
    assert.ok(!(await has("ACTUAL FIBER TESTNET RECEIPT", "main")));
    await capture("simulated-receipt", { hideIdentity: true });
    results.push(
      "Hosted historical simulated receipt is explicitly labelled simulated.",
    );
    await writeFile(
      join(output, "browser-checks.json"),
      JSON.stringify(results, null, 2) + "\n",
    );
    console.log(
      "Phase 5D browser acceptance passed " + results.length + " groups.",
    );
  } catch (error) {
    throw new Error(stage + ": " + error.message);
  }
}
