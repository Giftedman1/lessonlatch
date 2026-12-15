import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";

export const emptyFundingWitness =
  "0x5500000010000000550000005500000041000000" + "00".repeat(65);
const witnessPrefix = emptyFundingWitness.slice(0, -130);
const secpCode =
  "0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8";
const fundingCode =
  "0x6c67887fe201ee0c7853f1682c0b77c0e6214044c156c7558269390a8afa6d7c";
const hex32 = /^0x[0-9a-f]{64}$/;
const quantity = /^0x(?:0|[1-9a-f][0-9a-f]{0,15})$/;
const roles = ["payer", "merchant"];

function capacity(value) {
  assert.match(value, quantity);
  return BigInt(value);
}

export function verifyFundingProposal(tx, approval) {
  assert.deepEqual(Object.keys(tx).sort(), [
    "cell_deps",
    "header_deps",
    "inputs",
    "outputs",
    "outputs_data",
    "version",
    "witnesses",
  ]);
  assert.equal(tx.version, "0x0");
  assert.deepEqual(tx.header_deps, []);
  assert.ok(approval.cellDeps.length > 0);
  assert.deepEqual(tx.cell_deps, approval.cellDeps);
  assert.equal(tx.inputs.length, 2);
  assert.equal(tx.outputs.length, 3);
  assert.deepEqual(tx.outputs_data, ["0x", "0x", "0x"]);
  assert.deepEqual(tx.witnesses, [emptyFundingWitness, emptyFundingWitness]);
  for (const output of tx.outputs) {
    assert.deepEqual(Object.keys(output).sort(), ["capacity", "lock", "type"]);
    assert.equal(output.type, null);
  }
  const [funding, ...change] = tx.outputs;
  assert.match(approval.fundingArgs, /^0x[0-9a-f]{40}$/);
  assert.deepEqual(funding.lock, {
    code_hash: fundingCode,
    hash_type: "type",
    args: approval.fundingArgs,
  });
  assert.equal(capacity(funding.capacity), 30_000_000_000n);
  const indexes = {};
  let fee = 0n;
  for (const [role, contribution] of [
    ["payer", 20_000_000_000n],
    ["merchant", 10_000_000_000n],
  ]) {
    const { previousOutput, lockArg, confirmedCapacity } = approval[role];
    assert.match(lockArg, /^0x[0-9a-f]{40}$/);
    assert.match(previousOutput.tx_hash, hex32);
    assert.match(previousOutput.index, quantity);
    const index = tx.inputs.findIndex((input) =>
      isDeepStrictEqual(input, {
        previous_output: previousOutput,
        since: "0x0",
      }),
    );
    assert.notEqual(index, -1);
    indexes[role] = index;
    const matching = change.filter(({ lock }) =>
      isDeepStrictEqual(lock, {
        code_hash: secpCode,
        hash_type: "type",
        args: lockArg,
      }),
    );
    assert.equal(matching.length, 1);
    const returned = capacity(matching[0].capacity);
    assert.ok(returned >= 6_100_000_000n);
    const share = capacity(confirmedCapacity) - contribution - returned;
    assert.ok(share >= 0n && share <= 2000n);
    fee += share;
  }
  assert.notEqual(approval.payer.lockArg, approval.merchant.lockArg);
  assert.notEqual(indexes.payer, indexes.merchant);
  assert.ok(fee > 0n && fee <= 2000n);
  return { fee, indexes };
}

export function verifyFundingSignatures(unsigned, signed, approval, receipts) {
  const result = verifyFundingProposal(unsigned, approval);
  assert.deepEqual({ ...signed, witnesses: unsigned.witnesses }, unsigned);
  assert.equal(signed.witnesses.length, 2);
  for (const role of roles) {
    const receipt = receipts[role];
    assert.equal(receipt["lock-arg"], approval[role].lockArg);
    assert.match(receipt.signature, /^0x[0-9a-f]{128}0[0-3]$/);
    assert.doesNotMatch(receipt.signature.slice(2, -2), /^0+$/);
    assert.equal(
      signed.witnesses[result.indexes[role]],
      witnessPrefix + receipt.signature.slice(2),
    );
  }
  return result;
}
