import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseEnv } from "node:util";
import { createServerClient } from "@supabase/ssr";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:3268");
assert.equal(base.hostname, "127.0.0.1");
const course = "/courses/customer-churn-analysis";
const config = parseEnv(await readFile("apps/web/.env.local", "utf8"));
const accounts = parseEnv(await readFile(".env.supabase-test.local", "utf8"));
async function signIn(slot) {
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
  const result = await client.auth.signInWithPassword({
    email: accounts["LESSONLATCH_TEST_" + slot + "_EMAIL"],
    password: accounts["LESSONLATCH_TEST_" + slot + "_PASSWORD"],
  });
  assert.ok(
    result.data.user && !result.error,
    "Existing fixture account sign-in",
  );
  return { client, cookies };
}
const actual = await signIn("PUDGE_FULL_COURSE");
async function receipt(session, mode) {
  const { data, error } = await session.client.rpc("my_purchase_activity");
  assert.ok(!error && Array.isArray(data));
  return data.find((item) => item.mode === mode && item.receiptId)?.receiptId;
}
const actualId = await receipt(actual, "pudge");
assert.ok(actualId);
let simulated;
for (const slot of ["BROWSER", "OWNER", "OTHER"]) {
  if (!accounts["LESSONLATCH_TEST_" + slot + "_EMAIL"]) continue;
  const session = await signIn(slot);
  const id = await receipt(session, "simulation");
  if (id) {
    simulated = { session, id };
    break;
  }
}
assert.ok(simulated, "Existing simulated receipt");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const root = "content/customer-churn/v1.0.0/";
const manifestBytes = await readFile(root + "manifest.json");
const sealBytes = await readFile(root + "integrity.json");
const { sha256 } = JSON.parse(sealBytes);
const registry = await readFile("apps/web/lib/course-registry.ts", "utf8");
assert.ok(registry.includes(digest(sealBytes)));
assert.equal(digest(manifestBytes), sha256["manifest.json"]);
const manifest = JSON.parse(manifestBytes);
const cookiesFor = (session) =>
  [...session.cookies].map(([key, value]) => key + "=" + value).join("; ");
const get = (path, session) =>
  fetch(new URL(path, base), {
    headers: session ? { cookie: cookiesFor(session) } : {},
    redirect: "manual",
    signal: AbortSignal.timeout(25000),
  });
let verifiedResources = 0;
for (const resource of manifest.resources) {
  const publiclyAvailable = resource.id === "preview-data";
  const response = await get(
    "/api/v1" + course + "/resources/" + resource.id,
    publiclyAvailable ? null : actual,
  );
  let download = response;
  if (!publiclyAvailable) {
    assert.equal(response.status, 307, resource.id);
    const signed = new URL(response.headers.get("location"));
    assert.equal(signed.origin, config.NEXT_PUBLIC_SUPABASE_URL);
    download = await fetch(signed, { signal: AbortSignal.timeout(20000) });
  }
  assert.equal(download.status, 200, resource.id);
  assert.equal(
    digest(Buffer.from(await download.arrayBuffer())),
    sha256[resource.file],
    resource.id,
  );
  verifiedResources++;
}
console.log(JSON.stringify({ verifiedResources }));

const before = await actual.client.rpc("my_learning_progress");
assert.ok(!before.error);
const actionManifest = JSON.parse(
  await readFile(
    "apps/web/.next/server/server-reference-manifest.json",
    "utf8",
  ),
);
const action = Object.entries(actionManifest.node).find(
  ([, entry]) => entry.exportedName === "completeOwnedCheckpoint",
)?.[0];
assert.ok(action, "Progress Server Action registered");
const body = new FormData();
body.set("$ACTION_ID_" + action, "");
body.set("course", "customer-churn-analysis");
// Use an absent checkpoint so a guard regression cannot write hosted progress.
body.set("checkpoint", "6a200000-0000-4000-8000-000000000001");
body.set("preview", "yes");
const write = await fetch(new URL("/account", base), {
  method: "POST",
  body,
  headers: { cookie: cookiesFor(actual), origin: base.origin },
  redirect: "manual",
  signal: AbortSignal.timeout(20000),
});
assert.ok(
  [303, 307].includes(write.status),
  "Server Action response " + write.status,
);
assert.equal(
  write.headers.get("location"),
  "/account?progress=closed#progress",
);
const after = await actual.client.rpc("my_learning_progress");
assert.ok(!after.error);
assert.deepEqual(after.data, before.data);
console.log(
  JSON.stringify({
    directProgressAction: "closed",
    persistedProgressUnchanged: true,
  }),
);

const profile = await mkdtemp(
  join(tmpdir(), "lessonlatch-receipt-regression-"),
);
const browser = spawn(
  join(
    process.env["ProgramFiles(x86)"],
    "Microsoft/Edge/Application/msedge.exe",
  ),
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
let ws;
async function until(fn) {
  for (let i = 0; i < 150; i++) {
    try {
      const value = await fn();
      if (value) return value;
    } catch {
      /* pending */
    }
    await delay(200);
  }
  throw Error("Browser condition timed out");
}
try {
  const port = await until(async () =>
    Number(
      (await readFile(join(profile, "DevToolsActivePort"), "utf8")).split(
        /\r?\n/,
      )[0],
    ),
  );
  const tabs = await (
    await fetch("http://127.0.0.1:" + port + "/json/list")
  ).json();
  ws = new WebSocket(
    tabs.find((tab) => tab.type === "page").webSocketDebuggerUrl,
  );
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let sequence = 0;
  const pending = new Map();
  ws.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    pending.get(message.id)?.(message);
  });
  function send(method, params = {}) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(Error(method + " timed out"));
      }, 25000);
      pending.set(id, ({ result, error }) => {
        clearTimeout(timer);
        pending.delete(id);
        if (error) reject(Error(method + " failed"));
        else resolve(result);
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  const page = async (fn) => {
    const response = await send("Runtime.evaluate", {
      expression: "(" + fn.toString() + ")()",
      returnByValue: true,
      awaitPromise: true,
    });
    if (response.exceptionDetails) throw Error("Page evaluation failed");
    return response.result.value;
  };
  async function navigate(path, selector) {
    const url = new URL(path, base).href;
    await send("Page.navigate", { url });
    await until(
      async () =>
        (await page(() => location.href)) === url &&
        (await page(
          Function(
            "return document.readyState === 'complete' && !!document.querySelector(" +
              JSON.stringify(selector) +
              ")",
          ),
        )),
    );
  }
  async function use(session) {
    await send("Network.clearBrowserCookies");
    for (const [name, value] of session.cookies)
      assert.ok(
        (
          await send("Network.setCookie", {
            name,
            value,
            url: base.href,
            path: "/",
          })
        ).success,
      );
  }
  const receipts = [
    { mode: "testnet", session: actual, id: actualId },
    { mode: "simulation", ...simulated },
  ];
  const results = [];
  for (const record of receipts) {
    await use(record.session);
    for (const width of [320, 375, 390, 768, 1440]) {
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await navigate("/account/receipts/" + record.id, ".purchase-receipt");
      const layout = await page(async () => {
        await document.fonts.ready;
        const article = document.querySelector(".purchase-receipt");
        const list = article.querySelector("dl");
        const labels = [...list.querySelectorAll("dt")];
        const values = [...list.querySelectorAll("dd")];
        const rects = (element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return [...range.getClientRects()];
        };
        const articleRect = article.getBoundingClientRect();
        const hash = article.querySelector("code.purchase-identifier");
        const within = (r) =>
          r.left >= articleRect.left - 1 && r.right <= articleRect.right + 1;
        const overlaps = (a, b) =>
          a.left < b.right - 1 &&
          a.right > b.left + 1 &&
          a.top < b.bottom - 1 &&
          a.bottom > b.top + 1;
        return {
          viewport: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
          labelValueOverlap: labels.some((label, i) =>
            rects(label).some((a) =>
              rects(values[i]).some((b) => overlaps(a, b)),
            ),
          ),
          stacked:
            values[0].getBoundingClientRect().top >=
            labels[0].getBoundingClientRect().bottom - 1,
          wrapsInside: [values[0], hash].every((element) =>
            rects(element).every(within),
          ),
          copyControl: !!article.querySelector("button"),
          mode: article.querySelector(".eyebrow").textContent,
        };
      });
      assert.equal(layout.viewport, width);
      assert.equal(
        layout.scrollWidth,
        layout.clientWidth,
        record.mode + " overflow",
      );
      assert.equal(layout.labelValueOverlap, false);
      assert.equal(layout.stacked, width < 640);
      assert.ok(layout.wrapsInside && layout.copyControl);
      assert.match(
        layout.mode,
        record.mode === "testnet" ? /Testnet/i : /Simulated/i,
      );
      results.push({ mode: record.mode, width });
    }
  }
  await use(actual);
  for (const [path, selector] of [
    ["/account", "#progress"],
    [course, ".course-details"],
    [course + "/learn/preparation", "#completion"],
    [course + "/preview", "#completion"],
  ]) {
    await navigate(path, selector);
    assert.ok(
      await page(
        () =>
          !Array.from(document.querySelectorAll("button")).some((el) =>
            /Mark .*complete/i.test(el.textContent),
          ),
      ),
    );
  }
  console.log(
    JSON.stringify({ receiptLayouts: results, progressControlsAbsent: 4 }),
  );
} finally {
  ws?.close();
  browser.kill();
}
