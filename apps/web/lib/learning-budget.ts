import { shannons } from "@lessonlatch/validation";

const shannonsPerCkb = 100_000_000n;

export function learningBudgetShannons(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return null;
  const decimal = value.trim();
  if (!/^(?:[0-9]{1,11}(?:\.[0-9]{1,8})?|\.[0-9]{1,8})$/.test(decimal))
    return null;
  const [whole, fraction = ""] = decimal.split(".");
  const amount = (
    BigInt(whole || "0") * shannonsPerCkb +
    BigInt(fraction.padEnd(8, "0"))
  ).toString();
  const parsed = shannons.safeParse(amount);
  return parsed.success ? parsed.data : null;
}

export function budgetPresetAmounts(minimum: bigint, maximum: bigint) {
  return [
    { label: "0.15", shannons: 15_000_000n },
    { label: "0.30", shannons: 30_000_000n },
  ]
    .filter(({ shannons }) => shannons >= minimum && shannons <= maximum)
    .map(({ label }) => label);
}

export function budgetReturnCourse(
  value: FormDataEntryValue | null | undefined,
) {
  return typeof value === "string" && /^\/courses\/[a-z0-9-]+$/.test(value)
    ? value
    : undefined;
}

export function budgetAccountHref(course: string | undefined, status?: string) {
  const query = new URLSearchParams();
  if (status) query.set("budget", status);
  if (course) query.set("next", course);
  const suffix = query.toString();
  return "/account" + (suffix ? "?" + suffix : "") + "#budget";
}
