import { notFound, redirect } from "next/navigation";
import { publicAuthEnabled } from "../../../lib/public-auth";
import { serverSupabase } from "../../../lib/supabase";
import { createEducator } from "../../auth/actions";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Create your educator profile",
  robots: { index: false, follow: false },
};

export default async function Onboarding({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  if (!publicAuthEnabled()) notFound();
  const client = await serverSupabase();
  const user = await client?.auth.getUser();
  if (!user?.data.user || user.data.user.is_anonymous)
    redirect("/sign-in?next=%2Feducator");
  const { status } = await searchParams;
  return (
    <section className="panel stack auth-layout">
      <h1>Create your educator profile</h1>
      <p>
        Use the same account for learning and teaching. Choose the name learners
        will see on your courses.
      </p>
      {status === "invalid" && (
        <p role="alert">
          Your profile could not be created. Check the display name and try
          again.
        </p>
      )}
      <form action={createEducator} className="stack">
        <label htmlFor="educator-name">Display name</label>
        <input
          id="educator-name"
          name="name"
          required
          minLength={2}
          maxLength={100}
          autoComplete="nickname"
        />
        <div>
          <button className="btn">Create educator profile</button>
        </div>
      </form>
    </section>
  );
}
