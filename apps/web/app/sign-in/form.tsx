"use client";

import { createBrowserClient } from "@supabase/ssr";
import { signInInput } from "@lessonlatch/validation";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import type { Database } from "@lessonlatch/database";

const subscribeToHydration = () => () => {};

export function SignInForm({
  url,
  publishableKey,
  next,
}: {
  url: string;
  publishableKey: string;
  next?: string;
}) {
  const router = useRouter();
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  const alert = useRef<HTMLParagraphElement>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  function reject(message: string) {
    setError(message);
    requestAnimationFrame(() => alert.current?.focus());
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hydrated || pending) return;
    const form = new FormData(event.currentTarget);
    const credentials = signInInput.safeParse({
      email: form.get("email"),
      password: form.get("password"),
    });
    setError("");
    if (!credentials.success) {
      reject("Enter a valid email address and password.");
      return;
    }
    setPending(true);
    try {
      const client = createBrowserClient<Database>(url, publishableKey);
      const result = await client.auth.signInWithPassword(credentials.data);
      if (result.error) {
        reject("Sign-in failed. Check your email address and password.");
        return;
      }
      router.replace(
        "/sign-in/continue" + (next ? "?next=" + encodeURIComponent(next) : ""),
      );
      router.refresh();
    } catch {
      reject("Sign-in is temporarily unavailable.");
    } finally {
      setPending(false);
    }
  }
  return (
    <form method="post" onSubmit={submit} className="stack" aria-busy={pending}>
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
        autoComplete="current-password"
        required
        aria-describedby={error ? "auth-error" : undefined}
      />
      <div>
        <button disabled={!hydrated || pending} type="submit" className="btn">
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </div>
    </form>
  );
}
