"use server";

import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../../lib/config";
import { redirect } from "next/navigation";
import { z } from "zod";
import { publicAuthEnabled } from "../../lib/public-auth";
import { authToken } from "../../lib/email-token";
import { serverSupabase } from "../../lib/supabase";

const emailSchema = z
  .email()
  .max(254)
  .transform((email) => email.toLowerCase());
const passwordSchema = z
  .string()
  .min(12)
  .max(72)
  .refine((password) => Buffer.byteLength(password) <= 72);

function ephemeralAuth() {
  const config = supabaseConfig();
  return (
    config &&
    createClient(config.url, config.key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
  );
}

export async function registerPublic(form: FormData) {
  if (!publicAuthEnabled()) redirect("/sign-in");
  const email = emailSchema.safeParse(form.get("email"));
  const password = passwordSchema.safeParse(form.get("password"));
  if (!email.success || !password.success) redirect("/register?status=invalid");
  const client = ephemeralAuth();
  if (client) {
    const result = await client.auth
      .signUp({ email: email.data, password: password.data })
      .catch(() => null);
    // Public mode requires email confirmation. Clear an unexpected auto-confirmed session.
    if (result?.data.session) await client.auth.signOut({ scope: "local" });
  }
  redirect("/register?status=check-email");
}

export async function requestRecovery(form: FormData) {
  if (!publicAuthEnabled()) redirect("/sign-in");
  const email = emailSchema.safeParse(form.get("email"));
  if (email.success) {
    const client = ephemeralAuth();
    await client?.auth.resetPasswordForEmail(email.data).catch(() => undefined);
  }
  redirect("/auth/recovery?status=check-email");
}

export async function confirmEmail(form: FormData) {
  if (!publicAuthEnabled()) redirect("/sign-in");
  const token = form.get("token");
  if (!authToken(token)) redirect("/auth/confirm?status=invalid");
  const client = await serverSupabase();
  const result = await client?.auth
    .verifyOtp({ token_hash: token, type: "email" })
    .catch(() => null);
  if (!result?.data.user?.email_confirmed_at)
    redirect("/auth/confirm?status=invalid");
  redirect("/account");
}

export async function replacePassword(form: FormData) {
  if (!publicAuthEnabled()) redirect("/sign-in");
  const token = form.get("token");
  const password = passwordSchema.safeParse(form.get("password"));
  if (
    !authToken(token) ||
    !password.success ||
    password.data !== form.get("repeat")
  )
    redirect("/auth/recovery?status=invalid");
  const client = ephemeralAuth();
  if (!client) redirect("/auth/recovery?status=invalid");
  const verified = await client.auth
    .verifyOtp({ token_hash: token, type: "recovery" })
    .catch(() => null);
  if (!verified?.data.session) redirect("/auth/recovery?status=invalid");
  const changed = await client.auth
    .updateUser({ password: password.data })
    .catch(() => null);
  await client.auth.signOut({
    scope: changed && !changed.error ? "global" : "local",
  });
  if (!changed || changed.error) redirect("/auth/recovery?status=invalid");
  redirect("/sign-in");
}

export async function createEducator(form: FormData) {
  if (!publicAuthEnabled()) redirect("/sign-in");
  const name = z.string().trim().min(2).max(100).safeParse(form.get("name"));
  if (!name.success) redirect("/educator/onboarding?status=invalid");
  const client = await serverSupabase();
  const user = await client?.auth.getUser();
  if (!user?.data.user?.email_confirmed_at)
    redirect("/sign-in?next=%2Feducator");
  const result = await client?.rpc("create_my_educator_profile", {
    display_name: name.data,
  });
  if (!result || result.error) redirect("/educator/onboarding?status=invalid");
  redirect("/educator");
}
