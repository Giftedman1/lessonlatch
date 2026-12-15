import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import {
  emptyFundingWitness,
  verifyFundingProposal,
  verifyFundingSignatures,
} from "../infrastructure/railway/funding-manifest.mjs";

const binary = process.argv[2];
assert.ok(
  binary && resolve(binary) === binary,
  "Supply the absolute reviewed ckb-cli path",
);
const invoke = promisify(execFile);
const scratch = await mkdtemp(join(tmpdir(), "ll-funding-signer-"));
const cliEnv = { ...process.env, CKB_CLI_HOME: scratch };
const calls = [];
const cells = new Map();
const server = createServer(async (request, response) => {
  let content = "";
  for await (const chunk of request) content += chunk;
  const rpc = JSON.parse(content);
  const call = ({ id, method, params }) => {
    calls.push(method);
    const prev = method === "get_live_cell" ? params[0].tx_hash : params?.[0];
    const output = cells.get(prev);
    let result;
    if (method === "get_blockchain_info") {
      result = {
        chain: "ckb_testnet",
        median_time: "0x0",
        epoch: "0x0",
        difficulty: "0x1",
        is_initial_block_download: false,
        alerts: [],
      };
    } else if (method === "get_transaction" && output) {
      result = {
        transaction: {
          hash: prev,
          version: "0x0",
          cell_deps: [],
          header_deps: [],
          inputs: [],
          outputs: [output],
          outputs_data: ["0x"],
          witnesses: [],
        },
        tx_status: {
          status: "committed",
          block_hash: "0x" + "e".repeat(64),
          block_number: "0x1",
          tx_index: "0x0",
          reason: null,
        },
        cycles: null,
        time_added_to_pool: null,
        fee: null,
        min_replace_fee: null,
      };
    } else if (method === "get_live_cell" && output) {
      result = {
        status: "live",
        cell: { output, data: { content: "0x", hash: "0x" + "0".repeat(64) } },
      };
    } else {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: "Fixture denies this RPC" },
      };
    }
    return { jsonrpc: "2.0", id, result };
  };
  response.setHeader("Content-Type", "application/json");
  response.end(JSON.stringify(Array.isArray(rpc) ? rpc.map(call) : call(rpc)));
});
try {
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  const url = "http://127.0.0.1:" + server.address().port;
  async function cli(...args) {
    const { stdout } = await invoke(
      binary,
      [
        "--url",
        url,
        ...args,
        "--local-only",
        "--output-format",
        "json",
        "--no-color",
      ],
      {
        cwd: scratch,
        env: cliEnv,
        timeout: 10000,
        windowsHide: true,
      },
    );
    return JSON.parse(stdout);
  }
  const approval = {
    fundingArgs: "0x" + "3".repeat(40),
    cellDeps: [
      {
        out_point: { tx_hash: "0x" + "d".repeat(64), index: "0x0" },
        dep_type: "dep_group",
      },
    ],
  };
  const roles = ["payer", "merchant"];
  const keys = {};
  const lock = (args) => ({
    code_hash:
      "0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8",
    hash_type: "type",
    args,
  });
  const amount = (value) => "0x" + value.toString(16);
  for (const [index, role] of roles.entries()) {
    const path = join(scratch, role + ".key");
    await writeFile(path, randomBytes(32).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
    keys[role] = path;
    const pub = await cli("util", "key-info", "--privkey-path", path);
    assert.match(pub.lock_arg, /^0x[0-9a-f]{40}$/);
    const previousOutput = {
      tx_hash: "0x" + String(index + 1).repeat(64),
      index: "0x0",
    };
    const confirmedCapacity = amount(1_000_000_000_000n);
    approval[role] = {
      previousOutput,
      confirmedCapacity,
      lockArg: pub.lock_arg,
    };
    cells.set(previousOutput.tx_hash, {
      capacity: confirmedCapacity,
      lock: lock(pub.lock_arg),
      type: null,
    });
  }
  const unsigned = {
    version: "0x0",
    cell_deps: approval.cellDeps,
    header_deps: [],
    inputs: roles.map((role) => ({
      previous_output: approval[role].previousOutput,
      since: "0x0",
    })),
    outputs: [
      {
        capacity: amount(30_000_000_000n),
        lock: {
          code_hash:
            "0x6c67887fe201ee0c7853f1682c0b77c0e6214044c156c7558269390a8afa6d7c",
          hash_type: "type",
          args: approval.fundingArgs,
        },
        type: null,
      },
      {
        capacity: amount(979_999_998_500n),
        lock: lock(approval.payer.lockArg),
        type: null,
      },
      {
        capacity: amount(990_000_000_000n),
        lock: lock(approval.merchant.lockArg),
        type: null,
      },
    ],
    outputs_data: ["0x", "0x", "0x"],
    witnesses: [emptyFundingWitness, emptyFundingWitness],
  };
  const { fee, indexes } = verifyFundingProposal(unsigned, approval);
  const wrongInput = structuredClone(unsigned);
  wrongInput.inputs[0].previous_output.index = "0x1";
  assert.throws(() => verifyFundingProposal(wrongInput, approval));
  const wrongChange = structuredClone(unsigned);
  wrongChange.outputs[1].lock.args = approval.fundingArgs;
  assert.throws(() => verifyFundingProposal(wrongChange, approval));
  const wrongDeps = structuredClone(unsigned);
  wrongDeps.cell_deps[0].out_point.index = "0x1";
  assert.throws(() => verifyFundingProposal(wrongDeps, approval));
  const extraField = { ...unsigned, unreviewed: true };
  assert.throws(() => verifyFundingProposal(extraField, approval));
  const excessiveFee = structuredClone(unsigned);
  excessiveFee.outputs[1].capacity = amount(979_999_997_999n);
  assert.throws(() => verifyFundingProposal(excessiveFee, approval));
  const manifest = join(scratch, "unsigned.json");
  const source = {
    transaction: unsigned,
    multisig_configs: {},
    signatures: {},
  };
  await writeFile(manifest, JSON.stringify(source), { flag: "wx" });
  const signed = structuredClone(unsigned);
  const receipts = {};
  for (const role of roles) {
    const items = await cli(
      "tx",
      "sign-inputs",
      "--tx-file",
      manifest,
      "--privkey-path",
      keys[role],
    );
    assert.equal(items.length, 1);
    receipts[role] = items[0];
    signed.witnesses[indexes[role]] =
      emptyFundingWitness.slice(0, -130) + items[0].signature.slice(2);
    assert.deepEqual(JSON.parse(await readFile(manifest, "utf8")), source);
  }
  verifyFundingSignatures(unsigned, signed, approval, receipts);
  const swapped = structuredClone(signed);
  swapped.witnesses.reverse();
  assert.throws(() =>
    verifyFundingSignatures(unsigned, swapped, approval, receipts),
  );
  assert.equal(fee, 1500n);
  assert.ok(
    calls.length > 0 &&
      calls.every((method) =>
        ["get_blockchain_info", "get_transaction", "get_live_cell"].includes(
          method,
        ),
      ),
  );
  console.log(
    "Offline funding signer passed with two ephemeral signatures, 1,500-shannon fixture fee and six mutation rejections.",
  );
} catch (error) {
  console.error(
    "Funding signer fixture failed:",
    error.code ?? error.name,
    error.actual ?? error.stderr?.split(/\r?\n/).find(Boolean) ?? error.message,
    "RPC methods:",
    [...new Set(calls)].join(","),
  );
  process.exitCode = 1;
} finally {
  server.close();
  assert.equal(dirname(scratch), resolve(tmpdir()));
  assert.match(basename(scratch), /^ll-funding-signer-[a-zA-Z0-9]+$/);
  await rm(scratch, { recursive: true, force: true });
}
