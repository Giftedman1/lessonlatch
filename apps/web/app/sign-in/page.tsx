import { redirect } from "next/navigation";
import { serverSupabase } from "../../lib/supabase";
import { AuthScreen } from "./screen";
export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; registration?: string }>;
}) {
  if ((await (await serverSupabase())?.auth.getUser())?.data.user)
    redirect("/sign-in/continue");
  const { next, registration } = await searchParams;
  return <AuthScreen next={next} status={registration} />;
}
