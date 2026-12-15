import Link from "next/link";
import { supabaseConfig } from "../../lib/config";
import { authEmailWorkflows, publicAuthEnabled } from "../../lib/public-auth";
import { registerPublic } from "../auth/actions";
import { SignInForm } from "./form";

export function AuthScreen({
  register = false,
  educator = false,
  status,
  next,
}: {
  register?: boolean;
  educator?: boolean;
  status?: string;
  next?: string;
}) {
  const config = supabaseConfig();
  const publicAuth = publicAuthEnabled();
  if (register && !publicAuth)
    return (
      <p>
        Accounts are issued by invitation. <Link href="/sign-in">Sign in</Link>
      </p>
    );

  const destination =
    typeof next === "string" &&
    (/^\/courses\/[a-z0-9-]+(?:\/learn\/[a-z0-9-]+)?$/.test(next) ||
      next === "/educator")
      ? next
      : "/account";

  return (
    <section className="panel auth-layout">
      <div className="stack">
        <p className="eyebrow">
          {educator || destination === "/educator"
            ? "For educators"
            : "For learners"}
        </p>
        <h1>
          {register
            ? educator
              ? "Register as an educator"
              : "Create your learner account"
            : "Welcome back"}
        </h1>
        <p className="muted">
          {register
            ? "Use one account to learn and teach. Register, then sign in with your email and password."
            : "Sign in with the account you use for your courses, purchases and receipts."}
        </p>
        {register ? (
          <>
            {status === "check-email" && authEmailWorkflows() && (
              <p role="status">
                Check your email for a confirmation link. If you already have an
                account, sign in or reset your password.
              </p>
            )}
            {status === "invalid" && (
              <p role="alert">
                Enter a valid email and a password of at least 12 characters.
              </p>
            )}
            <form action={registerPublic} className="stack">
              {educator && <input type="hidden" name="as" value="educator" />}
              <label htmlFor="register-email">Email</label>
              <input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
              />
              <label htmlFor="register-password">Password</label>
              <input
                id="register-password"
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={72}
              />
              <div>
                <button className="btn">Create account</button>
              </div>
            </form>
            <Link className="inline-link" href="/sign-in">
              Already registered? Sign in
            </Link>
          </>
        ) : config ? (
          <>
            {status === "submitted" && (
              <p role="status">
                If registration succeeded, you can sign in now.
              </p>
            )}
            <SignInForm
              url={config.url}
              publishableKey={config.key}
              next={destination}
            />
            {publicAuth && (
              <div className="row">
                <Link
                  className="inline-link"
                  href={
                    destination === "/educator"
                      ? "/register?as=educator"
                      : "/register"
                  }
                >
                  Create an account
                </Link>
                {authEmailWorkflows() ? (
                  <Link className="inline-link" href="/auth/recovery">
                    Forgot your password?
                  </Link>
                ) : (
                  <p className="muted">
                    Email-based account recovery is unavailable.
                  </p>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="notice">Authentication is temporarily unavailable.</p>
        )}
      </div>
    </section>
  );
}
