"use client";
import { createBrowserClient } from "@supabase/ssr";
import { signInInput } from "@lessonlatch/validation";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import type { Database } from "@lessonlatch/database";

export function SignInForm({
  url,
  publishableKey,
  register = false,
  next = "/account",
}: {
  url: string;
  publishableKey: string;
  register?: boolean;
  next?: string;
}) {
  const router = useRouter();
  const alert = useRef<HTMLParagraphElement>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  function reject(message: string) {
    setError(message);
    requestAnimationFrame(() => alert.current?.focus());
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const credentials = signInInput.safeParse({
      email: form.get("email"),
      password: form.get("password"),
    });
    setError("");
    setNotice("");
    if (!credentials.success) {
      reject("Enter a valid email address and password.");
      return;
    }
    setPending(true);
    try {
      const client = createBrowserClient<Database>(url, publishableKey);
      const result = register
        ? await client.auth.signUp(credentials.data)
        : await client.auth.signInWithPassword(credentials.data);
      if (result.error) {
        reject(
          register
            ? "We couldn’t create your account. Check the details you entered, or sign in if you already have an account."
            : "Sign-in failed. Check your email address and password.",
        );
        return;
      }
      if (register && !result.data.session) {
        setNotice("Check your email for a confirmation link, then sign in.");
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      reject(
        register
          ? "Registration is temporarily unavailable."
          : "Sign-in is temporarily unavailable.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={submit} className="stack" aria-busy={pending}>
      <p
        id="auth-error"
        className={error ? "notice error" : ""}
        role="alert"
        tabIndex={-1}
        hidden={!error}
        ref={alert}
      >
        {error}
      </p>
      <label htmlFor="email">Email</label>
      <input
        id="email"
        name="email"
        type="email"
        autoComplete="username"
        required
        aria-describedby={error ? "auth-error" : undefined}
      />
      <label htmlFor="password">Password</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete={register ? "new-password" : "current-password"}
        required
        aria-describedby={error ? "auth-error" : undefined}
      />
      {notice && (
        <p className="notice success" role="status">
          {notice}
        </p>
      )}
      <div>
        <button disabled={pending} type="submit" className="btn">
          {pending
            ? register
              ? "Creating account…"
              : "Signing in…"
            : register
              ? "Create account"
              : "Sign in"}
        </button>
      </div>
    </form>
  );
}
