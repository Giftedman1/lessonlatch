import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, unlink, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { SimulatedFiber } from "@lessonlatch/fiber";

test(
  "connected simulator process can be stopped after send and replaced by a read-only observer",
  { timeout: 20000 },
  async () => {
    const root = resolve(tmpdir());
    const sandbox = await mkdtemp(join(root, "lessonlatch-worker-test-"));
    const journal = join(sandbox, ".env.simulator-state.local");
    const initial = new SimulatedFiber(Date.now);
    const invoice = await initial.issue(3000000n, 600);
    await writeFile(journal, initial.serialize());
    const worker = fileURLToPath(
      new URL("../apps/worker/src/connected.ts", import.meta.url),
    );
    const loader = import.meta.resolve("tsx");
    const jobId = "31000000-0000-4000-8000-000000000001";
    const attemptId = "32000000-0000-4000-8000-000000000001";
    const expiry = () => new Date(Date.now() + 20000).toISOString();
    let generation = 1;
    let grants = 0;
    let claimed = false;
    let lostReport!: () => void;
    let readReport!: () => void;
    const halted = new Promise<void>((resolveHalted) => {
      lostReport = resolveHalted;
    });
    const observations: unknown[] = [];
    const recovered = new Promise<void>((resolveRecovered) => {
      readReport = resolveRecovered;
    });
    const children: ChildProcess[] = [];
    const completed = new Map<ChildProcess, Promise<unknown>>();
    const server = createServer(async (req, res) => {
      try {
        const path = req.url ?? "";
        const chunks = [];
        for await (const item of req) chunks.push(Buffer.from(item));
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        function send(code: number, data?: unknown) {
          res
            .writeHead(code, { "Content-Type": "application/json" })
            .end(data === undefined ? undefined : JSON.stringify(data));
        }
        if (path.endsWith("/heartbeat")) return send(200, { available: true });
        if (path.endsWith("/claim")) {
          if (claimed) return send(204);
          claimed = true;
          const lease = {
            jobId,
            attemptId,
            generation: String(generation),
            expiresAt: expiry(),
            paymentHash: invoice.hash,
          };
          return send(
            200,
            generation === 1
              ? {
                  ...lease,
                  action: "send",
                  amountShannons: "3000000",
                  feeCapShannons: "1000",
                }
              : { ...lease, action: "observe" },
          );
        }
        if (path.endsWith("/actions")) {
          grants++;
          return send(201, {
            jobId,
            attemptId,
            generation: "1",
            action: "send",
            executeBy: expiry(),
          });
        }
        if (path.endsWith("/observations")) {
          if (generation === 1) {
            lostReport();
            return;
          }
          observations.push(body.observation);
          send(200, { recorded: true });
          if (observations.length === 2) readReport();
          return;
        }
        send(404);
      } catch {
        res.writeHead(500).end();
      }
    });

    function launch() {
      const address = server.address();
      assert.ok(address && typeof address !== "string");
      const child = spawn(process.execPath, ["--import", loader, worker], {
        cwd: sandbox,
        windowsHide: true,
        stdio: "ignore",
        env: {
          ...process.env,
          LESSONLATCH_WORKER_LOCAL_SIMULATION: "1",
          LESSONLATCH_WORKER_API_URL: "http://127.0.0.1:" + address.port,
          LESSONLATCH_WORKER_TOKEN: "local-fixture-token",
        },
      });
      children.push(child);
      completed.set(child, once(child, "exit"));
      return child;
    }
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const first = launch();
      await Promise.race([
        halted,
        sleep(6000, undefined, { ref: false }).then(() => {
          throw new Error("First worker did not report");
        }),
      ]);
      // Leave the lock behind to exercise recovery from an abrupt process exit.
      first.kill("SIGKILL");
      await completed.get(first);
      const restored = new SimulatedFiber(
        Date.now,
        0n,
        await readFile(journal, "utf8"),
      );
      assert.equal((await restored.invoice(invoice.hash))?.status, "Paid");
      await unlink(journal + ".lock");
      generation = 2;
      claimed = false;
      launch();
      await Promise.race([
        recovered,
        sleep(6000, undefined, { ref: false }).then(() => {
          throw new Error("Replacement worker did not observe");
        }),
      ]);
      assert.equal(grants, 1);
      assert.match(JSON.stringify(observations[0]), /"status":"Paid"/);
      assert.match(JSON.stringify(observations[1]), /"state":"Success"/);
    } finally {
      for (const child of children) {
        if (child.exitCode === null && child.signalCode === null) child.kill();
      }
      await Promise.allSettled([...completed.values()]);
      server.closeAllConnections();
      server.close();
      if (
        dirname(sandbox) === root &&
        basename(sandbox).startsWith("lessonlatch-worker-test-")
      )
        await rm(sandbox, {
          recursive: true,
          force: true,
          maxRetries: 4,
          retryDelay: 200,
        });
    }
  },
);
