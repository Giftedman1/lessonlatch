import { AuthScreen } from "./screen";
export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; registration?: string }>;
}) {
  const { next, registration } = await searchParams;
  return <AuthScreen next={next} status={registration} />;
}
