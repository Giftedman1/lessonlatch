import "server-only";
import { checkoutSandbox } from "@lessonlatch/database/checkout-sandbox";
import { shannons } from "@lessonlatch/validation";
import { z } from "zod";
import { marketplaceEnabled } from "./public-auth";
import { serverSupabase } from "./supabase";

const earnings = z.object({
  settlements: z.int().nonnegative(),
  uniqueLearners: z.int().nonnegative(),
  checkpointPurchases: z.int().nonnegative(),
  fullCoursePurchases: z.int().nonnegative(),
  upgrades: z.int().nonnegative(),
  courses: z.array(z.object({ title: z.string(), slug: z.string() })),
  grossCents: shannons,
  grossShannons: shannons,
  illustrativeCommissionCents: shannons,
  illustrativeCommissionShannons: shannons,
  hypotheticalNetCents: shannons,
  hypotheticalNetShannons: shannons,
});

export type EducatorEarnings = z.infer<typeof earnings>;
type Client = NonNullable<Awaited<ReturnType<typeof serverSupabase>>>;

export async function educatorReports(client: Client) {
  if (marketplaceEnabled()) {
    const response = await client.rpc("market_educator_earnings");
    const testnet = earnings.safeParse(response.data).data;
    return {
      status: testnet
        ? ("allowed" as const)
        : response.error?.code === "42501"
          ? ("denied" as const)
          : ("unavailable" as const),
      simulated: undefined,
      testnet,
    };
  }
  const [simulation, pudge] = await Promise.all([
    client.rpc("my_educator_earnings"),
    checkoutSandbox().mode === "sandbox"
      ? { error: { code: "42501" }, data: null }
      : client.rpc("my_pudge_educator_earnings"),
  ]);
  const check = (report: { error: unknown; data: unknown }) =>
    report.error ? undefined : earnings.safeParse(report.data).data;
  const simulated = check(simulation);
  const testnet = check(pudge);
  if (simulated || testnet)
    return { status: "allowed" as const, simulated, testnet };
  const denied = [simulation, pudge].every(
    ({ error }) => error?.code === "42501",
  );
  return {
    status: denied ? ("denied" as const) : ("unavailable" as const),
    simulated,
    testnet,
  };
}

export async function educatorWorkspace() {
  const client = await serverSupabase();
  if (!client) return { status: "unavailable" as const };
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (!user)
    return {
      status:
        error && error.name !== "AuthSessionMissingError"
          ? ("unavailable" as const)
          : ("sign_in" as const),
    };
  const reports = await educatorReports(client);
  return { ...reports, email: user.email };
}
