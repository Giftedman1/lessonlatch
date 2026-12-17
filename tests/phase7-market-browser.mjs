import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

const namespace = "ll-market-browser-" + randomUUID().slice(0, 12);
const names = Object.fromEntries(
  ["db", "auth", "store", "rest"].map((role) => [role, namespace + "-" + role]),
);
const secret = randomBytes(40).toString("hex"),
  pass = randomBytes(20).toString("hex");
const api = "http://127.0.0.1:54321",
  app = "http://127.0.0.1:33923";
const targets = new Map();
const edge =
  process.env.LESSONLATCH_BROWSER_EXE ??
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const appState = {};
const educator = "phase7-writer@example.com",
  admin = "phase7-admin@example.com";
const password = "Browser-fixture-2026-password";
let browser,
  web,
  dir,
  socket,
  stage = "fixture setup";
function docker(args, { input, extra = {}, tolerate = false } = {}) {
  const r = spawnSync(
    process.env.LESSONLATCH_DOCKER_EXE ?? "docker.exe",
    args,
    {
      input,
      encoding: "utf8",
      env: { ...process.env, ...extra },
      timeout: 35000,
    },
  );
  if (!tolerate && r.status !== 0)
    throw Error(
      "Docker fixture operation failed: " +
        args.slice(0, 2).join(" ") +
        (args.includes("psql")
          ? " " +
            (r.stderr ?? "").split("\n").find((x) => x.startsWith("ERROR:"))
          : ""),
    );
  return r.status === 0 ? r.stdout.trim() : null;
}
function jwt(role) {
  const encode = (object) =>
    Buffer.from(JSON.stringify(object)).toString("base64url");
  const body =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({ role, exp: Math.floor(Date.now() / 1000) + 1800 });
  return (
    body + "." + createHmac("sha256", secret).update(body).digest("base64url")
  );
}
function sql(input) {
  return docker(
    [
      "exec",
      "-i",
      names.db,
      "psql",
      "-X",
      "-q",
      "-1",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "supabase_admin",
      "-d",
      "postgres",
    ],
    { input },
  );
}
const service = jwt("service_role"),
  anon = jwt("anon");
async function until(fn, label, max = 45) {
  for (let i = 0; i < max; i++) {
    try {
      const value = await fn();
      if (value) return value;
    } catch {}
    await pause(500);
  }
  throw Error(label);
}
function container(role, image, port, extra) {
  docker(
    [
      "run",
      "--rm",
      "-d",
      "--pull",
      "never",
      "--network",
      namespace,
      "--name",
      names[role],
      ...(port ? ["-p", "127.0.0.1::" + port] : []),
      ...Object.keys(extra).flatMap((key) => ["-e", key]),
      image,
    ],
    { extra },
  );
  if (port) {
    const binding = docker(["port", names[role], port + "/tcp"]);
    assert.match(binding, /^127\.0\.0\.1:\d+$/);
    targets.set(role, "http://" + binding);
  }
}
const gateway = createServer(async (req, res) => {
  if (req.headers.origin === app) {
    res.setHeader("Access-Control-Allow-Origin", app);
    res.setHeader("Vary", "Origin");
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT");
      res.setHeader(
        "Access-Control-Allow-Headers",
        req.headers["access-control-request-headers"] ?? "",
      );
      res.writeHead(204).end();
      return;
    }
  }
  const match = /^\/(auth|rest|storage)\/v1(\/.*)$/.exec(req.url ?? "");
  const target =
    match && targets.get(match[1] === "storage" ? "store" : match[1]);
  if (!target) {
    res.writeHead(404).end();
    return;
  }
  try {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers))
      if (typeof value === "string" && !["host", "connection"].includes(name))
        headers.set(name, value);
    const body = [];
    if (!["GET", "HEAD"].includes(req.method))
      for await (const chunk of req) body.push(chunk);
    const upstream = await fetch(target + match[2], {
      method: req.method,
      headers,
      redirect: "manual",
      body: body.length ? Buffer.concat(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    const out = Object.fromEntries(upstream.headers.entries());
    delete out["content-encoding"];
    delete out["content-length"];
    delete out["transfer-encoding"];
    if (req.headers.origin === app) out["access-control-allow-origin"] = app;
    res.writeHead(upstream.status, out);
    res.end(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.writeHead(502).end();
  }
});
try {
  await new Promise((yes, no) => {
    gateway.once("error", no);
    gateway.listen(54321, "127.0.0.1", yes);
  });
  docker(["network", "create", namespace]);
  container("db", "public.ecr.aws/supabase/postgres:17.11.0.011", null, {
    POSTGRES_HOST_AUTH_METHOD: "trust",
  });
  await until(
    () =>
      docker(["inspect", "--format", "{{.State.Health.Status}}", names.db], {
        tolerate: true,
      }) === "healthy",
    "PostgreSQL readiness",
  );
  for (const role of [
    "supabase_auth_admin",
    "supabase_storage_admin",
    "authenticator",
  ])
    sql("alter role " + role + " password '" + pass + "';");
  const uri = (role) =>
    "postgres://" +
    role +
    ":" +
    pass +
    "@" +
    names.db +
    ":5432/postgres?sslmode=disable";
  container("auth", "public.ecr.aws/supabase/gotrue:v2.197.0", 9999, {
    GOTRUE_API_HOST: "0.0.0.0",
    GOTRUE_API_PORT: "9999",
    API_EXTERNAL_URL: api + "/auth/v1",
    GOTRUE_DB_DRIVER: "postgres",
    GOTRUE_DB_DATABASE_URL: uri("supabase_auth_admin"),
    GOTRUE_SITE_URL: app,
    GOTRUE_JWT_SECRET: secret,
    GOTRUE_JWT_AUD: "authenticated",
    GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated",
    GOTRUE_MAILER_AUTOCONFIRM: "true",
    GOTRUE_EXTERNAL_EMAIL_ENABLED: "true",
  });
  container("store", "public.ecr.aws/supabase/storage-api:v1.88.0", 5000, {
    ANON_KEY: anon,
    SERVICE_KEY: service,
    AUTH_JWT_SECRET: secret,
    PGRST_JWT_SECRET: secret,
    DATABASE_URL: uri("supabase_storage_admin"),
    STORAGE_BACKEND: "file",
    FILE_STORAGE_BACKEND_PATH: "/var/lib/storage",
    GLOBAL_S3_BUCKET: "market-fixture",
    TENANT_ID: "local",
    REGION: "local",
    STORAGE_PUBLIC_URL: api,
    FILE_SIZE_LIMIT: "512000",
    ENABLE_IMAGE_TRANSFORMATION: "false",
  });
  for (const [role, path] of [
    ["auth", "/health"],
    ["store", "/status"],
  ])
    await until(
      async () =>
        (
          await fetch(targets.get(role) + path, {
            signal: AbortSignal.timeout(1500),
          })
        ).ok,
      role + " readiness",
    );
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    sql(await readFile("supabase/migrations/" + file, "utf8"));
  for (const file of (await readdir("supabase/proposed"))
    .filter((f) => /^2026121200(?:1[6-9]|2[0-35])_/.test(f))
    .sort())
    sql(await readFile("supabase/proposed/" + file, "utf8"));
  container("rest", "public.ecr.aws/supabase/postgrest:v16.5", 3000, {
    PGRST_DB_URI: uri("authenticator"),
    PGRST_DB_SCHEMAS: "public",
    PGRST_DB_ANON_ROLE: "anon",
    PGRST_JWT_SECRET: secret,
  });
  await until(
    async () =>
      (
        await fetch(api + "/rest/v1/rpc/demo_catalog", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + anon,
            "Content-Type": "application/json",
          },
          body: "{}",
        })
      ).ok,
    "PostgREST readiness",
  );
  web = spawn(
    process.execPath,
    [
      "../../node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "33923",
    ],
    {
      cwd: "apps/web",
      stdio: "ignore",
      windowsHide: true,
      env: {
        ...process.env,
        NEXT_PUBLIC_SUPABASE_URL: api,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: anon,
        LESSONLATCH_PUBLIC_AUTH: "1",
        LESSONLATCH_PUBLIC_AUTH_PROJECT: "local",
        LESSONLATCH_MARKETPLACE: "1",
        LESSONLATCH_AUTH_EMAIL_WORKFLOWS: "0",
        LESSONLATCH_DATABASE_URL: "",
        LESSONLATCH_HOSTED_READ_ONLY: "0",
        LESSONLATCH_SIMULATION_ENABLED: "0",
        LESSONLATCH_PUDGE_EXECUTE: "0",
        LESSONLATCH_PUDGE_ADMISSION: "0",
      },
    },
  );
  await until(
    async () => (await fetch(app + "/register")).ok,
    "local Next.js readiness",
  );
  const httpRegistration = await (
    await fetch(app + "/register?as=educator")
  ).text();
  assert.ok(
    httpRegistration.includes("Register as an educator"),
    "Local HTTP registration opt-in failed",
  );
  const httpSignIn = await (await fetch(app + "/sign-in")).text();
  assert.ok(
    httpSignIn.includes(api) && httpSignIn.includes(anon),
    "Sign-in is not bound to the disposable API",
  );
  assert.equal(
    /(?:jrnwogugiyeofmuzmwtx|ngkowcpbshepxeyvoajs)[.]supabase[.]co/.test(
      httpSignIn,
    ),
    false,
  );
  assert.ok(existsSync(edge));
  dir = await mkdtemp(join(tmpdir(), "ll-market-edge-"));
  browser = spawn(
    edge,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-proxy-server",
      "--disable-background-networking",
      "--no-first-run",
      "--remote-debugging-port=0",
      "--user-data-dir=" + dir,
      "about:blank",
    ],
    { stdio: "ignore", windowsHide: true },
  );
  const port = await until(
    async () =>
      Number(
        (await readFile(join(dir, "DevToolsActivePort"), "utf8")).split(
          "\n",
        )[0],
      ),
    "Edge readiness",
  );
  const tabs = await (
    await fetch("http://127.0.0.1:" + port + "/json/list")
  ).json();
  const tab =
    tabs.find((t) => t.type === "page" && t.url === "about:blank") ??
    tabs.find((t) => t.type === "page");
  assert.ok(tab?.webSocketDebuggerUrl);
  socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((yes, no) => {
    socket.addEventListener("open", yes, { once: true });
    socket.addEventListener("error", no, { once: true });
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data),
      waiter = pending.get(message.id);
    if (waiter) {
      pending.delete(message.id);
      if (message.error) waiter.no(Error(message.error.message));
      else waiter.yes(message.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((yes, no) => {
      pending.set(++id, { yes, no });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const js = async (fn, ...args) => {
    const result = await send("Runtime.evaluate", {
      expression: "(" + fn + ")(..." + JSON.stringify(args) + ")",
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) throw Error("Browser operation failed");
    return result.result.value;
  };
  const text = async (value) =>
    until(
      () => js((x) => document.body.innerText.includes(x), value),
      "Page text missing: " + value,
    );
  const nav = async (path, heading) => {
    const result = await send("Page.navigate", { url: app + path });
    if (result.errorText)
      throw Error("Local navigation failed: " + result.errorText);
    try {
      await text(heading);
    } catch (error) {
      const actual = await js(() => ({
        path: location.pathname,
        heading: document.querySelector("h1")?.textContent,
        invitation: document.body.innerText.includes("issued by invitation"),
      })).catch(() => null);
      throw Error(error.message + " " + JSON.stringify(actual));
    }
  };
  const button = async (value) =>
    js((x) => {
      const b = [...document.querySelectorAll("button")].find(
        (el) => el.textContent.trim() === x,
      );
      if (!b) throw Error("Missing button");
      b.click();
    }, value);
  const field = async (name, value, index = 0) =>
    js(
      (name, value, index) => {
        const byLabel = [...document.querySelectorAll("label")]
          .filter((l) => l.textContent.trim().startsWith(name))
          .map((l) => l.control || l.querySelector("input,textarea,select"));
        const el = byLabel[index] || document.getElementsByName(name)[index];
        if (!el) throw Error("Missing field");
        const proto =
          el.tagName === "TEXTAREA"
            ? HTMLTextAreaElement.prototype
            : el.tagName === "SELECT"
              ? HTMLSelectElement.prototype
              : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      },
      name,
      value,
      index,
    );
  const noBrowserSession = () => send("Network.clearBrowserCookies");
  async function signup(email, asEducator) {
    await nav(
      "/register" + (asEducator ? "?as=educator" : ""),
      asEducator ? "Register as an educator" : "Create your learner account",
    );
    await field("Email", email);
    await field("Password", password);
    await button("Create account");
    await text(asEducator ? "Create your educator profile" : "My learning");
  }
  async function signIn(email, path) {
    await nav(
      path,
      path.includes("%2Feducator")
        ? "Educator sign-in"
        : path.includes("%2Fadmin")
          ? "Administrator sign-in"
          : "Welcome back",
    );
    await field("Email", email);
    await field("Password", password);
    await button("Sign in");
    await until(async () => {
      const state = await js(() => ({
        page: location.pathname,
        error: document.querySelector("#auth-error")?.textContent?.trim(),
      }));
      return !state.page.startsWith("/sign-in") || state.error ? state : null;
    }, "Sign-in response missing").then((state) => {
      if (state.error) throw Error(state.error);
    });
  }
  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 800,
    deviceScaleFactor: 1,
    mobile: true,
  });
  stage = "public educator signup";
  await signup(educator, true);
  assert.equal(await js(() => location.pathname), "/educator/onboarding");
  await field("Display name", "Browser Writer");
  await button("Create educator profile");
  await text("Manage courses");
  assert.equal(
    await js(() =>
      [...document.querySelectorAll(".desktop-nav a")].some((link) =>
        link.textContent.includes("Educator dashboard · Browser Writer"),
      ),
    ),
    true,
  );
  stage = "authoring";
  await nav("/educator/courses?view=profile", "My profile");
  assert.equal(
    await js(() => {
      const field = document.querySelector("textarea");
      const style = getComputedStyle(field);
      return (
        style.borderTopStyle === "solid" &&
        field.getBoundingClientRect().height >= 100
      );
    }),
    true,
  );
  await field("Biography", "Independent writing teacher.");
  await field("Areas of expertise", "Writing");
  await button("Save profile");
  await text("Changes saved.");
  await nav("/educator/courses", "Manage courses");
  await button("Create course draft");
  await text("Untitled draft");
  const draft = await js(() => location.pathname);
  assert.match(draft, /\/educator\/courses\/[a-f0-9-]+$/);
  await field("Title", "Browser workshop");
  assert.equal(
    await js(
      () =>
        [...document.querySelectorAll("input")].find(
          (input) => input.placeholder === "example-course",
        )?.value,
    ),
    "browser-workshop",
  );
  await field("Course URL slug", "browser-writing");
  await field("Description", "Learn to draft a convincing short scene.");
  await field("Category", "Creative writing");
  await field("Learning objectives", "Build and revise a short scene.");
  await button("Add checkpoint");
  await text("Checkpoint 1");
  await button("Add checkpoint");
  await text("Checkpoint 2");
  for (let i = 0; i < 2; i++) {
    await field("Checkpoint title", i ? "First draft" : "Free opening", i);
    await field("Checkpoint summary", "A useful exercise", i);
    await field("Lesson title", i ? "Scene exercise" : "Welcome", i);
    await field(
      "Lesson content",
      i ? "PRIVATE BROWSER LESSON" : "Public browser lesson",
      i,
    );
  }
  await field("Reference price", "200");
  await field("Sponsored Testnet price", "2000000");
  await button("Save draft");
  await until(
    () => js(() => document.body.innerText.includes("Revision 2")),
    "Draft save",
  );
  stage = "private upload";
  const png =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/YioAAAAASUVORK5CYII=";
  async function upload(name, mime, b64) {
    await js(
      (name, mime, b64) => {
        const file = document.querySelector("input[type=file]");
        const transfer = new DataTransfer();
        transfer.items.add(
          new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, {
            type: mime,
          }),
        );
        file.files = transfer.files;
      },
      name,
      mime,
      b64,
    );
    await button("Upload resource");
    await text(name);
  }
  await upload("cover.png", "image/png", png);
  await js(() => {
    const s = document.querySelector("select[name=slot]");
    s.selectedIndex = 2;
  });
  await upload(
    "exercise.txt",
    "text/plain",
    Buffer.from("Private fixture resource").toString("base64"),
  );
  await js(() => {
    document.querySelector("select[name=slot]").selectedIndex = 1;
  });
  await upload(
    "preview.txt",
    "text/plain",
    Buffer.from("Published preview fixture").toString("base64"),
  );
  const resource = await js(
    () =>
      [...document.querySelectorAll("a")].find(
        (a) => a.textContent === "exercise.txt",
      ).pathname,
  );
  appState.resource = resource;

  const storageBucket = "lessonlatch-marketplace";
  async function passwordToken(email) {
    const response = await fetch(api + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { apikey: anon, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(response.status, 200, "Disposable Auth password grant");
    return (await response.json()).access_token;
  }
  function storageCall(path, token, method = "GET", body, headers = {}) {
    return fetch(api + "/storage/v1/" + path, {
      method,
      headers: { apikey: anon, Authorization: "Bearer " + token, ...headers },
      body,
    });
  }
  function download(key, token) {
    return storageCall(
      "object/authenticated/" + storageBucket + "/" + key,
      token,
    );
  }
  async function denied(response, label) {
    const result = await response;
    assert.ok(
      result.status >= 400 && result.status < 500,
      label + " " + result.status,
    );
  }
  function storageKey(filename) {
    const key = sql(
      "select object_key from lessonlatch.market_files where name='" +
        filename +
        "';",
    );
    const path = key.match(
      /^\s*([a-f0-9-]+\/[a-f0-9-]+\/[a-f0-9-]+\.(?:txt|png))\s*$/m,
    )?.[1];
    assert.ok(path, "Fixture object key exists");
    return path;
  }
  function metadata(key, token) {
    return storageCall(
      "object/info/authenticated/" + storageBucket + "/" + key,
      token,
    );
  }

  const ownerToken = await passwordToken(educator);
  const paidKey = storageKey("exercise.txt");
  const coverKey = storageKey("cover.png");
  const previewKey = storageKey("preview.txt");
  await denied(
    metadata(paidKey, ownerToken),
    "Reproduce live metadata failure with migration 023",
  );
  sql(
    await readFile(
      "supabase/proposed/202612120024_marketplace_storage_metadata_preflight.sql",
      "utf8",
    ),
  );
  assert.equal((await metadata(paidKey, ownerToken)).status, 200);
  await denied(metadata(paidKey, anon), "Anonymous metadata preflight");
  const objectPath = "object/" + storageBucket + "/";
  assert.equal(
    await (await download(paidKey, ownerToken)).text(),
    "Private fixture resource",
  );
  await denied(download(paidKey, anon), "Anonymous draft read");
  await denied(download(coverKey, anon), "Anonymous draft cover");
  await denied(
    storageCall(objectPath + paidKey, ownerToken, "PUT", "replace", {
      "Content-Type": "text/plain",
    }),
    "Educator overwrite",
  );
  await denied(
    storageCall(
      "object/sign/" + storageBucket + "/" + paidKey,
      ownerToken,
      "POST",
      JSON.stringify({ expiresIn: 3600 }),
      { "Content-Type": "application/json" },
    ),
    "Owner signed download",
  );
  const forgedKey = paidKey.replace(
    /\/[a-f0-9-]+\/([^/]+)$/,
    "/" + randomUUID() + "/$1",
  );
  await denied(
    storageCall(objectPath + forgedKey, ownerToken, "POST", "unapproved", {
      "Content-Type": "text/plain",
    }),
    "Unpermitted upload by owner",
  );
  const listed = await storageCall(
    "object/list/" + storageBucket,
    ownerToken,
    "POST",
    JSON.stringify({ prefix: draft.split("/").at(-1), limit: 100 }),
    { "Content-Type": "application/json" },
  );
  assert.equal(listed.status, 200);
  assert.deepEqual(
    await listed.json(),
    [],
    "Direct enumeration leaked objects",
  );

  const draftId = draft.split("/").at(-1);
  const permitResponse = await fetch(
    api + "/rest/v1/rpc/market_prepare_upload",
    {
      method: "POST",
      headers: {
        apikey: anon,
        Authorization: "Bearer " + ownerToken,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        draft: draftId,
        expected: 5,
        file: randomUUID(),
        slot: "cover",
        filename: "reserved.png",
        mime: "image/png",
        size: 68,
        checksum: "d".repeat(64),
      }),
    },
  );
  assert.equal(permitResponse.status, 200, "Exact draft upload permit");
  const pendingKey = await permitResponse.json();
  await denied(
    storageCall(
      "object/upload/sign/" + storageBucket + "/" + pendingKey,
      ownerToken,
      "POST",
      "{}",
      {
        "Content-Type": "application/json",
      },
    ),
    "Even a valid upload permit cannot mint a signed upload URL",
  );
  await denied(
    storageCall(
      objectPath + pendingKey.replace(draftId + "/", draftId + "/%2e%2e%2f"),
      ownerToken,
      "POST",
      Buffer.from(png, "base64"),
      { "Content-Type": "image/png" },
    ),
    "Encoded traversal cannot use the draft upload permit",
  );
  const other = "phase7-other-educator@example.com";
  const otherSignup = await fetch(api + "/auth/v1/signup", {
    method: "POST",
    headers: { apikey: anon, "Content-Type": "application/json" },
    body: JSON.stringify({ email: other, password }),
  });
  assert.equal(otherSignup.status, 200);
  sql(
    "insert into lessonlatch.educators(auth_user_id,name) select id,'Other educator' from auth.users where email='" +
      other +
      "';",
  );
  const otherToken = await passwordToken(other);
  await denied(
    storageCall(
      objectPath + pendingKey,
      otherToken,
      "POST",
      Buffer.from(png, "base64"),
      { "Content-Type": "image/png" },
    ),
    "Another educator cannot upload to a copied permit path",
  );
  await button("Submit saved revision for review");
  await text("submitted");
  stage = "administrator publication";
  await noBrowserSession();
  await signup(admin, false);
  sql(
    "insert into lessonlatch.market_admins select id from auth.users where email='phase7-admin@example.com';",
  );
  await noBrowserSession();
  await signIn(admin, "/sign-in?next=%2Fadmin");
  await text("Marketplace administration");
  await nav("/admin", "Marketplace administration");
  await text("Browser workshop");
  await nav(draft + "?preview=1", "PRIVATE BROWSER LESSON");
  assert.equal(
    await (await download(paidKey, await passwordToken(admin))).text(),
    "Private fixture resource",
  );
  await nav("/admin", "Marketplace administration");
  await field("Reason or feedback", "Checked curriculum, cover and price.");
  await button("Approve and publish");
  await text("Action recorded.");
  stage = "anonymous published access";
  await noBrowserSession();
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await nav("/catalogue", "Browser workshop");
  await nav(
    "/courses/browser-writing",
    "Sponsored Testnet checkout is currently unavailable.",
  );
  await nav("/courses/browser-writing/preview", "Public browser lesson");
  assert.equal(
    await js(() => document.body.innerText.includes("PRIVATE BROWSER LESSON")),
    false,
  );
  assert.equal((await fetch(app + appState.resource)).status, 404);
  assert.equal(
    await (await download(previewKey, anon)).text(),
    "Published preview fixture",
  );
  assert.equal((await download(coverKey, anon)).status, 200);
  assert.equal((await metadata(previewKey, anon)).status, 200);
  await denied(
    download(paidKey, anon),
    "Anonymous private download after publication",
  );
  assert.equal((await fetch(app + "/auth/recovery")).status, 404);
  await nav("/support", "LessonLatch support");
  await text("Automated email recovery is currently unavailable.");
  stage = "authored progress and fixed-price checkout";
  const learner = "phase7-progress@example.com";
  await signup(learner, false);
  assert.equal(await js(() => location.pathname), "/account");
  assert.equal(
    await js(() =>
      Boolean(document.querySelector(".desktop-nav a[href*=educator]")),
    ),
    false,
  );
  await js(() => {
    window.lessonlatchDocumentMarker = true;
    document.querySelector(".desktop-nav a[href='/catalogue']").click();
  });
  await text("Explore courses");
  assert.equal(await js(() => window.lessonlatchDocumentMarker), undefined);
  await nav("/account", "My learning");
  await nav("/courses/browser-writing/preview", "Public browser lesson");
  await button("Mark lesson complete");
  try {
    await text("Lesson completed");
  } catch (cause) {
    const saved = sql(
      "select exists(select from lessonlatch.lesson_progress where lesson='lesson-1' and completed)",
    );
    const current = await js(() => location.pathname + location.search);
    throw Error("Progress render failed: " + current + " saved=" + saved, {
      cause,
    });
  }
  await noBrowserSession();
  await signIn(learner, "/sign-in");
  await nav("/account", "Resume learning");
  assert.equal(
    await js(
      () =>
        document.querySelector(
          'a[href="/courses/browser-writing/preview#lesson-1"]',
        ) !== null,
    ),
    true,
  );
  sql(`
    insert into lessonlatch.programs(name,mode,checkout_enabled,genesis,payer_identity,merchant_identity,channel_id)
      values ('Marketplace sponsored Pudge','pudge',true,'0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606',
        'fixture-payer','fixture-merchant','fixture-channel');
    update lessonlatch.market_control set payment_open=true,program_id=(select id from lessonlatch.programs where name='Marketplace sponsored Pudge');
  `);
  await nav(
    "/courses/browser-writing",
    "Sponsored Testnet checkout is currently unavailable.",
  );
  sql(`
    insert into lessonlatch.workers(id,program_id,enabled)
      select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',program_id,true from lessonlatch.market_control;
    insert into lessonlatch.market_worker_readiness values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',clock_timestamp(),10000000000);
  `);
  await nav("/courses/browser-writing", "Buy checkpoint");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 800,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await button("Buy checkpoint");
  await text("This confirmation applies only to the purchase shown.");
  for (const width of [390, 1440]) {
    await send("Emulation.setDeviceMetricsOverride", {
      width,
      height: 900,
      deviceScaleFactor: 1,
      mobile: width === 390,
    });
    assert.equal(
      await js(() => {
        const dialog = document.querySelector("dialog[open]");
        if (!dialog) return false;
        const bounds = dialog.getBoundingClientRect();
        return (
          bounds.left >= 0 &&
          bounds.right <= window.innerWidth &&
          dialog.scrollWidth <= dialog.clientWidth &&
          !dialog.querySelector('input[type="checkbox"]')
        );
      }),
      true,
      "Purchase-only dialog fits at " + width + "px",
    );
  }
  const disabled = (label) =>
    js(
      (label) =>
        [...document.querySelectorAll("dialog button")].find(
          (el) => el.textContent.trim() === label && el.closest("dialog").open,
        )?.disabled,
      label,
    );
  assert.equal(await disabled("Save budget and refresh quote"), undefined);
  assert.equal(await disabled("Confirm Testnet purchase"), false);
  assert.match(
    sql(
      "select case when not exists(select from lessonlatch.intents) and not exists(select from lessonlatch.budgets) then 'no_order' else 'unexpected_order' end;",
    ),
    /no_order/,
  );

  stage = "Storage authorization and retention";
  const learnerToken = await passwordToken(learner);
  const adminToken = await passwordToken(admin);
  await denied(
    storageCall(
      objectPath + pendingKey,
      ownerToken,
      "POST",
      Buffer.from(png, "base64"),
      { "Content-Type": "image/png" },
    ),
    "Submitted draft cannot consume a stale permit",
  );
  for (const [token, label] of [
    [anon, "anonymous"],
    [otherToken, "other educator"],
    [adminToken, "admin after review"],
    [learnerToken, "unentitled learner"],
  ]) {
    await denied(download(paidKey, token), label + " protected download");
    await denied(metadata(paidKey, token), label + " protected metadata");
    await denied(
      storageCall(objectPath + forgedKey, token, "POST", "unapproved", {
        "Content-Type": "text/plain",
      }),
      label + " unauthorized upload",
    );
  }
  // Seed only the disposable fixture after the no-order UI assertion.
  sql(
    "do $$ declare c uuid; k uuid; l uuid; p uuid; q uuid; v uuid; i uuid; begin " +
      "select id into c from lessonlatch.courses where slug='browser-writing'; " +
      "select id into k from lessonlatch.checkpoints where course_id=c and not is_preview; " +
      "select id into l from auth.users where email='phase7-progress@example.com'; " +
      "select program_id into p from lessonlatch.market_control; " +
      "select id into v from lessonlatch.price_versions where course_id=c; " +
      "select id into q from lessonlatch.quotes where learner_id=l and course_id=c order by expires_at desc limit 1; " +
      "insert into lessonlatch.budgets(learner_id,program_id,limit_shannons,authorized_at) " +
      "values(l,p,15000000,clock_timestamp()); " +
      "insert into lessonlatch.intents(quote_id,learner_id,program_id,course_id,idempotency_key,status) " +
      "values(q,l,p,c,'storage-only-fixture','fulfilled') returning id into i; " +
      "insert into lessonlatch.receipts(intent_id,learner_id,course_id,educator_id,price_version_id,genesis,payment_hash,merchant_identity,reference_cents,principal,commission_cents,commission_shannons,payer_fee) " +
      "select i,l,c,educator_id,v,'storage-fixture','0x'||repeat('c',64),'fixture-merchant',200,2000000,24,240000,0 from lessonlatch.courses where id=c; " +
      "insert into lessonlatch.entitlements(learner_id,checkpoint_id,course_id,receipt_id) values(l,k,c,i); " +
      "update lessonlatch.market_control set payment_open=false; " +
      "update lessonlatch.courses set published=false where id=c; end $$;",
  );
  assert.equal(
    await (await download(paidKey, learnerToken)).text(),
    "Private fixture resource",
  );
  await denied(download(previewKey, anon), "Delisted public preview");
  await denied(
    storageCall(
      "object/sign/" + storageBucket + "/" + paidKey,
      learnerToken,
      "POST",
      JSON.stringify({ expiresIn: 3600 }),
      { "Content-Type": "application/json" },
    ),
    "Entitled user cannot mint a bearer URL",
  );
  const deleteResponse = await storageCall(
    "object/" + storageBucket,
    ownerToken,
    "DELETE",
    JSON.stringify({ prefixes: [paidKey] }),
    { "Content-Type": "application/json" },
  );
  if (deleteResponse.ok) assert.deepEqual(await deleteResponse.json(), []);
  assert.equal(
    await (await download(paidKey, learnerToken)).text(),
    "Private fixture resource",
  );
  assert.equal(
    await js(async (route) => (await fetch(route)).text(), resource),
    "Private fixture resource",
  );
  sql(
    "update lessonlatch.learner_profiles set suspended_at=now() where auth_user_id=(select id from auth.users where email='phase7-progress@example.com');",
  );
  await denied(
    download(paidKey, learnerToken),
    "Suspended learner with existing JWT",
  );
  console.log(
    "Edge browser marketplace passed at 390px and 1440px using disposable Auth, Database and Storage.",
  );
} catch (e) {
  console.error("Browser acceptance failed during " + stage + ": " + e.message);
  process.exitCode = 1;
} finally {
  socket?.close();
  browser?.kill();
  web?.kill();
  gateway.close();
  gateway.closeAllConnections();
  for (const name of Object.values(names).reverse())
    docker(["stop", name], { tolerate: true });
  docker(["network", "rm", namespace], { tolerate: true });
  if (
    dir &&
    /^ll-market-edge-[a-zA-Z0-9]+$/.test(
      relative(resolve(tmpdir()), resolve(dir)),
    )
  )
    await rm(resolve(dir), {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 500,
    }).catch(() => undefined);
}
process.exit(process.exitCode ?? 0);
