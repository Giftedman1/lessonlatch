import { z } from "zod";
import { shannons } from "@lessonlatch/validation";
import seed from "../../../content/customer-churn/demo-catalog.json";
import { serverSupabase } from "./supabase";

const catalogSchema = z.array(
  z.object({
    id: z.uuid(),
    slug: z.string(),
    title: z.string(),
    summary: z.string(),
    educator: z.string(),
    learnToOwn: z.boolean(),
    fullCents: shannons,
    fullShannons: shannons,
    checkpoints: z.array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        summary: z.string(),
        preview: z.boolean(),
        cents: shannons,
        shannons,
        guidance: z.array(z.string()),
      }),
    ),
  }),
);

export async function readCatalog() {
  const supabase = await serverSupabase();
  if (!supabase)
    return { courses: catalogSchema.parse(seed), source: "sample" as const };
  const { data, error } = await supabase.rpc("demo_catalog");
  const result = catalogSchema.safeParse(data);
  if (error || !result.success)
    return { courses: [], source: "unavailable" as const };
  return { courses: result.data, source: "database" as const };
}

export function ckb(shannons: string) {
  const amount = BigInt(shannons);
  const decimal = (amount % 100_000_000n)
    .toString()
    .padStart(8, "0")
    .replace(/0+$/, "");
  return (
    (amount / 100_000_000n).toString() + (decimal ? "." + decimal : "") + " CKB"
  );
}

export function dollars(cents: string) {
  const amount = BigInt(cents);
  return (
    "$" + amount / 100n + "." + (amount % 100n).toString().padStart(2, "0")
  );
}
