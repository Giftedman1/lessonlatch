import { AuthScreen } from "../sign-in/screen";
export const metadata = { title: "Registration" };
export const dynamic = "force-dynamic";
export default async function Register({
  searchParams,
}: {
  searchParams: Promise<{ as?: string; status?: string }>;
}) {
  const query = await searchParams;
  return (
    <AuthScreen
      register
      educator={query.as === "educator"}
      status={query.status}
    />
  );
}
