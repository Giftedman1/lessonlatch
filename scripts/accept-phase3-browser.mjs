import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseEnv } from "node:util";
import { createServerClient } from "@supabase/ssr";

const learning = process.argv.includes("--learning");
const purchaseReview = process.argv.includes("--purchase-review");
const educatorReview = process.argv.includes("--educator-review");
const landing = process.argv.includes("--landing");
const courseDiscovery = process.argv.includes("--course-discovery");
const base = educatorReview
  ? "http://127.0.0.1:3237"
  : purchaseReview
    ? "http://127.0.0.1:3235"
    : learning
      ? "http://127.0.0.1:3233"
      : courseDiscovery
        ? "http://127.0.0.1:3231"
        : landing
          ? "http://127.0.0.1:3230"
          : "http://127.0.0.1:3000";
const course = "/courses/customer-churn-analysis";
const output = resolve(process.argv[2] ?? "artifacts/phase3");
const browserPath =
  process.env.LESSONLATCH_EDGE_PATH ??
  join(
    process.env["ProgramFiles(x86)"],
    "Microsoft/Edge/Application/msedge.exe",
  );
const purchases = process.argv.includes("--purchase");
const actualPudge = process.argv.includes("--pudge");
const temp = resolve(tmpdir());
const profile = await mkdtemp(join(temp, "lessonlatch-phase3-"));
const edge = spawn(
  browserPath,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--disable-background-networking",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "about:blank",
  ],
  { windowsHide: true, stdio: "ignore" },
);
let websocket;
let stage = "browser startup";
const pending = new Map();
let sequence = 0;
async function until(check, timeout = 30000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try {
      const result = await check();
      if (result) return result;
    } catch {}
    await sleep(250);
  }
  throw new Error("Browser check timed out");
}
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error("Browser command timed out"));
    }, 15000);
    pending.set(id, (message) => {
      clearTimeout(timer);
      if (message.error) reject(new Error("Browser command failed"));
      else resolve(message.result);
    });
    websocket.send(JSON.stringify({ id, method, params }));
  });
}
async function js(expression) {
  const result = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (result.exceptionDetails) throw new Error("Browser expression failed");
  return result.result.value;
}
const has = (text) =>
  js("document.body.innerText.includes(" + JSON.stringify(text) + ")");
const wait = (text) => until(() => has(text));
async function navigate(path, text) {
  await send("Page.navigate", { url: base + path });
  await until(() =>
    js(
      "document.readyState==='complete' && location.pathname+location.search===" +
        JSON.stringify(path.split("#")[0]),
    ),
  );
  await wait(text);
  await js("document.fonts.ready.then(()=>true)");
}
async function click(label, selector = "button,a", index = 0) {
  await until(() =>
    js(
      "(()=>{const e=[...document.querySelectorAll(" +
        JSON.stringify(selector) +
        ")].filter(e=>e.textContent.trim().startsWith(" +
        JSON.stringify(label) +
        ") && e.getClientRects().length && !e.disabled)[" +
        index +
        "];if(!e)return false;e.click();return true})()",
    ),
  );
}
async function key(name, code) {
  await send("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: name,
    code,
    windowsVirtualKeyCode: name === "Tab" ? 9 : 27,
  });
  await send("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: name,
    code,
    windowsVirtualKeyCode: name === "Tab" ? 9 : 27,
  });
}
async function width(value) {
  await send("Emulation.setDeviceMetricsOverride", {
    width: value,
    height: value < 640 ? 940 : 980,
    deviceScaleFactor: 1,
    mobile: false,
  });
}
async function fits(view) {
  const result = await js(
    "(()=>({width:innerWidth, scroll:document.documentElement.scrollWidth,logo:document.querySelector('.logo img')?.naturalWidth,broken:[...document.images].filter(i=>i.complete && !i.naturalWidth).length}))()",
  );
  assert.ok(
    result.width >= 320 &&
      result.scroll <= result.width + 1 &&
      result.logo > 0 &&
      !result.broken,
    view + " overflows or has broken art",
  );
}
async function screenshot(name) {
  await js("scrollTo(0,0);document.fonts.ready.then(()=>true)");
  await sleep(350);
  const result = await send("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: false,
  });
  await writeFile(
    join(output, name + ".png"),
    Buffer.from(result.data, "base64"),
  );
}
async function login(slot, next = "/account") {
  const fixture = parseEnv(await readFile(".env.supabase-test.local", "utf8"));
  await navigate("/sign-in", "Welcome back");
  await sleep(700);
  const values = [
    fixture["LESSONLATCH_TEST_" + slot + "_EMAIL"],
    fixture["LESSONLATCH_TEST_" + slot + "_PASSWORD"],
  ];
  assert.ok(values.every(Boolean));
  await js(
    "(()=>{const [email,password]=" +
      JSON.stringify(values) +
      ";document.querySelector('#email').value=email;document.querySelector('#password').value=password;document.querySelector('#email').form.requestSubmit();return true})()",
  );
  await until(() => js("location.pathname===" + JSON.stringify(next)));
  await wait("My learning library");
}
async function saveBudget() {
  await js(
    "document.querySelector('#limit').value='15000000';document.querySelector('input[name=authorized]').click();true",
  );
  await click("Save budget");
  await wait("Budget saved.");
}
async function pay({ upgrade = false, loseResponse = false } = {}) {
  await click(upgrade ? "Review course upgrade" : "Buy checkpoint");
  await wait("Network fee limit");
  await wait(upgrade ? "Learn-to-Own upgrade" : "Checkpoint purchase");
  assert.ok(
    await js(
      "document.querySelector('dialog[open]').contains(document.activeElement)",
    ),
  );
  const confirmSelector = "dialog[open] button";
  if (!upgrade) {
    await screenshot("checkout-mobile");
    await key("Escape", "Escape");
    await until(() =>
      js(
        "!document.querySelector('dialog[open]')&&document.activeElement.textContent.trim()==='Buy checkpoint'",
      ),
    );
    await click("Buy checkpoint");
    await wait("Network fee limit");
  }
  if (loseResponse) {
    // Drop the response after the real endpoint has processed the exact confirmation.
    await js(
      "(()=>{const real=window.fetch;window.fetch=async(...args)=>{const response=await real(...args);if(args[0]==='/api/v1/purchases' && args[1]?.method==='POST'){window.fetch=real;throw new TypeError('Test dropped HTTP response');}return response;};return true})()",
    );
  }
  await click("Confirm ", confirmSelector);
  if (loseResponse) {
    await wait("We could not verify the submission.");
    await click("Check previous submission");
  }
  await until(() => js("location.pathname.startsWith('/account/payments/')"));
  await wait("Merchant settlement verified.");
  await click("View receipt");
  await wait("Simulated receipt");
  assert.ok(await js("location.pathname.startsWith('/account/receipts/')"));
}
try {
  await mkdir(output, { recursive: true });
  const port = await until(async () =>
    Number(
      (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split(
        /\r?\n/,
      )[0],
    ),
  );
  const pages = await (
    await fetch("http://127.0.0.1:" + port + "/json/list")
  ).json();
  websocket = new WebSocket(
    pages.find((page) => page.type === "page").webSocketDebuggerUrl,
  );
  await new Promise((resolve, reject) => {
    websocket.addEventListener("open", resolve, { once: true });
    websocket.addEventListener("error", reject, { once: true });
  });
  websocket.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  });
  await send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });

  if (educatorReview) {
    const { verifyEducatorBrowser } =
      await import("./verify-educator-browser.mjs");
    await verifyEducatorBrowser({
      send,
      js,
      until,
      width,
      navigate,
      click,
      key,
      output,
      base,
    });
  } else if (purchaseReview) {
    const { verifyPurchaseBrowser } =
      await import("./verify-purchase-browser.mjs");
    await verifyPurchaseBrowser({
      send,
      js,
      until,
      width,
      navigate,
      click,
      key,
      output,
      base,
    });
  } else if (learning) {
    const { verifyLearningBrowser } =
      await import("./verify-learning-browser.mjs");
    await verifyLearningBrowser({
      send,
      js,
      until,
      width,
      navigate,
      click,
      key,
      output,
      base,
    });
  } else if (courseDiscovery) {
    const { verifyCourseDiscovery } =
      await import("./verify-course-discovery-browser.mjs");
    await verifyCourseDiscovery({
      send,
      js,
      until,
      width,
      navigate,
      output,
      base,
    });
  } else if (landing) {
    const { verifyLanding } = await import("./verify-landing-browser.mjs");
    await verifyLanding({
      send,
      js,
      until,
      wait,
      width,
      navigate,
      login,
      output,
    });
  } else if (process.argv.includes("--pudge-review")) {
    async function openReadOnlyFixture(slot, path) {
      const config = parseEnv(await readFile("apps/web/.env.local", "utf8"));
      const fixture = parseEnv(
        await readFile(".env.supabase-test.local", "utf8"),
      );
      const jar = new Map();
      const client = createServerClient(
        config.NEXT_PUBLIC_SUPABASE_URL,
        config.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        {
          cookies: {
            getAll: () => [...jar].map(([name, value]) => ({ name, value })),
            setAll: (values) => {
              for (const { name, value } of values) jar.set(name, value);
            },
          },
        },
      );
      const login = await client.auth.signInWithPassword({
        email: fixture["LESSONLATCH_TEST_" + slot + "_EMAIL"],
        password: fixture["LESSONLATCH_TEST_" + slot + "_PASSWORD"],
      });
      assert.ok(login.data.user && !login.error);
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
      await send("Page.navigate", { url: base + path });
    }

    await width(1280);
    stage = "read-only Pudge payment page";
    const evidence = JSON.parse(
      await readFile("docs/PHASE4_PAYMENT_EVIDENCE.json", "utf8"),
    );
    const purchasePath =
      "/account/payments/" + evidence.slots[0].purchase_reference;
    await openReadOnlyFixture("PUDGE_A", purchasePath);
    await wait("Under review. Do not pay again.");
    const status = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(
      join(output, "actual-checkpoint-under-review.png"),
      Buffer.from(status.data, "base64"),
    );
    stage = "read-only Pudge educator report";
    await openReadOnlyFixture("EDUCATOR", "/educator");
    await wait("Actual Fiber Testnet");
    assert.ok(
      await js(
        "document.querySelector('#testnet').innerText.includes('$0.00')",
      ),
    );
    await js(
      "document.querySelector('#testnet').scrollIntoView({block:'center'});true",
    );
    const screen = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(
      join(output, "actual-educator-no-settlements.png"),
      Buffer.from(screen.data, "base64"),
    );
    console.log(
      "Fresh authenticated browser sessions verified the persisted under-review status and zero Testnet educator settlements.",
    );
  } else if (actualPudge) {
    if (
      process.env.LESSONLATCH_ALLOW_PHASE4_BROWSER !==
      "AUTHORIZED_THREE_PURCHASES"
    )
      throw new Error("Explicit Phase 4 execution guard missing");
    await width(1280);
    function checkText(value) {
      return until(() => has(value), 90000);
    }
    async function replay(name) {
      await navigate(course, "Checkpoints");
      await click("Prepare protected sample");
      await wait("Sample ready.");
      const downloaded = await js(
        "fetch([...document.querySelectorAll('a')].find(a=>a.textContent==='Open protected sample').href).then(async r=>({ok:r.ok,size:(await r.text()).length}))",
      );
      assert.ok(downloaded.ok && downloaded.size > 100);
      await js(
        "document.querySelector('a[href^=https][target=_blank]').scrollIntoView({block:'center'});true",
      );
      const image = await send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      await writeFile(
        join(output, name + ".png"),
        Buffer.from(image.data, "base64"),
      );
    }
    async function payActual(label, amount, evidence) {
      await navigate(course, "Checkpoints");
      await click(label);
      await wait("Actual Fiber Testnet payment");
      await wait("Network fee limit");
      assert.ok(
        await js(
          "Boolean([...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent.trim()===" +
            JSON.stringify("Confirm " + amount + " CKB on Fiber Testnet") +
            "))",
        ),
      );
      await screenshot(evidence + "-checkout");
      await click(
        "Confirm " + amount + " CKB on Fiber Testnet",
        "dialog[open] button",
      );
      await until(
        () => js("location.pathname.startsWith('/account/payments/')"),
        25000,
      );
      await wait("Actual Fiber Testnet transaction");
      await screenshot(evidence + "-verification");
      await checkText("Merchant settlement verified.");
      await until(
        () =>
          js(
            "fetch('/api/v1/purchases/'+location.pathname.split('/').at(-1),{cache:'no-store'}).then(r=>r.json()).then(r=>r.mode==='pudge'&&r.status==='fulfilled'&&r.feeState==='final')",
          ),
        90000,
      );
      await click("View receipt");
      await wait("Actual Fiber Testnet receipt");
      await screenshot(evidence + "-receipt");
      console.log(
        evidence + " settled on Fiber Testnet and recorded a finalized fee.",
      );
    }

    stage = "Pudge learner A login and consent";
    await login("PUDGE_A");
    await navigate("/preview", "Try the opening exercise");
    await screenshot("actual-preview");
    await navigate("/account", "Spending limit");
    await wait("I authorize this actual Fiber Testnet spending limit.");
    await saveBudget();
    stage = "Pudge learner A checkpoint";
    await payActual("Buy checkpoint", "0.03", "actual-checkpoint");
    await wait("$3.00");
    await navigate(course, "Checkpoints");
    await wait("1 of 3 owned");
    stage = "Pudge learner A protected replay";
    await replay("actual-checkpoint-unlocked");
    await replay("actual-checkpoint-replay");
    stage = "Pudge learner A upgrade";
    await payActual("Review course upgrade", "0.09", "actual-upgrade");
    await navigate(course, "Full ownership");
    await screenshot("actual-full-ownership");
    await navigate("/account", "Purchase history");
    await click("Sign out");
    await wait("Welcome back");
    await login("PUDGE_A");
    await wait("Full course access");
    assert.equal(
      await js("document.querySelectorAll('#history li').length"),
      2,
    );
    await click("Sign out");
    await wait("Welcome back");

    stage = "Pudge learner B consent and full course";
    await login("PUDGE_B");
    await saveBudget();
    await payActual("Buy full course", "0.12", "actual-full-course");
    await navigate(course, "Full ownership");
    assert.equal(
      await js(
        "Array.from(document.querySelectorAll('.checkpoint .tag')).filter(n=>n.textContent.trim()==='✓ Owned').length",
      ),
      3,
    );
    await replay("actual-full-course-replay");
    await navigate("/account", "Purchase history");
    assert.equal(
      await js("document.querySelectorAll('#history li').length"),
      1,
    );
    await click("Sign out");
    await wait("Welcome back");

    stage = "Pudge educator reconciliation";
    await login("EDUCATOR");
    await navigate("/educator", "Actual Fiber Testnet");
    assert.ok(
      await js(
        "(()=>{const report=document.querySelector('#testnet');return ['$24.00','$2.88','$21.12'].every(v=>report.innerText.includes(v))})()",
      ),
    );
    await js(
      "document.querySelector('#testnet').scrollIntoView({block:'center'});true",
    );
    const evidence = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(
      join(output, "actual-educator-report.png"),
      Buffer.from(evidence.data, "base64"),
    );
    console.log(
      "Both dedicated learners retained access and educator Testnet-only totals match the authorized purchases.",
    );
  } else {
    stage = "mobile landing and logo";
    await width(390);
    await navigate("/", "Pay as you progress.");
    await fits("390px landing");
    await key("Tab", "Tab");
    assert.equal(
      await js("document.activeElement.textContent"),
      "Skip to content",
    );
    assert.ok(
      await js(
        "getComputedStyle(document.activeElement).outlineStyle!=='none'",
      ),
    );
    await js("document.activeElement.blur();true");
    await screenshot("landing-mobile");
    const palette = await js(
      "(()=>{const text=document.querySelector('.hero-copy');const button=document.querySelector('.hero .btn');return [[getComputedStyle(text).color,getComputedStyle(document.body).backgroundColor],[getComputedStyle(button).color,getComputedStyle(button).backgroundColor]]})()",
    );
    const luminance = (color) =>
      color
        .match(/\d+/g)
        .slice(0, 3)
        .map(Number)
        .map((v) => v / 255)
        .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4))
        .reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i], 0);
    for (const pair of palette) {
      const [a, b] = pair.map(luminance);
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5);
    }
    assert.ok(
      await js(
        "[...document.querySelectorAll('.hero .btn,.mobile-nav summary')].every(e=>e.getBoundingClientRect().height>=44)",
      ),
    );
    await click("Menu", "summary");
    await until(() => js("document.querySelector('.mobile-nav').open"));
    await click("Explore", ".mobile-nav a");
    await wait("Find your next checkpoint");
    assert.equal(await js("document.querySelector('.mobile-nav').open"), false);
    await navigate("/", "Pay as you progress.");
    for (const size of [320, 640, 768, 1024, 1280, 1440]) {
      await width(size);
      await fits(size + "px landing");
      const hero = await js(
        "getComputedStyle(document.querySelector('.hero-title')).fontFamily",
      );
      assert.ok(hero.includes("Fraunces"));
    }
    await screenshot("landing-desktop");
    console.log(
      "Landing passed seven widths, logo loading, keyboard skip focus, and branded heading font.",
    );

    stage = "catalogue, course and auth layouts";
    for (const [path, title, name] of [
      ["/catalogue", "Find your next checkpoint", "catalogue"],
      [course, "Checkpoints", "course"],
      ["/register", "Create your account", "registration"],
    ]) {
      await width(390);
      await navigate(path, title);
      await fits(name + " mobile");
      await screenshot(name + "-mobile");
      for (const size of [320, 640, 768, 1024, 1280, 1440]) {
        await width(size);
        await fits(name + " " + size);
      }
      if (name !== "registration") await screenshot(name + "-desktop");
    }
    await navigate(
      "/catalogue?q=no-such-course",
      "No courses match your search.",
    );
    await navigate("/preview", "Try the opening exercise");
    assert.ok(
      await js(
        "matchMedia('(prefers-reduced-motion: reduce)').matches && Number.parseFloat(getComputedStyle(document.querySelector('.btn')).transitionDuration)<0.001",
      ),
    );
    console.log(
      "Course, catalogue and registration checked at seven widths. Search empty state, preview and reduced motion passed.",
    );

    stage = "learner sign-in";
    await width(390);
    await login(purchases ? "BROWSER" : "OWNER");
    for (const size of [320, 390, 640, 768, 1024, 1280, 1440]) {
      await width(size);
      await fits("account " + size);
    }
    await screenshot("learner-desktop");
    await width(390);
    await screenshot("learner-mobile");

    if (purchases) {
      stage = "isolated fixture budget";
      if (
        !(await has("Full course access")) &&
        !(await has("Checkpoint access"))
      ) {
        await saveBudget();
        stage = "browser checkpoint purchase and lost confirmation response";
        await navigate(course, "Checkpoints");
        await sleep(650);
        await pay({ loseResponse: true });
        await screenshot("receipt-mobile");
        console.log(
          "Actual browser confirmation settled a checkpoint. The intentionally lost HTTP response was recovered with the original confirmation.",
        );
      }
      stage = "protected replay after checkout";
      await navigate(course, "Checkpoints");
      await sleep(600);
      await click("Prepare protected sample");
      await wait("Sample ready.");
      const protectedResult = await js(
        "fetch([...document.querySelectorAll('a')].find(a=>a.textContent==='Open protected sample').href).then(async r=>({ok:r.ok, size:(await r.text()).length}))",
      );
      assert.ok(protectedResult.ok && protectedResult.size > 100);
      stage = "browser Learn-to-Own upgrade";
      if (!(await has("Full ownership"))) {
        await pay({ upgrade: true });
        await width(1440);
        await screenshot("upgrade-receipt-desktop");
        console.log(
          "Actual browser upgrade settled and returned the verified receipt.",
        );
      }
      await navigate(course, "Full ownership");
      await wait("Owned");
      if (!(await has("Checkpoint complete"))) {
        await click("Mark checkpoint complete");
        await wait("Checkpoint progress saved.");
        await wait("Checkpoint complete");
      }
      await screenshot("workspace-owned");
      await navigate("/account", "Purchase history");
      await wait("Full course access");
      assert.equal(
        await js("document.querySelectorAll('#history li').length"),
        2,
      );
      assert.ok(await has("0.12 CKB"));
      const checkpointReceipt = await js(
        "[...document.querySelectorAll('#history a')].at(-1).getAttribute('href')",
      );
      await width(390);
      await navigate(checkpointReceipt, "Simulated receipt");
      await screenshot("receipt-mobile");
      await navigate("/account", "Purchase history");
      await click("Sign out");
      await wait("Welcome back");
      await login("EDUCATOR");
      stage = "educator reporting";
      await wait("Sales by purchase type");
      await wait("Unique learners");
      assert.ok(await has("Illustrative educator net"));
      for (const size of [320, 390, 640, 768, 1024, 1280, 1440]) {
        await width(size);
        await fits("educator " + size);
      }
      await js("document.getElementById('earnings').scrollIntoView();true");
      const capture = await send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      await writeFile(
        join(output, "educator-desktop.png"),
        Buffer.from(capture.data, "base64"),
      );
      await width(390);
      await js("document.getElementById('earnings').scrollIntoView();true");
      const mobile = await send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
      });
      await writeFile(
        join(output, "educator-mobile.png"),
        Buffer.from(mobile.data, "base64"),
      );
      console.log(
        "Protected replay, ownership, two persisted learner receipts and educator dashboard passed.",
      );
    }
  }
} catch (error) {
  const message = error?.message;
  console.error(
    (educatorReview
      ? "Phase 5E browser acceptance failed: " + message + ". "
      : purchaseReview
        ? "Phase 5D browser acceptance failed: " + message + ". "
        : learning
          ? "Phase 5C browser acceptance failed: " + message + ". "
          : courseDiscovery
            ? "Phase 5B browser acceptance failed: " + message + ". "
            : landing
              ? "Phase 5A browser acceptance failed: " + message + ". "
              : "Phase 3 browser acceptance failed during ") +
      stage +
      (typeof message === "string" &&
      /overflows or has broken art$/.test(message)
        ? " (" + message + ")"
        : "") +
      ".",
  );
  process.exitCode = 1;
} finally {
  if (websocket?.readyState === WebSocket.OPEN) {
    const closed = new Promise((resolveClosed) =>
      websocket.addEventListener("close", resolveClosed, { once: true }),
    );
    websocket.send(JSON.stringify({ id: ++sequence, method: "Browser.close" }));
    await Promise.race([closed, sleep(2000)]);
  }
  websocket?.close();
  if (edge.exitCode === null) edge.kill();
  if (
    dirname(profile) === temp &&
    basename(profile).startsWith("lessonlatch-phase3-")
  )
    await rm(profile, {
      recursive: true,
      force: true,
      maxRetries: 6,
      retryDelay: 400,
    }).catch(() => {});
}
