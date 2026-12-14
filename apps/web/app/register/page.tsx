import { AuthScreen } from "../sign-in/screen";
export const metadata = { title: "Registration" };
export const dynamic = "force-dynamic";
export default async function Register({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  return <AuthScreen register next={(await searchParams).next} />;
}
