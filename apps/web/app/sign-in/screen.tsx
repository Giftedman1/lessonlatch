import Link from "next/link";
import { checkoutSandbox } from "@lessonlatch/database/checkout-sandbox";
import { supabaseConfig } from "../../lib/config";
import { SignInForm } from "./form";
export function AuthScreen({
  register = false,
  next,
}: {
  register?: boolean;
  next?: string;
}) {
  const config = supabaseConfig();
  const sandbox = checkoutSandbox().mode !== "standard";
  if (register && sandbox)
    return (
      <p>
        Demo accounts are issued by invitation.{" "}
        <Link href="/sign-in">Sign in</Link>
      </p>
    );
  const destination =
    typeof next === "string" &&
    (/^\/courses\/[a-z0-9-]+(?:\/learn\/[a-z0-9-]+)?$/.test(next) ||
      (!register && next === "/educator"))
      ? next
      : "/account";
  const carry =
    destination === "/account"
      ? ""
      : "?next=" + encodeURIComponent(destination);
  return (
    <section className="panel auth-layout">
      <div className="stack">
        <p className="eyebrow">
          {register
            ? "Get started"
            : destination === "/educator"
              ? "Educator access"
              : "Learner access"}
        </p>
        <h1>{register ? "Create your account" : "Welcome back"}</h1>
        <p className="muted">
          {register
            ? "Keep your learning progress and purchased checkpoints together."
            : "Sign in with the account you use for your courses, purchases and receipts."}
        </p>
        {!register && destination !== "/account" && (
          <p className="micro muted">
            {destination === "/educator"
              ? "Use the account linked to your existing educator profile."
              : "Check your email account before continuing to the course."}
          </p>
        )}
        {config ? (
          <SignInForm
            url={config.url}
            publishableKey={config.key}
            register={register}
            next={destination}
          />
        ) : (
          <p className="notice">
            Authentication requires a configured development project.
          </p>
        )}
        {!sandbox && destination !== "/educator" && (
          <Link
            className="inline-link"
            href={(register ? "/sign-in" : "/register") + carry}
          >
            {register
              ? "Already registered? Sign in"
              : "New to LessonLatch? Create an account"}
          </Link>
        )}
      </div>
    </section>
  );
}
