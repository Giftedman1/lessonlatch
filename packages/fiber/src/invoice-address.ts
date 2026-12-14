export class FiberFault extends Error {
  constructor(
    readonly code: string,
    readonly candidateHash?: string,
  ) {
    super(code);
  }
}

const bech32Alphabet = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

// Fiber v0.10.1 puts the decimal shannon amount inside the human-readable part.
export function pudgeInvoiceAddressAmount(value: unknown): bigint {
  if (typeof value !== "string") throw new FiberFault("invoice_address");
  const match = /^fibt([1-9][0-9]{0,38})1(p[02-9ac-hj-np-z]{111,2047})$/.exec(
    value,
  );
  const decimal = match?.[1];
  const data = match?.[2];
  if (!decimal || !data) throw new FiberFault("invoice_address");
  const amount = BigInt(decimal);
  if (amount >= 1n << 128n) throw new FiberFault("invoice_address");

  const hrp = Array.from("fibt" + decimal, (letter) => letter.charCodeAt(0));
  const words = [
    ...hrp.map((code) => code >> 5),
    0,
    ...hrp.map((code) => code & 31),
    ...Array.from(data, (digit) => bech32Alphabet.indexOf(digit)),
  ];
  let checksum = 1;
  for (const word of words) {
    const high = checksum >>> 25;
    checksum = (((checksum & 0x1ffffff) << 5) ^ word) >>> 0;
    for (const [index, generator] of generators.entries()) {
      if ((high >>> index) & 1) checksum = (checksum ^ generator) >>> 0;
    }
  }
  if (checksum !== 0x2bc830a3) throw new FiberFault("invoice_address");
  return amount;
}
