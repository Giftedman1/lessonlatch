import { readFileSync, statfsSync, statSync, writeFileSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { boundedJson, createGateway } from "./gateway.mjs";

function start() {
  process.umask(0o077);
  const {
    LL_FNN_ROLE: role,
    LL_FNN_RPC_TOKEN: token,
    LL_FNN_IDENTITY: identity,
    LL_FNN_P2P_LISTEN: p2p = "/ip4/0.0.0.0/tcp/8228",
  } = process.env;
  if (
    !["payer", "merchant"].includes(role) ||
    !/^[0-9a-f]{64}$/.test(token ?? "") ||
    !/^0[23][0-9a-f]{64}$/.test(identity ?? "") ||
    !["/ip4/0.0.0.0/tcp/8228", "/ip6/::/tcp/8228"].includes(p2p)
  )
    throw new Error("settings");
  const state = "/state";
  if (statSync(state).dev === statSync("/").dev)
    throw new Error("volume missing");
  const password = process.env.LL_FNN_KEY_PASSWORD ?? "";
  if (
    !/^[0-9a-f]{64}$/.test(password) ||
    !statSync(state + "/ckb/key").isFile()
  )
    throw new Error("identity missing");
  const config = "/tmp/lessonlatch-pudge.yml";
  writeFileSync(
    config,
    readFileSync("/app/testnet.yml", "utf8").replace(
      "/ip4/0.0.0.0/tcp/8228",
      p2p,
    ),
    { mode: 0o600 },
  );
  const fnn = spawn("/usr/local/bin/fnn", ["-d", state, "-c", config], {
    env: {
      PATH: "/usr/local/bin:/usr/bin:/bin",
      FIBER_SECRET_KEY_PASSWORD: password,
    },
    stdio: "ignore",
  });
  const server = createGateway({
    role,
    token,
    identity,
    volumeUsage() {
      const fs = statfsSync(state);
      if (fs.blocks * fs.bsize <= 1_000_000_000)
        return (fs.blocks - fs.bfree) * fs.bsize;
      // Docker named volumes can share a filesystem. Count this directory only.
      const output = execFileSync("/usr/bin/du", ["-sb", state], {
        encoding: "utf8",
        timeout: 1000,
        maxBuffer: 4096,
      });
      return Number(output.split(/\s/)[0]);
    },
    async call(payload) {
      const response = await fetch("http://127.0.0.1:8227", {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) throw new Error("upstream");
      return boundedJson(response.body, 512 * 1024);
    },
  });
  let stopping = false;
  function stop() {
    stopping = true;
    server.close();
    fnn.kill("SIGTERM");
  }
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  fnn.once("error", () => {
    process.exitCode = 1;
    server.close();
  });
  fnn.once("exit", (code) => {
    server.close();
    if (!stopping || code !== 0) {
      console.error("Fiber process stopped.");
      process.exitCode = 1;
    }
  });
  server.once("error", () => {
    process.exitCode = 1;
    stop();
  });
  server.listen(8230, "::");
}
try {
  start();
} catch {
  console.error("Fiber startup configuration failed.");
  process.exitCode = 1;
}
