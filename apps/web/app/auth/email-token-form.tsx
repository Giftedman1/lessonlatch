"use client";

import { authToken } from "../../lib/email-token";
import { confirmEmail, replacePassword } from "./actions";

export function EmailTokenForm({ recovery = false }: { recovery?: boolean }) {
  async function submit(form: FormData) {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const tokens = fragment.getAll("token");
    if (tokens.length === 1 && authToken(tokens[0]))
      form.set("token", tokens[0]);
    // Keep bearer tokens out of HTTP URLs and remove the fragment before submitting.
    if (fragment.has("token"))
      window.history.replaceState(
        window.history.state,
        "",
        window.location.pathname,
      );
    await (recovery ? replacePassword(form) : confirmEmail(form));
  }

  return (
    <form action={submit} className="stack">
      {recovery && (
        <>
          <label htmlFor="new-password">New password</label>
          <input
            id="new-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
          />
          <label htmlFor="repeat-password">Repeat new password</label>
          <input
            id="repeat-password"
            name="repeat"
            type="password"
            autoComplete="new-password"
            required
            minLength={12}
            maxLength={72}
          />
        </>
      )}
      <div>
        <button className="btn">
          {recovery ? "Save new password" : "Confirm email"}
        </button>
      </div>
    </form>
  );
}
