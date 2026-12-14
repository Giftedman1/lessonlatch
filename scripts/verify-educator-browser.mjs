import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";

export async function verifyEducatorBrowser({
  send,
  js,
  until,
  width,
  navigate,
  key,
  click,
  output,
  base,
}) {
  const credentials = parseEnv(
    await readFile(".env.supabase-test.local", "utf8"),
  );
  const checks = [];
  let stage = "public educator entry";
  const evaluate = (fn, ...args) =>
    js("(" + fn + ")(..." + JSON.stringify(args) + ")");
  const has = (text, selector = "main") =>
    evaluate(
      (value, scope) =>
        document.querySelector(scope)?.innerText.includes(value) ?? false,
      text,
      selector,
    );
  const waitFor = (text, selector) => until(() => has(text, selector));

  async function capture(name, selector) {
    await evaluate(async (focus) => {
      const style = document.createElement("style");
      style.id = "phase5e-mask";
      style.textContent =
        ".member-link span{display:none!important}.educator-identity{font-size:0!important}.educator-identity::after{content:'Signed in as educator';font-size:1rem}";
      document.head.append(style);
      await document.fonts.ready;
      if (focus)
        document.querySelector(focus)?.scrollIntoView({ block: "start" });
      else window.scrollTo(0, 0);
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    }, selector ?? null);
    try {
      const result = await send("Page.captureScreenshot", {
        format: "jpeg",
        quality: 89,
        captureBeyondViewport: false,
      });
      await writeFile(
        join(output, name + ".jpg"),
        Buffer.from(result.data, "base64"),
      );
    } finally {
      await js("document.getElementById('phase5e-mask')?.remove(); true");
    }
  }

  async function signIn(slot) {
    const email = credentials["LESSONLATCH_TEST_" + slot + "_EMAIL"];
    const password = credentials["LESSONLATCH_TEST_" + slot + "_PASSWORD"];
    assert.ok(
      email && password,
      "Existing isolated test account is configured",
    );
    await until(() =>
      js("location.pathname==='/sign-in' && document.readyState==='complete'"),
    );
    await waitFor("Use the account linked to your existing educator profile.");
    await evaluate(
      (login, secret) => {
        const emailField = document.querySelector("#email");
        emailField.value = login;
        document.querySelector("#password").value = secret;
        emailField.form.requestSubmit();
        return true;
      },
      email,
      password,
    );
    await until(() => js("location.pathname==='/educator'"));
    return email;
  }

  async function fixture(state, text) {
    const url = "http://127.0.0.1:3238/?fixture=" + state;
    await send("Page.navigate", { url });
    await until(() =>
      evaluate(
        (locationHref) =>
          location.href === locationHref && document.readyState === "complete",
        url,
      ),
    );
    await waitFor(text);
  }

  const rows = (selector) =>
    evaluate(
      (value) =>
        [...document.querySelectorAll(value + " tbody tr")].map((row) =>
          [...row.cells].slice(1).map((item) => item.textContent.trim()),
        ),
      selector,
    );
  const fits = () =>
    js(
      "document.documentElement.scrollWidth<=innerWidth+1 && [...document.querySelectorAll('main table')].every(table=>table.scrollWidth<=table.clientWidth+1)",
    );

  try {
    await width(1440);
    await navigate("/#educators", "Open educator workspace");
    assert.ok(
      await has(
        "Public educator registration and course publishing are unavailable.",
        "#educators",
      ),
    );
    await click("Open educator workspace", "#educators a");
    await until(() =>
      js(
        "location.pathname==='/sign-in' && new URLSearchParams(location.search).get('next')==='/educator'",
      ),
    );
    await waitFor("Use the account linked to your existing educator profile.");
    checks.push(
      "Public educator proposition links to the protected workspace and anonymous access redirects to educator sign-in.",
    );

    stage = "hosted unauthorized learner";
    await signIn("PUDGE_A");
    await waitFor("Educator access required");
    assert.ok(!(await has("$24.00")));
    assert.equal(await js("document.querySelectorAll('main table').length"), 0);
    await capture("unauthorized-access");
    checks.push(
      "Hosted learner sign-in succeeds but the educator workspace denies access and renders no reporting data.",
    );

    stage = "hosted educator sign-in and financial verification";
    await send("Network.clearBrowserCookies");
    await send("Page.navigate", { url: base + "/educator" });
    const educator = await signIn("EDUCATOR");
    await waitFor("Revenue attribution");
    assert.ok(await has(educator, ".educator-identity"));
    assert.ok(await has("Verified purchases", "#testnet"));
    assert.deepEqual(await rows("#testnet"), [
      ["$24.00", "0.24 CKB"],
      ["$2.88", "0.0288 CKB"],
      ["$21.12", "0.2112 CKB"],
    ]);
    assert.deepEqual(await rows("#simulated"), [
      ["$36.00", "0.36 CKB"],
      ["$4.32", "0.0432 CKB"],
      ["$31.68", "0.3168 CKB"],
    ]);
    assert.deepEqual(await rows("#sales"), [
      ["1", "2"],
      ["1", "2"],
      ["1", "1"],
    ]);
    assert.deepEqual(
      await js(
        "[...document.querySelectorAll('#testnet dd,#simulated dd')].map(x=>x.textContent)",
      ),
      ["2", "3", "3", "5"],
    );
    assert.equal(
      await js("document.querySelectorAll('.educator-course').length"),
      1,
    );
    for (const fact of [
      "From Raw Data to Business Decisions",
      "5 hours",
      "10 lessons",
      "3 paid checkpoints",
      "Free preview available",
      "$3.00",
      "$4.00",
      "$5.00",
      "$12.00",
    ]) {
      assert.ok(
        await has(fact, "#courses"),
        "Published course missing: " + fact,
      );
    }
    assert.ok(
      await has(
        "Individual sale dates and checkpoint attribution are unavailable",
        "#sales",
      ),
    );
    assert.ok(
      await evaluate((ownIdentity) => {
        const exposed =
          document
            .querySelector("main")
            .innerText.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) ?? [];
        return exposed.length === 1 && exposed[0] === ownIdentity;
      }, educator),
    );
    assert.ok(
      await js(
        "!/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}|0x[a-f0-9]{64}/i.test(document.querySelector('main').innerText)",
      ),
    );
    checks.push(
      "Hosted educator identity, owner-scoped published course, course structure and authoritative Testnet and simulated totals match, with no learner email, ID or payment hash in the workspace.",
    );
    checks.push(
      "Hosted sales history separates verified checkpoint, upgrade and direct full-course counts by mode. The legacy purchase under review contributes no revenue.",
    );

    stage = "responsive educator tables and keyboard navigation";
    for (const value of [320, 390, 640, 768, 1024, 1280, 1440]) {
      await width(value);
      assert.ok(await fits(), value + " CSS px reporting tables overflow");
      if (value === 390) await capture("mobile-educator-dashboard");
      checks.push(
        value +
          " CSS px. Hosted educator dashboard and financial tables fit without horizontal overflow.",
      );
    }
    await navigate("/educator", "Revenue attribution");
    await key("Tab", "Tab");
    assert.equal(
      await js("document.activeElement.textContent.trim()"),
      "Skip to content",
    );
    assert.notEqual(
      await js("getComputedStyle(document.activeElement).outlineStyle"),
      "none",
    );
    assert.ok(
      await js("matchMedia('(prefers-reduced-motion: reduce)').matches"),
    );
    await js("document.activeElement?.blur(); true");
    await click("Published courses", ".educator-nav a");
    await until(() => js("location.hash==='#courses'"));
    await capture("desktop-educator-dashboard");
    await capture("published-course-overview", "#courses");
    await capture("checkpoint-structure", ".educator-course table");
    await capture("actual-testnet-revenue", "#testnet");
    await capture("simulated-revenue", "#simulated");
    await capture("purchase-type-breakdown", "#sales table");
    await capture("sales-history", "#sales");
    checks.push(
      "Keyboard focus, visible focus indicator, anchor navigation and reduced-motion media passed.",
    );

    stage = "educator link in learner account";
    await navigate("/account", "My learning library");
    await click("Educator workspace", ".learner-links a");
    await until(() => js("location.pathname==='/educator'"));
    await waitFor("Revenue attribution");
    checks.push(
      "Existing authenticated account links to the new educator workspace.",
    );

    stage = "isolated reporting empty and unavailable";
    await send("Network.clearBrowserCookies");
    await fixture("empty", "No published courses yet.");
    assert.ok(await has("No verified sales yet."));
    await capture("empty-educator-fixture");
    await fixture("unavailable", "Sales history is temporarily unavailable.");
    assert.equal(await js("document.querySelectorAll('main table').length"), 0);
    await fixture("partial", "This sales report is temporarily unavailable.");
    assert.ok(
      await has("No verified purchases in this mode yet.", "#simulated"),
    );
    checks.push(
      "Isolated fixtures distinguish zero verified records, unavailable reports and one mode temporarily unavailable.",
    );
    await writeFile(
      join(output, "browser-checks.json"),
      JSON.stringify(checks, null, 2) + "\n",
    );
    console.log(
      "Phase 5E browser acceptance passed " + checks.length + " groups.",
    );
  } catch (error) {
    throw new Error(stage + ": " + error.message);
  }
}
