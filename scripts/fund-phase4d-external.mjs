import { execFile } from "node:child_process";
import { writeFile, readFile, mkdtemp, unlink, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual, promisify } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import {
  merchantLoopbackScript,
  parsePrivateRpcResponse,
} from "../apps/worker/src/pudge-private-rpc.ts";

const stage = join(process.env.LOCALAPPDATA, "LessonLatch", "pudge-acceptance");
const prefix = [
  "compose",
  "-p",
  "lessonlatch-fiber-acceptance",
  "-f",
  "compose.yml",
  "-f",
  "compose.ckb-fallback.yml",
  "exec",
  "-T",
];
const genesis =
  "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606";
const ckbCli =
  "C:/Users/USER/tools/ckb-cli/ckb-cli_v2.0.0_x86_64-pc-windows-msvc/ckb-cli.exe";
const ckbEndpoints = [
  "https://testnet.ckb.dev/",
  "https://testnet.ckbapp.dev/",
];
const code =
  "0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8";
const fundingCode =
  "0x6c67887fe201ee0c7853f1682c0b77c0e6214044c156c7558269390a8afa6d7c";
const approved = {
  learner: {
    pubkey:
      "03090829a9507477e6c6fd52ffebe64a6482c91cf0cbd554ef81f4ca42b4837eff",
    lock: "0x8099834ba3cf139dabba6d1be77deeb5c553fb7b",
    tx: "0x15c6f621c89d5e353db6129d83a520b35b68a40160896ee2a7798a5fe61d955e",
    contribution: 20_000_000_000n,
  },
  merchant: {
    pubkey:
      "02dcbbc83e613b8e37e93a4d891b2f7d4de3f2f25433e72a23257fa092e8594719",
    lock: "0xfb756a3d9da764b5ec301ddef2dbbd5334e7012c",
    tx: "0xdd622f9094c7115f1f16e0c67dd0c0edac38d53a1e6045a99ac7fbd91adbc88e",
    contribution: 10_000_000_000n,
  },
};
const roles = Object.keys(approved);
const liveCapacity = 1_000_000_000_000n;
const witnessPrefix = "0x5500000010000000550000005500000041000000";
const placeholder = witnessPrefix + "00".repeat(65);
const fundingHashFormat = /^0x[0-9a-f]{64}$/;
const invoke = promisify(execFile);
const previousMarker = join(stage, "funding-attempt-4d.json");
const marker = join(stage, "funding-retry-4d.json");
const previousChannel =
  "0x5d2bb982f9ab6ea7a6892a9443785c8e5febe4847d2d048f69a1184f7faf4228";
const previousHash =
  "0x1e71c509b19feaa6557659fbc58f92e267cba360a7a0efddf3b2c9107e9e95e8";
const excluded = [
  [
    "0xf5a29f199ac805f65b017aaf5475715b29683582298e4796d7ccba6725074d1d",
    1_000_000_000_000n,
  ],
  [
    "0x56a612e0afc5994b9e0b890e66ca171daa7c6fe293e41d8459dfc2186b1fafdb",
    2_000_000_000_000n,
  ],
];

function requireCheck(condition, message) {
  if (!condition) throw Error(message);
}

async function cli(program, args, label, timeout = 20000) {
  try {
    const { stdout } = await invoke(program, args, {
      cwd: stage,
      timeout,
      windowsHide: true,
      maxBuffer: 512 * 1024,
    });
    return JSON.parse(stdout);
  } catch {
    throw Error(label + " failed or timed out");
  }
}

function fiber(role, args, timeout) {
  return cli(
    "docker",
    [
      ...prefix,
      role,
      "fnn-cli",
      "--color",
      "never",
      "-o",
      "json",
      "--raw-data",
      ...args,
    ],
    role + " " + args[1],
    timeout,
  );
}

async function chain(endpoint, method, params) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json();
  requireCheck(
    response.ok && !result.error && result.result,
    method + " failed",
  );
  return result.result;
}

const standardLock = (script, role) =>
  script?.code_hash === code &&
  script.hash_type === "type" &&
  script.args === approved[role].lock;

export function independentPending(rows) {
  requireCheck(Array.isArray(rows), "Independent channel list is invalid");
  return rows.filter(
    (record) =>
      !(
        record.channel_id === previousChannel &&
        record.channel_outpoint === null &&
        record.state?.state_name === "Closed" &&
        record.state?.state_flags === "FUNDING_ABORTED" &&
        typeof record.failure_detail === "string" &&
        record.failure_detail.endsWith("Channel was abandoned") &&
        roles.some((role) => record.pubkey === approved[role].pubkey)
      ),
  );
}

async function verifyFundingCells() {
  await Promise.all(
    ckbEndpoints.map(async (endpoint) => {
      const block = await chain(endpoint, "get_block_by_number", ["0x0"]);
      requireCheck(block.header.hash === genesis, "Unexpected genesis");
      await Promise.all(
        excluded.map(async ([tx_hash, amount]) => {
          const live = await chain(endpoint, "get_live_cell", [
            { tx_hash, index: "0x0" },
            true,
          ]);
          const output = live.cell?.output;
          requireCheck(
            live.status === "live" &&
              standardLock(output?.lock, "learner") &&
              BigInt(output.capacity) === amount &&
              output.type === null &&
              live.cell.data.content === "0x",
            "An excluded payer output changed",
          );
        }),
      );
      await Promise.all(
        roles.map(async (role) => {
          const hash = approved[role].tx;
          const [tx, live] = await Promise.all([
            chain(endpoint, "get_transaction", [hash]),
            chain(endpoint, "get_live_cell", [
              { tx_hash: hash, index: "0x0" },
              true,
            ]),
          ]);
          const output = live.cell?.output;
          requireCheck(
            tx.tx_status.status === "committed" &&
              live.status === "live" &&
              standardLock(output?.lock, role) &&
              BigInt(output.capacity) === liveCapacity &&
              output.type === null &&
              live.cell.data.content === "0x",
            role + " approved funding cell is unavailable",
          );
        }),
      );
    }),
  );
}

function verifyUnsigned(transaction) {
  const { inputs, outputs, outputs_data: data, witnesses } = transaction;
  requireCheck(
    Array.isArray(inputs) &&
      inputs.length === 2 &&
      Array.isArray(outputs) &&
      outputs.length === 3 &&
      Array.isArray(data) &&
      data.length === 3 &&
      data.every((entry) => entry === "0x") &&
      outputs.every((output) => output.type === null),
    "Unexpected funding transaction shape",
  );
  requireCheck(
    Array.isArray(witnesses) &&
      witnesses.length === 2 &&
      witnesses.every((witness) => witness === placeholder),
    "Unexpected unsigned witness shape",
  );
  requireCheck(
    outputs[0].lock?.code_hash === fundingCode &&
      outputs[0].lock.hash_type === "type" &&
      /^0x[0-9a-f]+$/.test(outputs[0].lock.args) &&
      BigInt(outputs[0].capacity) === 30_000_000_000n,
    "Unexpected funding output",
  );
  const indexes = {};
  const changes = {};
  for (const role of roles) {
    const index = inputs.findIndex(
      (input) =>
        input.previous_output?.tx_hash === approved[role].tx &&
        input.previous_output.index === "0x0" &&
        input.since === "0x0",
    );
    requireCheck(index >= 0, role + " approved exact input was not selected");
    indexes[role] = index;
    const change = outputs
      .slice(1)
      .filter((output) => standardLock(output.lock, role));
    requireCheck(
      change.length === 1,
      role + " change output does not return to the approved wallet",
    );
    changes[role] = BigInt(change[0].capacity);
    const share = liveCapacity - changes[role] - approved[role].contribution;
    requireCheck(
      share >= 0n && share <= 2000n,
      role + " contribution or fee share exceeds scope",
    );
  }
  const fee =
    liveCapacity * 2n -
    outputs.reduce((total, output) => total + BigInt(output.capacity), 0n);
  requireCheck(
    fee > 0n && fee <= 2000n,
    "Funding miner fee exceeds the approved bound",
  );
  return {
    indexes,
    changes: Object.fromEntries(
      roles.map((role) => [role, String(changes[role])]),
    ),
    fee: String(fee),
  };
}

export function fundingTransactionMatches(actual, expected) {
  return isDeepStrictEqual(actual, expected);
}

export function verifySignedFunding(unsigned, signed, expectedWitnesses) {
  const { witnesses, ...raw } = signed;
  const { witnesses: unsignedWitnesses, ...unsignedRaw } = unsigned;
  requireCheck(
    fundingTransactionMatches(raw, unsignedRaw),
    "Signed funding changed the validated raw transaction",
  );
  requireCheck(
    Array.isArray(witnesses) &&
      witnesses.length === unsignedWitnesses.length &&
      fundingTransactionMatches(witnesses, expectedWitnesses) &&
      witnesses.every(
        (witness) =>
          witness.startsWith(witnessPrefix) &&
          /^[0-9a-f]{128}0[0-3]$/.test(witness.slice(witnessPrefix.length)) &&
          !/^0+$/.test(witness.slice(witnessPrefix.length, -2)),
      ),
    "Final witnesses do not match the approved signing manifest",
  );
  return verifyUnsigned({ ...raw, witnesses: unsignedWitnesses });
}

async function signWitnesses(transaction, indexes) {
  const folder = await mkdtemp(join(stage, "funding-sign-"));
  const manifest = join(folder, "transaction.json");
  try {
    const witnesses = [...transaction.witnesses];
    for (const role of roles) {
      await writeFile(
        manifest,
        JSON.stringify({ transaction, multisig_configs: {}, signatures: {} }),
        { mode: 0o600 },
      );
      const signatures = await cli(
        ckbCli,
        [
          "--url",
          ckbEndpoints[0],
          "tx",
          "sign-inputs",
          "--tx-file",
          manifest,
          "--privkey-path",
          join(stage, role, "ckb", "key"),
          "--output-format",
          "json",
          "--no-color",
        ],
        role + " input signing",
      );
      const saved = JSON.parse(await readFile(manifest, "utf8"));
      requireCheck(
        fundingTransactionMatches(saved.transaction, transaction) &&
          fundingTransactionMatches(saved.multisig_configs, {}) &&
          fundingTransactionMatches(saved.signatures, {}),
        "Signer changed transaction data",
      );
      requireCheck(
        Array.isArray(signatures) &&
          signatures.length === 1 &&
          signatures[0]["lock-arg"] === approved[role].lock &&
          /^0x[0-9a-f]{130}$/.test(signatures[0].signature),
        role + " signing response did not match the approved lock",
      );
      witnesses[indexes[role]] =
        witnessPrefix + signatures[0].signature.slice(2);
    }
    return {
      signed: { ...transaction, witnesses },
      expectedWitnesses: [...witnesses],
    };
  } finally {
    await unlink(manifest).catch(() => {});
    await rmdir(folder);
  }
}

async function submit(channelId, tx) {
  return new Promise((resolve, reject) => {
    const body = Buffer.from(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "submit_signed_funding_tx",
        params: [{ channel_id: channelId, signed_funding_tx: tx }],
      }) + "\n",
    );
    const fail = () =>
      reject(
        Error(
          "Funding submission outcome is uncertain. Inspect the recorded channel and inputs without retrying.",
        ),
      );
    const child = execFile(
      "docker",
      [
        ...prefix,
        "learner",
        "/usr/bin/bash",
        "--noprofile",
        "--norc",
        "-p",
        "-c",
        merchantLoopbackScript,
      ],
      { cwd: stage, timeout: 20000, windowsHide: true, maxBuffer: 512 * 1024 },
      (error, stdout) => {
        body.fill(0);
        if (error) return fail();
        try {
          resolve(parsePrivateRpcResponse(stdout));
        } catch {
          fail();
        }
      },
    );
    if (!child.stdin) {
      body.fill(0);
      return fail();
    }
    child.stdin.once("error", fail);
    child.stdin.end(body, () => body.fill(0));
  });
}

async function run() {
  requireCheck(
    process.argv.length === 3 &&
      process.argv[2] === "--approved-single-external-funding-retry",
    "Explicit single-channel invocation required",
  );
  const nodes = Object.fromEntries(
    await Promise.all(
      roles.map(async (role) => {
        const [node, active, pending, peers] = await Promise.all([
          fiber(role, ["info", "node_info"]),
          fiber(role, ["channel", "list_channels"]),
          fiber(role, ["channel", "list_channels", "--only-pending", "true"]),
          fiber(role, ["peer", "list_peers"]),
        ]);
        requireCheck(
          node.version === "0.10.1" &&
            node.chain_hash === genesis &&
            node.pubkey === approved[role].pubkey &&
            standardLock(node.default_funding_lock_script, role),
          role + " node identity mismatch",
        );
        const peerRole = role === "learner" ? "merchant" : "learner";
        requireCheck(
          Array.isArray(peers.peers) &&
            peers.peers.length === 1 &&
            peers.peers[0].pubkey === approved[peerRole].pubkey,
          role + " private peer mismatch",
        );
        requireCheck(
          active.channels.length === 0 &&
            independentPending(pending.channels).length === 0,
          "An existing independent channel prevents opening",
        );
        return [role, node];
      }),
    ),
  );
  await verifyFundingCells();
  const old = JSON.parse(await readFile(previousMarker, "utf8"));
  requireCheck(
    old.phase === "validated before signing and broadcast" &&
      old.channelId === previousChannel,
    "Previous unsigned-only attempt was not verified",
  );
  const oldChain = await Promise.all(
    ckbEndpoints.map((url) => chain(url, "get_transaction", [previousHash])),
  );
  requireCheck(
    oldChain.every(
      (receipt) =>
        receipt.tx_status?.status === "unknown" && !receipt.transaction,
    ),
    "Previous transaction is visible on-chain or in the pool",
  );
  await writeFile(
    marker,
    JSON.stringify({ phase: "unsigned negotiation started" }) + "\n",
    { flag: "wx", mode: 0o600 },
  );

  const lock = JSON.stringify(nodes.learner.default_funding_lock_script);
  const opened = fiber(
    "learner",
    [
      "channel",
      "open_channel_with_external_funding",
      "--pubkey",
      approved.merchant.pubkey,
      "--funding-amount",
      String(approved.learner.contribution),
      "--funding-fee-rate",
      "1000",
      "--public",
      "false",
      "--funding-lock-script",
      lock,
      "--shutdown-script",
      lock,
    ],
    95000,
  );
  let failedOpen;
  void opened.catch((error) => {
    failedOpen = error;
  });
  let pending;
  for (let round = 0; round < 30; round++) {
    if (failedOpen) throw failedOpen;
    const result = await fiber("merchant", [
      "channel",
      "list_channels",
      "--only-pending",
      "true",
    ]);
    const candidates = independentPending(result.channels);
    requireCheck(
      candidates.length <= 1,
      "More than one pending independent proposal",
    );
    if (candidates.length === 1) {
      [pending] = candidates;
      break;
    }
    await sleep(600);
  }
  requireCheck(
    pending?.pubkey === approved.learner.pubkey &&
      pending?.is_acceptor === true &&
      pending?.is_public === false &&
      pending?.state?.state_name === "NegotiatingFunding" &&
      fundingHashFormat.test(pending?.channel_id) &&
      !pending?.channel_outpoint,
    "Expected private unsigned proposal was not found",
  );
  await fiber("merchant", [
    "channel",
    "accept_channel",
    "--temporary-channel-id",
    pending.channel_id,
    "--shutdown-script",
    JSON.stringify(nodes.merchant.default_funding_lock_script),
    "--funding-amount",
    String(approved.merchant.contribution),
  ]);
  const proposal = await opened;
  requireCheck(
    fundingHashFormat.test(proposal?.channel_id) &&
      proposal.unsigned_funding_tx,
    "No authenticated unsigned proposal returned",
  );
  const tx = proposal.unsigned_funding_tx;
  const evidence = verifyUnsigned(tx);
  await verifyFundingCells();
  const beforeSubmit = {
    phase: "validated before signing and broadcast",
    channelId: proposal.channel_id,
    inputs: tx.inputs.map((input) => input.previous_output),
    feeShannons: evidence.fee,
    changeShannons: evidence.changes,
    channelFundingShannons: "30000000000",
  };
  await writeFile(marker, JSON.stringify(beforeSubmit, null, 2) + "\n");
  await writeFile(
    join(stage, "unsigned-funding-retry-4d.json"),
    JSON.stringify({
      channelId: proposal.channel_id,
      transaction: tx,
    }) + "\n",
    { flag: "wx", mode: 0o600 },
  );
  console.log(JSON.stringify(beforeSubmit));
  const { signed, expectedWitnesses } = await signWitnesses(
    tx,
    evidence.indexes,
  );
  requireCheck(
    fundingTransactionMatches(
      verifySignedFunding(tx, signed, expectedWitnesses),
      evidence,
    ),
    "Final signed funding values failed revalidation",
  );
  await verifyFundingCells();
  const peerChannels = await Promise.all(
    roles.map((role) =>
      fiber(role, ["channel", "list_channels", "--only-pending", "true"]),
    ),
  );
  const scoped = peerChannels.map(({ channels: rows }) => {
    const channels = independentPending(rows);
    requireCheck(
      channels.length === 1 &&
        channels[0].channel_id === proposal.channel_id &&
        channels[0].is_public === false &&
        channels[0].state?.state_name === "SigningCommitment" &&
        /^0x[0-9a-f]{64}00000000$/.test(channels[0].channel_outpoint),
      "Peer no longer reports the verified unsigned funding proposal",
    );
    return channels[0].channel_outpoint.slice(0, 66);
  });
  requireCheck(scoped[0] === scoped[1], "Peers disagree on the funding hash");
  await writeFile(
    marker,
    JSON.stringify(
      {
        ...beforeSubmit,
        phase: "signed transaction revalidated for submission",
        fundingHash: scoped[0],
      },
      null,
      2,
    ) + "\n",
  );
  const submitted = await submit(proposal.channel_id, signed);
  requireCheck(
    submitted.channel_id === proposal.channel_id &&
      submitted.funding_tx_hash === scoped[0],
    "Funding submission returned an unexpected reference. Check the validated attempt without retrying.",
  );
  const final = {
    ...beforeSubmit,
    phase: "submitted",
    fundingHash: submitted.funding_tx_hash,
  };
  await writeFile(marker, JSON.stringify(final, null, 2) + "\n");
  console.log(JSON.stringify(final));
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    await run();
  } catch (error) {
    console.error(
      error instanceof Error
        ? error.message
        : "Funding stopped before verification completed",
    );
    process.exitCode = 1;
  }
}
