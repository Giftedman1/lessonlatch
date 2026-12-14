import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function verifyLanding({
  send,
  js,
  until,
  wait,
  width,
  navigate,
  login,
  output,
}) {
  const course = "/courses/customer-churn-analysis";
  const checks = [];
  let stage = "initial layout";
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
  const click = (selector) =>
    evaluate((s) => {
      const node = [...document.querySelectorAll(s)].find(
        (e) => e.getClientRects().length,
      );
      if (!node) return false;
      node.click();
      return true;
    }, selector);
  const input = ".discovery-search input";
  const expanded = () =>
    evaluate(
      (s) => document.querySelector(s).getAttribute("aria-expanded"),
      input,
    );
  const key = async (value) => {
    const codes = {
      Tab: 9,
      Escape: 27,
      Enter: 13,
      ArrowDown: 40,
      ArrowUp: 38,
      Backspace: 8,
    };
    for (const type of ["keyDown", "keyUp"]) {
      await send("Input.dispatchKeyEvent", {
        type,
        key: value,
        code: value,
        windowsVirtualKeyCode: codes[value],
        ...(type === "keyDown" && value === "Enter"
          ? { text: "\r", unmodifiedText: "\r" }
          : {}),
      });
    }
  };
  const type = async (term) => {
    await evaluate((s) => {
      const element = document.querySelector(s);
      element.focus();
      element.select();
    }, input);
    await send("Input.insertText", { text: term });
  };
  async function capture(name, section, full = false) {
    await js(
      "document.fonts.ready.then(()=>Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode().catch(()=>{});}))).then(()=>true)",
    );
    if (section)
      await evaluate(
        (s) => document.querySelector(s).scrollIntoView({ block: "start" }),
        section,
      );
    else await js("scrollTo(0,0);true");
    const metrics = await send("Page.getLayoutMetrics");
    const snap = await send("Page.captureScreenshot", {
      format: "jpeg",
      quality: 85,
      captureBeyondViewport: full,
      ...(full
        ? {
            clip: {
              x: 0,
              y: 0,
              width: metrics.cssContentSize.width,
              height: metrics.cssContentSize.height,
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

  try {
    await width(1440);
    await navigate("/", "Start learning today");
    assert.equal(
      await js("document.querySelectorAll('form[role=search]').length"),
      1,
    );
    assert.ok(await visible(".discovery-nav a[href='/sign-in']"));
    assert.ok(await visible(".discovery-nav a[href='/register']"));
    assert.ok(
      await js(
        "document.title.includes('Unlock knowledge') && Boolean(document.querySelector('meta[property=\"og:description\"]'))",
      ),
    );
    assert.ok(
      await js(
        "document.querySelector('.discovery-card').getBoundingClientRect().top < innerHeight",
      ),
    );
    await key("Tab");
    assert.equal(
      await js("document.activeElement.textContent.trim()"),
      "Skip to content",
    );
    assert.notEqual(
      await js("getComputedStyle(document.activeElement).outlineStyle"),
      "none",
    );
    await key("Enter");
    assert.equal(await js("document.activeElement.id"), "content");
    assert.ok(
      await js(
        "matchMedia('(prefers-reduced-motion: reduce)').matches && getComputedStyle(document.querySelector('.landing .btn')).transitionDuration==='0s'",
      ),
    );
    checks.push(
      "Anonymous links, skip target, focus indicator, Open Graph and reduced motion",
    );

    stage = "responsive widths";
    for (const viewport of [320, 390, 640, 768, 1024, 1280, 1440]) {
      await width(viewport);
      await evaluate((s) => {
        scrollTo(0, 0);
        document.querySelector(s).focus();
      }, input);
      await until(async () => (await expanded()) === "true");
      const result = await evaluate(() => {
        const top = document.querySelector(".topbar-inner"),
          panel = document.querySelector(".discovery-search-panel");
        const logo = top.querySelector(".logo").getBoundingClientRect(),
          inputBox = top
            .querySelector(".discovery-search input")
            .getBoundingClientRect();
        const nav = [...top.querySelectorAll(":scope > nav,:scope > details")]
          .map((e) => e.getBoundingClientRect())
          .find((r) => r.width > 0);
        const box = panel.getBoundingClientRect();
        const overlaps = (a, b) =>
          a.left < b.right - 1 &&
          a.right > b.left + 1 &&
          a.top < b.bottom - 1 &&
          a.bottom > b.top + 1;
        return {
          width: innerWidth,
          scroll: document.documentElement.scrollWidth,
          panel: box.left >= -1 && box.right <= innerWidth + 1,
          nav:
            !overlaps(logo, nav) &&
            !overlaps(inputBox, nav) &&
            !overlaps(logo, inputBox),
          images: [...document.images].filter(
            (e) => e.complete && !e.naturalWidth,
          ).length,
        };
      });
      assert.ok(
        result.width === viewport &&
          result.scroll <= viewport + 1 &&
          result.panel &&
          result.nav &&
          !result.images,
        viewport + "px " + JSON.stringify(result),
      );
      await key("Escape");
      assert.equal(await expanded(), "false");
      await js("document.activeElement.blur();true");
      checks.push(
        viewport +
          "px no overflow, navigation collision or clipped search list",
      );
    }

    stage = "mobile navigation and touch search";
    await width(390);
    await click(".mobile-nav summary");
    assert.ok(await visible(".mobile-nav nav a[href='/register']"));
    await capture("mobile-navigation");
    await click(".mobile-nav summary");
    await type("power bi");
    await until(() => visible(".discovery-search [role=option]"));
    await capture("mobile-search");
    const point = await evaluate(() => {
      const r = document
        .querySelector(".discovery-search [role=option]")
        .getBoundingClientRect();
      return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 };
    });
    await send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [point],
    });
    await send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await until(() => evaluate((path) => location.pathname === path, course));
    checks.push("Mobile menu and touch selection");

    stage = "keyboard and catalogue search";
    await width(1440);
    await navigate("/", "Start learning today");
    stage = "typing a no-result query";
    await type("nonexistent geology");
    await wait("No courses match your search.");
    stage = "submitting search by keyboard";
    await key("Enter");
    await until(() => js("location.pathname==='/catalogue'"));
    await wait("No courses match your search.");
    assert.ok(await click("main a[href='/catalogue']"));
    await wait("Customer Churn Analysis");
    await navigate("/", "Start learning today");
    stage = "typing a published metadata query";
    await type("EXCEL churn");
    stage = "highlighting a search match";
    await key("ArrowDown");
    await until(() =>
      js(
        "Boolean(document.querySelector('.discovery-search input').getAttribute('aria-activedescendant'))",
      ),
    );
    stage = "opening the highlighted result";
    await key("ArrowUp");
    await key("Enter");
    await until(() => evaluate((path) => location.pathname === path, course));
    await navigate("/", "Start learning today");
    stage = "empty catalogue query";
    await navigate("/catalogue?q=", "Customer Churn Analysis");
    assert.equal(
      await js("document.querySelectorAll('main .discovery-card').length"),
      1,
    );
    checks.push(
      "Empty and no-result searches, metadata matching, arrow keys, Escape and Enter",
    );

    stage = "ownership demo and screenshots";
    await navigate("/", "Start learning today");
    await capture("desktop-full", null, true);
    await capture("desktop-hero-discovery");
    await width(390);
    await capture("mobile-full", null, true);
    await width(1440);
    for (let mask = 0; mask < 8; mask++) {
      const flags = [0, 1, 2].map((i) => Boolean(mask & (1 << i)));
      const dollars = [3, 4, 5].reduce(
        (sum, n, i) => sum + (flags[i] ? n : 0),
        0,
      );
      await evaluate(
        (values) =>
          [...document.querySelectorAll("#ownership-demo input")].forEach(
            (node, i) => {
              if (node.checked !== values[i]) node.click();
            },
          ),
        flags,
      );
      await until(() =>
        evaluate(
          (percent, remaining) =>
            document.querySelector("#ownership-demo progress").value ===
              percent &&
            document
              .querySelector("#ownership-demo [role=status]")
              .textContent.includes(remaining),
          Math.round((dollars * 100) / 12),
          "Remaining $" + (12 - dollars).toFixed(2),
        ),
      );
    }
    await click("#ownership-demo .btn.alt");
    await until(() =>
      js("document.querySelector('#ownership-demo progress').value===0"),
    );
    await click("#ownership-demo input");
    await capture("demo-partial", "#ownership-demo");
    await click("#ownership-demo .btn:not(.alt)");
    await until(() =>
      js("document.querySelector('#ownership-demo progress').value===100"),
    );
    await capture("demo-full", "#ownership-demo");
    await click("#ownership-demo .btn.alt");
    await until(() =>
      js("document.querySelector('#ownership-demo progress').value===0"),
    );
    assert.equal(
      await evaluate(
        () =>
          performance
            .getEntriesByType("resource")
            .filter((r) => /\/api\/v1\/(purchase|receipt)/.test(r.name)).length,
      ),
      0,
    );
    checks.push(
      "All eight ownership states, monetary percentage, live status, simulated upgrade, reset and zero checkout requests",
    );
    await capture("featured-learning", "#learning-experience");
    await capture("educators-and-fiber", "#educators");

    stage = "public and authenticated destinations";
    await click(".landing-faq summary");
    assert.ok(await js("document.querySelector('.landing-faq details').open"));
    assert.ok(await click(".landing-courses .inline-link[href='/preview']"));
    await until(() => js("location.pathname==='/preview'"));
    await wait("The April retention decision");
    await navigate(course, "Data preparation");
    await navigate("/how-it-works", "How it works");
    await navigate("/register", "Create");
    await navigate("/sign-in", "Welcome back");
    checks.push(
      "Working catalogue, course, preview, explanation, registration and sign-in; native FAQ",
    );
    await login("PUDGE_FULL_COURSE");
    await navigate("/", "Start learning today");
    assert.ok(await visible(".discovery-nav a[href='/account']"));
    assert.ok(
      await js(
        "document.querySelector('.discovery-nav .member-link').textContent.includes('lessonlatch-pudge-full-course@example.invalid')",
      ),
    );
    assert.ok(await click(".discovery-nav button[type=submit]"));
    await until(() => js("location.pathname==='/sign-in'"));
    await navigate("/", "Start learning today");
    assert.ok(await visible(".discovery-nav a[href='/sign-in']"));
    checks.push(
      "Authenticated learner identity, My learning and functional sign-out",
    );
    await writeFile(
      join(output, "browser-checks.json"),
      JSON.stringify(checks, null, 2) + "\n",
    );
    console.log(
      "Phase 5A browser acceptance passed " + checks.length + " checks.",
    );
  } catch (error) {
    const route = await js("location.pathname").catch(() => "unavailable");
    throw new Error(stage + ": " + error.message + " at " + route);
  }
}
