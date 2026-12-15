"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { marketClient } from "../../lib/marketplace";

export async function moderate(form: FormData) {
  const client = await marketClient();
  const operation = z
    .enum([
      "approve",
      "reject",
      "delist",
      "suspend_sales",
      "suspend_account",
      "stop_payments",
    ])
    .safeParse(form.get("operation")).data;
  const reason = z
    .string()
    .trim()
    .min(4)
    .max(2000)
    .safeParse(form.get("reason")).data;
  const target = z.uuid().safeParse(form.get("target")).data;
  const expected = z.coerce
    .number()
    .int()
    .min(1)
    .max(2147483647)
    .safeParse(form.get("revision")).data;
  if (
    !client ||
    !operation ||
    !reason ||
    (operation !== "stop_payments" && !target)
  )
    redirect("/admin?status=rejected");
  const result = await client.rpc("market_moderate", {
    operation,
    target,
    reason,
    expected,
  });
  redirect(
    "/admin?status=" +
      (result.error
        ? result.error.code === "40001"
          ? "stale"
          : "rejected"
        : "saved"),
  );
}
