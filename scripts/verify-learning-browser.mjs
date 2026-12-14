import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { createServerClient } from "@supabase/ssr";

export async function verifyLearningBrowser({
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
  const account = "/account";
  const prep = "/courses/customer-churn-analysis/learn/preparation";
  const analysis = "/courses/customer-churn-analysis/learn/analysis";
  const fixture = "http://127.0.0.1:3234/";
  const config = parseEnv(await readFile("apps/web/.env.local", "utf8"));
  const credentials = parseEnv(
    await readFile(".env.supabase-test.local", "utf8"),
  );
  const results = [];
  const evaluate = (fn, ...args) =>
    js("(" + fn + ")(..." + JSON.stringify(args) + ")");
  const visible = (selector) =>
    evaluate((value) => {
      const element = document.querySelector(value);
      return Boolean(element?.getClientRects().length);
    }, selector);
  const has = (text) =>
    evaluate(
      (value) => document.querySelector("main")?.innerText.includes(value),
      text,
    );
  let stage = "startup";

  async function localFixture(state, text) {
    await send("Page.navigate", { url: fixture + "?fixture=" + state });
    await until(() =>
      js("location.port === '3234' && document.readyState === 'complete'"),
    );
    await until(() => has(text));
  }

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
    assert.ok(email && password, "Fixture credential entries are available");
    const response = await client.auth.signInWithPassword({ email, password });
    assert.ok(
      response.data.user && !response.error,
      "Read-only fixture sign-in succeeds",
    );
    for (const [name, value] of cookies) {
      await send("Network.setCookie", {
        url: base,
        name,
        value,
        path: "/",
        sameSite: "Lax",
      });
    }
    return {
      email,
      header: [...cookies]
        .map(([key, value]) => key + "=" + encodeURIComponent(value))
        .join("; "),
    };
  }

  async function capture(name, { conceal = false, focus } = {}) {
    await evaluate(
      async (hideIdentity, selector) => {
        if (hideIdentity) {
          const style = document.createElement("style");
          style.id = "phase5c-screenshot-sanitizer";
          style.textContent =
            ".member-link span { display:none !important; } .learner-heading > p { font-size:0 !important; } .learner-heading > p::after { content:'Welcome back.'; font-size:1rem; }";
          document.head.append(style);
        }
        await document.fonts.ready;
        const target = selector && document.querySelector(selector);
        if (target) target.scrollIntoView({ block: "start" });
        else window.scrollTo(0, 0);
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
      },
      conceal,
      focus,
    );
    try {
      const screenshot = await send("Page.captureScreenshot", {
        format: "jpeg",
        quality: 89,
        captureBeyondViewport: false,
      });
      await writeFile(
        join(output, name + ".jpg"),
        Buffer.from(screenshot.data, "base64"),
      );
    } finally {
      await js(
        "document.getElementById('phase5c-screenshot-sanitizer')?.remove(); true",
      );
    }
  }

  async function fits() {
    assert.ok(
      await js("document.documentElement.scrollWidth <= innerWidth + 1"),
      "No page-level horizontal overflow",
    );
  }

  try {
    stage = "public preview and anonymous denial";
    await width(1440);
    await navigate("/preview", "The April retention decision");
    await until(() =>
      js("document.querySelector('.workspace-curriculum').open"),
    );
    assert.ok(await visible('a[href="/api/v1/course-resources/preview-data"]'));
    assert.equal(
      (await fetch(base + "/api/v1/course-resources/preview-data")).status,
      200,
    );
    await capture("public-free-preview");
    await navigate(prep, "Sign in to read this checkpoint");
    assert.ok(!(await has("Identify the grain")));
    assert.equal(
      (await fetch(base + "/api/v1/course-resources/raw")).status,
      401,
    );
    results.push(
      "Anonymous access to genuine preview and public CSV, paid lesson and protected download denied.",
    );

    stage = "hosted new learner and locked checkpoint";
    const zero = await authenticate("PUDGE_B");
    await navigate(account, "Find something you’d like to learn");
    assert.ok(await has(zero.email));
    assert.ok(await has("No purchases in this environment yet."));
    await capture("dashboard-new", { conceal: true });
    await navigate(prep, "This checkpoint is locked");
    assert.ok(await has("$3.00 reference price"));
    assert.ok(await has("Import and profile the export"));
    assert.ok(!(await has("Identify the grain")));
    assert.equal(
      (
        await fetch(base + "/api/v1/course-resources/raw", {
          headers: { cookie: zero.header },
        })
      ).status,
      404,
    );
    await capture("locked-checkpoint", { conceal: true });
    results.push(
      "Hosted new learner identity, empty course library, locked lesson coverage and price, and signed-in protected download denied.",
    );

    stage = "hosted full owner and responsive layouts";
    const full = await authenticate("PUDGE_FULL_COURSE");
    for (const value of [320, 390, 640, 768, 1024, 1280, 1440]) {
      await width(value);
      await navigate(account, "Full ownership");
      await fits();
      if (value === 390) await capture("dashboard-mobile", { conceal: true });
      if (value === 1440) await capture("dashboard-full", { conceal: true });
      await navigate(analysis, "Learning objectives");
      await fits();
      assert.ok(await visible(".lesson-table"));
      assert.ok(await visible(".lesson-code"));
      results.push(
        value +
          " CSS px. Hosted dashboard and owned workspace fit without page-level overflow.",
      );
    }
    await navigate(account, "Full ownership");
    assert.ok(await has(full.email));
    assert.ok(await has("$12.00 ownership credit"));
    assert.ok(await visible('.learner-feature a[href*="/learn/"]'));
    const continuation = await js(
      "document.querySelector('.learner-feature a').getAttribute('href')",
    );
    await click("", " .learner-feature a");
    await until(() =>
      evaluate((target) => location.pathname === target, continuation),
    );
    await until(() => has("Learning objectives"));
    assert.ok(
      (await has("owned checkpoints completed")) ||
        (await has("Full ownership")),
    );
    await navigate(prep, "Import and profile the export");
    await until(() =>
      js("document.querySelector('.workspace-curriculum').open"),
    );
    assert.equal(
      await js(
        "document.querySelector('[aria-current=location]').getAttribute('href')",
      ),
      "#profile",
    );
    await capture("desktop-learning-workspace", { conceal: true });
    await click("Next lesson", "#profile a");
    await until(() =>
      js(
        "location.hash === '#clean' && document.querySelector('[aria-current=location]')?.hash === '#clean'",
      ),
    );
    await click("Previous lesson", "#clean a");
    await until(() => js("location.hash === '#profile'"));
    await capture("owned-lesson-resources", {
      conceal: true,
      focus: "#resources",
    });
    const resource = await fetch(base + "/api/v1/course-resources/raw", {
      headers: { cookie: full.header },
      redirect: "manual",
    });
    assert.equal(resource.status, 307);
    const location = new URL(resource.headers.get("location"));
    assert.equal(location.origin, config.NEXT_PUBLIC_SUPABASE_URL);
    assert.ok(location.searchParams.has("token"));
    const download = await fetch(location);
    assert.equal(download.status, 200);
    const integrity = JSON.parse(
      await readFile("content/customer-churn/v1.0.0/integrity.json", "utf8"),
    );
    const actualHash = createHash("sha256")
      .update(Buffer.from(await download.arrayBuffer()))
      .digest("hex");
    assert.equal(actualHash, integrity.sha256["data/raw.csv"]);
    results.push(
      "Hosted full ownership and genuine checkpoint progress, continuation, previous/next and current-lesson links, and authorized signed download matching release SHA-256.",
    );

    stage = "mobile curriculum and accessibility";
    await width(390);
    await navigate(prep, "Import and profile the export");
    await until(() =>
      js("!document.querySelector('.workspace-curriculum').open"),
    );
    assert.ok(
      await js("matchMedia('(prefers-reduced-motion: reduce)').matches"),
    );
    await capture("mobile-learning-workspace", { conceal: true });
    await key("Tab", "Tab");
    assert.equal(
      await js("document.activeElement.textContent.trim()"),
      "Skip to content",
    );
    assert.notEqual(
      await js("getComputedStyle(document.activeElement).outlineStyle"),
      "none",
    );
    await click("Course curriculum", "summary");
    await until(() =>
      js("document.querySelector('.workspace-curriculum').open"),
    );
    await js("document.activeElement?.blur(); true");
    await capture("mobile-curriculum", {
      conceal: true,
      focus: ".workspace-curriculum",
    });
    await click(
      "Resolve records and standardize fields",
      ".workspace-lessons a",
    );
    await until(() =>
      js(
        "location.hash === '#clean' && !document.querySelector('.workspace-curriculum').open",
      ),
    );
    results.push(
      "Mobile curriculum opens, selects a lesson, closes and keeps the section anchor. Keyboard entry, visible focus and reduced-motion media passed.",
    );

    stage = "hosted under review";
    await width(1440);
    await authenticate("PUDGE_A");
    await navigate(account, "Your course access is being verified");
    assert.ok(await visible('.learner-pending a[href^="/account/payments/"]'));
    await capture("dashboard-under-review", { conceal: true });
    await navigate(prep, "This checkpoint is locked");
    assert.ok(await has("Purchase under review"));
    assert.ok(!(await has("Identify the grain")));
    results.push(
      "Hosted legacy under-review purchase retains its status link and locked checkpoint.",
    );

    stage = "isolated ownership and completion fixture";
    await send("Network.clearBrowserCookies");
    await localFixture("partial", "$3.00 ownership credit");
    assert.ok(await has("$9.00 remaining reference price"));
    assert.ok(await has("Start learning"));
    await capture("dashboard-partial-fixture");
    await localFixture("pending", "Your course access is being verified");
    assert.ok(await visible('.learner-pending a[href^="/account/payments/"]'));
    await localFixture(
      "unavailable",
      "Your course library is temporarily unavailable.",
    );
    await localFixture("finished", "Learning complete");
    assert.ok(await has("3 of 3 owned checkpoints completed"));
    await localFixture("workspace", "Mark checkpoint complete");
    await click("Mark checkpoint complete", "#completion button");
    await until(() => has("Checkpoint progress saved."));
    await capture("completed-checkpoint-fixture", { focus: "#completion" });
    await click("Replay lessons", "#completion a");
    await until(() => js("location.hash === '#profile'"));
    await localFixture("partial", "1 of 1 owned checkpoints completed");
    assert.ok(await has("Replay lessons"));
    assert.ok(await has("$3.00 ownership credit"));
    results.push(
      "Isolated partial, completed, queued and unavailable presentations, plus checkpoint completion and replay with persisted fixture progress and unchanged fixture ownership.",
    );

    await writeFile(
      join(output, "browser-checks.json"),
      JSON.stringify(results, null, 2) + "\n",
    );
    console.log(
      "Phase 5C browser acceptance passed " + results.length + " groups.",
    );
  } catch (error) {
    throw new Error(stage + ": " + error.message);
  }
}
