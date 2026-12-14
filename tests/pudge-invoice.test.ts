import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeInvoiceResult,
  FiberFault,
  fiberV0101,
  type FiberRpc,
  pudgeInvoiceAddressAmount,
} from "@lessonlatch/fiber";
import { fiberDiagnostic } from "@lessonlatch/validation";
import {
  dockerFiber,
  independentPudgeRoute,
  parseFiberCliOutput,
  pudgeWriteAhead,
  pudge,
} from "../apps/worker/src/pudge";
import { hashPreimage } from "../apps/worker/src/pudge-private-rpc";
import { runLeasedJob, type WorkerApi } from "../apps/worker/src/worker";

const amount = 3_000_000n;
const paymentHash = "0x" + "a1".repeat(32);
const issuedAt = 1797052800000;
const alphabet = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

// These bodies are synthetic Bech32m framing fixtures, not signed or payable invoices.
// The read-only lab probe supplies independent coverage of authentic signed framing.
// Each checksum was generated for the matching HRP and the same synthetic word sequence.
function testAddress(hrp: string) {
  const body = "p" + "q".repeat(120);
  const words = [...hrp].map((letter) => letter.charCodeAt(0));
  const values = [
    ...words.map((c) => c >>> 5),
    0,
    ...words.map((c) => c & 31),
    1,
    ...Array<number>(126).fill(0),
  ];
  const polynomials = [
    0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3,
  ];
  const state =
    values.reduce((state, word) => {
      const top = state >>> 25;
      return polynomials.reduce(
        (next, polynomial, index) =>
          (top >>> index) & 1 ? next ^ polynomial : next,
        ((state & 0x1ffffff) << 5) ^ word,
      );
    }, 1) ^ 0x2bc830a3;
  const suffix = Array.from(
    { length: 6 },
    (_, index) => alphabet[(state >>> (5 * (5 - index))) & 31],
  ).join("");
  return hrp + "1" + body + suffix;
}

function wire() {
  return {
    invoice_address: testAddress("fibt3000000"),
    invoice: {
      currency: "Fibt",
      amount: "0x2dc6c0",
      data: {
        timestamp: "0x" + issuedAt.toString(16),
        payment_hash: paymentHash,
        attrs: [
          { description: "Synthetic acceptance regression" },
          { expiry_time: "0x258" },
          { final_htlc_minimum_expiry_delta: "0x36ee800" },
          { payee_public_key: pudge.merchantIdentity },
        ] as Record<string, string>[],
      },
    },
  };
}

function requires(code: string) {
  return (error: unknown) => error instanceof FiberFault && error.code === code;
}

test("v0.10.1 amount-bearing issue and lookup shapes validate identical invoice terms", () => {
  for (const decimal of ["1000000", "3000000", "9000000", "12000000"])
    assert.equal(
      pudgeInvoiceAddressAmount(testAddress("fibt" + decimal)),
      BigInt(decimal),
    );
  const raw = wire();
  assert.equal(raw.invoice_address.startsWith("fibt1"), false);
  const invoice = decodeInvoiceResult(raw, pudge, true, {
    amount,
    expirySeconds: 600,
    observedAt: issuedAt,
  });
  assert.equal(invoice.hash, paymentHash);
  assert.equal(invoice.amount, amount);
  assert.equal(invoice.expiresAt, issuedAt + 600000);
  assert.equal(invoice.status, "Open");
  assert.equal(
    decodeInvoiceResult({ ...raw, status: "Paid" }, pudge).status,
    "Paid",
  );
});

test("v0.10.1 invoice validation rejects malformed or mismatched fields with safe codes", () => {
  assert.throws(
    () => decodeInvoiceResult({ result: wire() }, pudge),
    requires("invoice_shape"),
  );
  const missing = wire();
  Reflect.deleteProperty(missing.invoice.data, "payment_hash");
  assert.throws(
    () => decodeInvoiceResult(missing, pudge, true),
    requires("invoice_hash"),
  );
  const invalid = wire();
  invalid.invoice.data.payment_hash = "0x123";
  assert.throws(
    () => decodeInvoiceResult(invalid, pudge, true),
    requires("invoice_hash"),
  );
  const currency = wire();
  currency.invoice.currency = "Fibb";
  assert.throws(
    () => decodeInvoiceResult(currency, pudge, true),
    requires("invoice_currency"),
  );
  const inconsistent = wire();
  inconsistent.invoice.amount = "0x1";
  assert.throws(
    () => decodeInvoiceResult(inconsistent, pudge, true),
    requires("invoice_amount"),
  );
  const wrongMerchant = wire();
  wrongMerchant.invoice.data.attrs = wrongMerchant.invoice.data.attrs.map(
    (entry) =>
      "payee_public_key" in entry
        ? { payee_public_key: pudge.payerIdentity }
        : entry,
  );
  assert.throws(
    () => decodeInvoiceResult(wrongMerchant, pudge, true),
    requires("invoice_merchant"),
  );
  const invalidExpiry = wire();
  invalidExpiry.invoice.data.attrs = invalidExpiry.invoice.data.attrs.map(
    (entry) => ("expiry_time" in entry ? { expiry_time: "0x259" } : entry),
  );
  assert.throws(
    () => decodeInvoiceResult(invalidExpiry, pudge, true),
    requires("invoice_expiry"),
  );
  assert.throws(
    () =>
      decodeInvoiceResult(wire(), pudge, true, {
        amount,
        expirySeconds: 600,
        observedAt: issuedAt + 600000,
      }),
    requires("invoice_expiry"),
  );
  const wrongNetwork = wire();
  wrongNetwork.invoice_address = testAddress("fibb3000000");
  assert.throws(
    () => decodeInvoiceResult(wrongNetwork, pudge, true),
    requires("invoice_address"),
  );
  const wrongChecksum = wire();
  wrongChecksum.invoice_address =
    wrongChecksum.invoice_address.slice(0, -1) +
    (wrongChecksum.invoice_address.endsWith("q") ? "p" : "q");
  assert.throws(
    () => decodeInvoiceResult(wrongChecksum, pudge, true),
    requires("invoice_address"),
  );
});

test("CLI JSON parser distinguishes malformed output, banners, and unexpected response shapes", () => {
  assert.throws(() => parseFiberCliOutput("{"), requires("cli_json"));
  assert.throws(() => parseFiberCliOutput("banner\n{}"), requires("cli_json"));
  assert.throws(() => parseFiberCliOutput("null"), requires("cli_shape"));
  assert.throws(
    () => parseFiberCliOutput('{"jsonrpc":"2.0","result":{}}'),
    requires("cli_shape"),
  );
  const result = parseFiberCliOutput(
    JSON.stringify({ ...wire(), status: "Paid" }),
  );
  assert.equal(decodeInvoiceResult(result, pudge).hash, paymentHash);
});

test("fixed Pudge CLI refuses sends without a new permit and accepts the release address for a dry-run fixture", async () => {
  let commands = 0;
  const rpc = dockerFiber(async () => {
    commands++;
    return { status: "Created" };
  });
  const params = {
    invoice: testAddress("fibt3000000"),
    max_fee_amount: "0x3e8",
  };
  assert.throws(
    () => rpc("payer", "send_payment", { ...params, dry_run: false }),
    requires("permit_window"),
  );
  await rpc("payer", "send_payment", { ...params, dry_run: true });
  assert.equal(commands, 1);
});

test("worker retains a sanitized issue diagnostic and never reissues on a read-only restart", async () => {
  let mutations = 0;
  let permits = 0;
  const reports: unknown[] = [];
  const common = {
    jobId: "11000000-0000-4000-8000-000000000001",
    attemptId: "12000000-0000-4000-8000-000000000001",
    generation: "1",
    expiresAt: new Date(issuedAt + 10000).toISOString(),
  };
  const fiber = fiberV0101(async (_role, method) => {
    if (method === "new_invoice") {
      mutations++;
      throw new FiberFault("cli_timeout");
    }
    if (method === "get_invoice") return { ...wire(), status: "Open" };
    if (method === "get_payment")
      return { payment_hash: paymentHash, status: "Created", fee: "0x0" };
    throw new Error("Unexpected test operation");
  }, pudge);
  const api: WorkerApi = {
    async authorize(job) {
      permits++;
      return {
        jobId: common.jobId,
        attemptId: common.attemptId,
        generation: common.generation,
        executeBy: common.expiresAt,
        action: job.action === "send" ? "send" : "issue",
      };
    },
    async observe(_job, observation) {
      reports.push(observation);
    },
  };
  await runLeasedJob(
    {
      ...common,
      action: "issue",
      amountShannons: "3000000",
      invoiceSeconds: 600,
    },
    api,
    fiber,
    () => issuedAt,
  );
  assert.deepEqual(reports[0], {
    kind: "ambiguous",
    action: "issue",
    diagnostic: "cli_timeout",
  });
  assert.equal(fiberDiagnostic.parse("cli_timeout"), "cli_timeout");
  // A restart can observe the original hash only if that hash was previously known.
  await runLeasedJob(
    { ...common, action: "observe", generation: "2", paymentHash },
    api,
    fiber,
    () => issuedAt,
  );
  assert.equal(permits, 1);
  assert.equal(mutations, 1);
  assert.equal(reports.length, 3);
  assert.doesNotMatch(
    JSON.stringify(reports),
    /invoice_address|encodedInvoice|preimage|fibt30000001/,
  );
});

test("write-ahead SHA-256 binds decoded identity and rejects a different hash or algorithm", () => {
  const raw = wire();
  raw.invoice.data.attrs.push({ hash_algorithm: "sha256" });
  const terms = {
    amount,
    expirySeconds: 600,
    observedAt: issuedAt,
    hash: paymentHash,
  };
  assert.equal(
    decodeInvoiceResult(raw, pudge, true, terms).hashAlgorithm,
    "sha256",
  );
  assert.throws(
    () =>
      decodeInvoiceResult(raw, pudge, true, {
        ...terms,
        hash: "0x" + "b2".repeat(32),
      }),
    requires("invoice_hash"),
  );
  raw.invoice.data.attrs.pop();
  assert.throws(
    () => decodeInvoiceResult(raw, pudge, true, terms),
    requires("invoice_algorithm"),
  );
});

test("Pudge validates the signed encoded invoice and recovers only by expected hash", async () => {
  const now = Date.now();
  const preimage = Buffer.alloc(32, 0x42);
  const expectedHash = hashPreimage(preimage);
  const job = {
    action: "issue" as const,
    jobId: "a0000000-0000-4000-8000-000000000001",
    attemptId: "a0000000-0000-4000-8000-000000000001",
    generation: "1",
    expiresAt: new Date(now + 30000).toISOString(),
    amountShannons: "3000000",
    invoiceSeconds: 600,
  };
  const raw = wire();
  raw.invoice.data.timestamp = "0x" + now.toString(16);
  raw.invoice.data.payment_hash = expectedHash;
  raw.invoice.data.attrs.push({ hash_algorithm: "sha256" });
  let parseHash = expectedHash;
  let parsedSignature: string | null = "signed-fixture";
  let writes = 0;
  const lookups: unknown[] = [];
  let allow = false;
  const rpc: FiberRpc = async (role, method, params) => {
    const payer = role === "payer";
    if (method === "node_info")
      return {
        version: "0.10.1",
        pubkey: payer ? pudge.payerIdentity : pudge.merchantIdentity,
        chain_hash: pudge.genesis,
      };
    if (method === "list_channels")
      return {
        channels: [
          {
            channel_id: pudge.channel,
            channel_outpoint: pudge.outpoint,
            pubkey: payer ? pudge.merchantIdentity : pudge.payerIdentity,
            enabled: true,
            is_public: false,
            funding_udt_type_script: null,
            state: { state_name: "ChannelReady" },
            pending_tlcs: [],
            offered_tlc_balance: "0x0",
            received_tlc_balance: "0x0",
            local_balance: payer ? "0x3b9aca00" : "0x0",
            remote_balance: payer ? "0x0" : "0x3b9aca00",
          },
        ],
      };
    assert.equal(role, "merchant");
    if (method === "get_invoice") {
      lookups.push(params.payment_hash);
      return { ...raw, status: "Open" };
    }
    assert.equal(method, "parse_invoice");
    assert.equal(params.invoice, raw.invoice_address);
    return {
      invoice: {
        ...raw.invoice,
        signature: parsedSignature,
        data: { ...raw.invoice.data, payment_hash: parseHash },
      },
    };
  };
  const adapter = pudgeWriteAhead(
    rpc,
    (hash) => allow && hash === expectedHash,
    async () => true,
    async (body) => {
      writes++;
      assert.equal(
        JSON.parse(body.toString()).params[0].payment_preimage,
        "0x" + "42".repeat(32),
      );
      return raw;
    },
  );
  await assert.rejects(
    adapter.issue(job, Buffer.from(preimage), expectedHash),
    requires("permit_window"),
  );
  assert.equal(writes, 0);
  allow = true;
  const issued = await adapter.issue(job, preimage, expectedHash);
  assert.equal(issued.hash, expectedHash);
  assert.deepEqual(preimage, Buffer.alloc(32));
  const recovery = {
    ...job,
    action: "recover_issue" as const,
    generation: "2",
    paymentHash: expectedHash,
  };
  assert.equal((await adapter.recover(recovery)).hash, expectedHash);
  parseHash = "0x" + "f".repeat(64);
  await assert.rejects(adapter.recover(recovery), requires("invoice_hash"));
  parseHash = expectedHash;
  parsedSignature = null;
  await assert.rejects(adapter.recover(recovery), requires("invoice_address"));
  assert.deepEqual(lookups, [expectedHash, expectedHash, expectedHash]);
  assert.equal(writes, 1);
});

test("independent upgrade transport only accepts 9,000,000 shannons and still requires a send permit", async () => {
  const route = independentPudgeRoute("test-fixture", "upgrade");
  const checkpointRoute = independentPudgeRoute("test-fixture");
  assert.equal(route.channel, checkpointRoute.channel);
  assert.equal(route.payerIdentity, checkpointRoute.payerIdentity);
  assert.equal(route.merchantIdentity, checkpointRoute.merchantIdentity);
  let calls = 0;
  const rpc = dockerFiber(
    async () => {
      calls++;
      return { status: "Created" };
    },
    undefined,
    route,
  );
  const params = { max_fee_amount: "0x3e8" };
  for (const principal of [3000000, 12000000]) {
    assert.throws(
      () =>
        rpc("payer", "send_payment", {
          ...params,
          invoice: testAddress("fibt" + principal),
          dry_run: true,
        }),
      requires("invoice_amount"),
    );
  }
  const upgrade = { ...params, invoice: testAddress("fibt9000000") };
  assert.throws(
    () => rpc("payer", "send_payment", { ...upgrade, dry_run: false }),
    requires("permit_window"),
  );
  await rpc("payer", "send_payment", { ...upgrade, dry_run: true });
  assert.equal(calls, 1);
});
