import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { createServerClient } from "@supabase/ssr";

export async function verifyCourseDiscovery({
  send,
  js,
  until,
  width,
  navigate,
  output,
  base,
}) {
  const course = "/courses/customer-churn-analysis";
  const fixtureOrigin = "http://127.0.0.1:3232";
  const checks = [];
  const env = parseEnv(await readFile("apps/web/.env.local", "utf8"));
  const accounts = parseEnv(await readFile(".env.supabase-test.local", "utf8"));
  const evaluate = (fn, ...args) =>
    js("(" + fn + ")(..." + JSON.stringify(args) + ")");
  const visible = (selector) =>
    evaluate(
      (s) =>
        [...document.querySelectorAll(s)].some(
          (e) => e.getClientRects().length,
        ),
      selector,
    );
  const has = (selector, label) =>
    evaluate(
      (s, t) => document.querySelector(s)?.textContent.includes(t) ?? false,
      selector,
      label,
    );
  const key = async (value, code, number) => {
    for (const type of ["keyDown", "keyUp"])
      await send("Input.dispatchKeyEvent", {
        type,
        key: value,
        code,
        windowsVirtualKeyCode: number,
        ...(type === "keyDown" && value === "Enter"
          ? { text: "\r", unmodifiedText: "\r" }
          : {}),
      });
  };
  async function screenshot(name, { crop = false, full = false } = {}) {
    await js(
      "scrollTo(0,0);document.fonts.ready.then(()=>Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode().catch(()=>{});}))).then(()=>true)",
    );
    const metrics = (await send("Page.getLayoutMetrics")).cssContentSize;
    const start = crop
      ? await js(
          "Math.floor(document.querySelector('main').getBoundingClientRect().top)",
        )
      : 0;
    const height = full ? metrics.height : await js("innerHeight");
    const snap = await send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 87,
      captureBeyondViewport: full || crop,
      ...(full || crop
        ? {
            clip: {
              x: 0,
              y: start,
              width: metrics.width,
              height: Math.max(1, height - start),
              scale: 1,
            },
          }
        : {}),
    });
    await writeFile(
      join(output, name + ".jpg"),
      Buffer.from(snap.data, "base64"),
    );
  }
  async function authenticate(slot) {
    const jar = new Map();
    const client = createServerClient(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      {
        cookies: {
          getAll: () => [...jar].map(([name, value]) => ({ name, value })),
          setAll: (values) =>
            values.forEach(({ name, value }) => jar.set(name, value)),
        },
      },
    );
    const login = await client.auth.signInWithPassword({
      email: accounts["LESSONLATCH_TEST_" + slot + "_EMAIL"],
      password: accounts["LESSONLATCH_TEST_" + slot + "_PASSWORD"],
    });
    assert.ok(
      login.data.user && !login.error,
      "Read-only fixture sign-in failed",
    );
    await send("Network.clearBrowserCookies");
    await send("Network.setCookies", {
      cookies: [...jar].map(([name, value]) => ({
        name,
        value,
        url: base,
        httpOnly: true,
        sameSite: "Lax",
      })),
    });
  }
  async function isolated(query, label) {
    await send("Page.navigate", { url: fixtureOrigin + "/?fixture=" + query });
    await until(
      async () =>
        (await js(
          "location.host==='127.0.0.1:3232' && document.readyState==='complete'",
        )) && (await has("main", label)),
      45000,
    );
  }
  let stage = "layout at seven widths";
  try {
    for (const value of [320, 390, 640, 768, 1024, 1280, 1440]) {
      await width(value);
      for (const [path, heading] of [
        ["/catalogue", "Explore courses"],
        [course, "What you’ll learn"],
      ]) {
        await navigate(path, heading);
        const layout = await evaluate(() => ({
          width: innerWidth,
          body: document.documentElement.scrollWidth,
          broken: [...document.images].filter(
            (image) => image.complete && !image.naturalWidth,
          ).length,
        }));
        assert.equal(layout.width, value);
        assert.ok(
          layout.body <= value + 1 && !layout.broken,
          path + " overflow or missing art at " + value + "px",
        );
      }
      checks.push(value + "px catalogue and course detail layout");
    }
    stage = "anonymous and catalogue interactions";
    await width(1440);
    await navigate("/catalogue", "1 published course");
    await screenshot("catalogue-desktop");
    await width(390);
    await screenshot("catalogue-mobile");
    await width(1440);
    await navigate("/catalogue?q=Excel+churn", "1 result");
    assert.ok(await has(".catalogue-cards", "Customer Churn Analysis"));
    await screenshot("search-results");
    await navigate(
      "/catalogue?q=nonexistent+geology",
      "No courses match your search.",
    );
    await screenshot("search-no-results");
    await navigate("/catalogue?preview=free&sort=price", "1 result");
    assert.equal(
      await js("document.querySelector('select[name=preview]').value"),
      "free",
    );
    assert.equal(
      await js("document.querySelector('select[name=sort]').value"),
      "price",
    );
    await evaluate(() =>
      document.querySelector(".catalogue-refine button").click(),
    );
    await until(() =>
      js(
        "location.search.includes('preview=free') && location.search.includes('sort=price')",
      ),
    );
    assert.ok(await visible(".catalogue-cards .discovery-card a"));
    await navigate("/catalogue", "1 published course");
    await evaluate(() =>
      document.querySelector(".catalogue-cards .discovery-card h2 a").click(),
    );
    await until(() => evaluate((p) => location.pathname === p, course));
    await navigate(course, "What you’ll learn");
    assert.ok(
      (await has("main", "By LessonLatch")) &&
        (await has("main", "10 lessons")) &&
        (await has("main", "Prerequisites")),
    );
    assert.ok(
      (await has(".course-ownership", "$12.00")) &&
        (await has(".course-ownership", "0 of 3 owned")),
    );
    assert.ok(await visible(".course-ownership a[href^='/sign-in?next=']"));
    await screenshot("course-desktop", { full: true });
    await width(390);
    await screenshot("course-mobile", { full: true });
    await width(1440);
    await key("Tab", "Tab", 9);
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
    await evaluate(() =>
      [...document.querySelectorAll("main a")]
        .find((a) => a.textContent.trim() === "Open free preview")
        .click(),
    );
    await until(() => js("location.pathname==='/preview'"));
    await navigate("/preview", "The April retention decision");
    await screenshot("free-preview-entry");
    const anonymousDownload = await fetch(
      base + "/api/v1/course-resources/eda-sql",
      { redirect: "manual" },
    );
    assert.equal(anonymousDownload.status, 401);
    checks.push(
      "Catalogue search, no results, count, filter/sort, course navigation, anonymous sign-in and free preview",
    );
    checks.push(
      "Keyboard focus, reduced-motion media and anonymous protected download denied",
    );

    stage = "existing hosted account states";
    await authenticate("PUDGE_B");
    await navigate(course, "0 of 3 owned");
    assert.ok(await has(".course-ownership", "$0.00"));
    await screenshot("ownership-zero", { crop: true });
    await navigate(course + "/learn/preparation", "This checkpoint is locked");
    const denied = await evaluate(async () => {
      const r = await fetch("/api/v1/course-resources/eda-sql", {
        redirect: "manual",
      });
      return r.status;
    });
    assert.equal(denied, 404);
    await authenticate("PUDGE_FULL_COURSE");
    await navigate(course, "Full ownership");
    assert.ok(
      (await has(".course-ownership", "100%")) &&
        (await has(".course-ownership", "$0.00")),
    );
    assert.ok(await visible("main a[href$='/learn/preparation']"));
    await screenshot("ownership-full", { crop: true });
    await navigate(course + "/learn/preparation", "Data preparation");
    assert.ok(!(await has("main", "This checkpoint is locked")));
    await authenticate("PUDGE_A");
    await navigate(course, "Purchase under review");
    assert.ok(await visible(".course-pending a[href^='/account/payments/']"));
    assert.ok(!(await visible(".course-ownership a[href^='/sign-in']")));
    await screenshot("purchase-under-review", { crop: true });
    checks.push(
      "Hosted zero and full ownership, continuation, protected access gates and legacy under-review status",
    );

    stage = "isolated empty and partial ownership";
    await send("Network.clearBrowserCookies");
    await isolated("empty", "No published courses are available yet.");
    await isolated("pending", "Purchase pending");
    assert.ok(await visible('.course-pending a[href^="/account/payments/"]'));
    assert.ok(!(await visible(".course-ownership button")));
    assert.equal(
      await js("document.querySelectorAll('.discovery-card').length"),
      0,
    );
    await isolated("partial", "1 of 3 owned");
    assert.ok(
      (await has(".course-ownership", "25%")) &&
        (await has(".course-ownership", "$3.00")) &&
        (await has(".course-ownership", "$9.00")) &&
        (await has(".course-ownership", "0.09 CKB")),
    );
    await screenshot("ownership-partial-fixture", { crop: true });
    await isolated("multiple", "2 of 3 owned");
    assert.ok(
      (await has(".course-ownership", "58%")) &&
        (await has(".course-ownership", "$7.00")) &&
        (await has(".course-ownership", "$5.00")) &&
        (await has(".course-ownership", "0.05 CKB")),
    );
    checks.push(
      "Isolated empty catalogue, queued purchase, one-checkpoint and two-checkpoint ownership with reference-valued upgrade pricing",
    );

    stage = "landing confirmation refinement";
    await navigate("/", "Try Learn-to-Own");
    await evaluate(() =>
      [...document.querySelectorAll("#ownership-demo button")]
        .find((b) => b.textContent.trim() === "Simulate upgrade")
        .click(),
    );
    await until(() =>
      has("#ownership-demo", "Full ownership in this simulation"),
    );
    assert.equal(
      await js("document.querySelector('#ownership-demo progress').value"),
      100,
    );
    checks.push(
      "Landing simulation announces full ownership without a payment",
    );
    await writeFile(
      join(output, "browser-checks.json"),
      JSON.stringify(checks, null, 2) + "\n",
    );
    console.log(
      "Phase 5B browser acceptance passed " + checks.length + " groups.",
    );
  } catch (error) {
    throw new Error(stage + ": " + error.message);
  }
}
