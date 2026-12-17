import { redirect } from "next/navigation";
import { serverSupabase } from "../../lib/supabase";
import { AuthScreen } from "../sign-in/screen";
export const metadata = { title: "Registration" };
export const dynamic = "force-dynamic";
export default async function Register({
  searchParams,
}: {
  searchParams: Promise<{ as?: string; status?: string }>;
}) {
  if ((await (await serverSupabase())?.auth.getUser())?.data.user)
    redirect("/sign-in/continue");
  const query = await searchParams;
  return (
    <AuthScreen
      register
      educator={query.as === "educator"}
      status={query.status}
    />
  );
}
