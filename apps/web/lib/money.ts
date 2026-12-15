export function ckbDecimal(shannons: string) {
  const amount = BigInt(shannons);
  const decimal = (amount % 100_000_000n)
    .toString()
    .padStart(8, "0")
    .replace(/0+$/, "");
  return (amount / 100_000_000n).toString() + (decimal ? "." + decimal : "");
}
export function ckb(shannons: string) {
  return ckbDecimal(shannons) + " CKB";
}

export function dollars(cents: string) {
  const amount = BigInt(cents);
  return (
    "$" + amount / 100n + "." + (amount % 100n).toString().padStart(2, "0")
  );
}
export function remaining(total: string, spent: string, reserved = "0") {
  const rest = BigInt(total) - BigInt(spent) - BigInt(reserved);
  return (rest > 0n ? rest : 0n).toString();
}
