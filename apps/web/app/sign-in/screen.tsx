import { FragmentLink as Link } from "../fragment-link";
import { supabaseConfig } from "../../lib/config";
import {
  authEmailWorkflows,
  publicRegistrationEnabled,
} from "../../lib/public-auth";
import { registerPublic } from "../auth/actions";
import { PendingSubmit } from "../pending-submit";
import { SignInForm } from "./form";
import { requestedSignInDestination } from "../../lib/sign-in-destination";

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
  const registrationOpen = publicRegistrationEnabled();
  const destination = requestedSignInDestination(next);
  const isAdmin = destination === "/admin";
  const isEducator = educator || destination === "/educator";
  const educatorSignIn = "/sign-in?next=%2Feducator";
  if (register && !registrationOpen)
    return (
      <p>
        Accounts are issued by invitation.{" "}
        <Link href={isEducator ? educatorSignIn : "/sign-in"}>Sign in</Link>
      </p>
    );

  return (
    <section className="panel auth-layout">
      <div className="stack">
        <p className="eyebrow">
          {isAdmin
            ? "For administrators"
            : isEducator
              ? "For educators"
              : "For learners"}
        </p>
        <h1>
          {register
            ? educator
              ? "Register as an educator"
              : "Create your learner account"
            : isAdmin
              ? "Administrator sign-in"
              : isEducator
                ? "Educator sign-in"
                : "Welcome back"}
        </h1>
        <p className="muted">
          {register
            ? "Create an account with your email and password. Email-based password recovery is unavailable."
            : isAdmin
              ? "Sign in with your authorized marketplace administrator account."
              : isEducator
                ? "Sign in to manage courses, submit checkpoints for review and see your earnings."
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
                <PendingSubmit busy="Creating account…">
                  Create account
                </PendingSubmit>
              </div>
            </form>
            <Link
              className="inline-link"
              href={isEducator ? educatorSignIn : "/sign-in"}
            >
              Already registered? Sign in
            </Link>
          </>
        ) : config ? (
          <>
            {status === "continue" && (
              <p role="status">
                We could not sign you in automatically. If you already have an
                account, sign in below. If your account was not created, return
                to registration and check your details.
              </p>
            )}
            <SignInForm
              url={config.url}
              publishableKey={config.key}
              next={destination}
            />
            {!isAdmin && (
              <div className="row">
                {registrationOpen && (
                  <Link
                    className="inline-link"
                    href={isEducator ? "/register?as=educator" : "/register"}
                  >
                    {isEducator
                      ? "Register as an educator"
                      : "Create a learner account"}
                  </Link>
                )}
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
