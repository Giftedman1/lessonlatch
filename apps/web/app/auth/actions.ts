"use server";

import { createClient } from "@supabase/supabase-js";
import { supabaseConfig } from "../../lib/config";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  authEmailWorkflows,
  publicAuthEnabled,
  publicRegistrationEnabled,
} from "../../lib/public-auth";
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
  if (!publicRegistrationEnabled())
    redirect(
      form.get("as") === "educator" ? "/sign-in?next=%2Feducator" : "/sign-in",
    );
  const email = emailSchema.safeParse(form.get("email"));
  const password = passwordSchema.safeParse(form.get("password"));
  const educator = form.get("as") === "educator";
  const registration = educator ? "/register?as=educator&" : "/register?";
  if (!email.success || !password.success)
    redirect(registration + "status=invalid");
  const client = await serverSupabase();
  if ((await client?.auth.getUser())?.data.user) redirect("/sign-in/continue");
  const result = await client?.auth
    .signUp({
      email: email.data,
      password: password.data,
      options: {
        data: { lessonlatch_workspace: educator ? "educator" : "learner" },
      },
    })
    .catch(() => null);
  if (
    !result?.error &&
    result?.data.session &&
    (await client?.auth.getUser())?.data.user
  )
    redirect(educator ? "/educator/onboarding" : "/account");
  if (authEmailWorkflows() && result?.data.user && !result.error)
    redirect(registration + "status=check-email");
  redirect(
    "/sign-in?registration=continue" + (educator ? "&next=%2Feducator" : ""),
  );
}
export async function requestRecovery(form: FormData) {
  if (!authEmailWorkflows()) redirect("/sign-in");
  const email = emailSchema.safeParse(form.get("email"));
  if (email.success) {
    const client = ephemeralAuth();
    await client?.auth.resetPasswordForEmail(email.data).catch(() => undefined);
  }
  redirect("/auth/recovery?status=check-email");
}

export async function confirmEmail(form: FormData) {
  if (!authEmailWorkflows()) redirect("/sign-in");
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
  if (!authEmailWorkflows()) redirect("/sign-in");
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
  if (!user?.data.user || user.data.user.is_anonymous)
    redirect("/sign-in?next=%2Feducator");
  const result = await client?.rpc("create_my_educator_profile", {
    display_name: name.data,
  });
  if (!result || result.error) redirect("/educator/onboarding?status=invalid");
  refresh();
  redirect("/educator");
}

export async function changePassword(form: FormData) {
  if (!publicAuthEnabled()) redirect("/sign-in");
  const current = z.string().min(1).max(72).safeParse(form.get("current"));
  const password = passwordSchema.safeParse(form.get("password"));
  if (
    !current.success ||
    !password.success ||
    password.data !== form.get("repeat")
  )
    redirect("/account/security?status=invalid");
  const session = await serverSupabase();
  const user = (await session?.auth.getUser())?.data.user;
  if (!user?.email || user.is_anonymous) redirect("/sign-in");
  const auth = ephemeralAuth();
  const verified = await auth?.auth.signInWithPassword({
    email: user.email,
    password: current.data,
  });
  if (!verified?.data.user || verified.data.user.id !== user.id)
    redirect("/account/security?status=invalid");
  const result = await auth?.auth.updateUser({ password: password.data });
  if (!result || result.error) redirect("/account/security?status=invalid");
  await session?.auth.signOut({ scope: "global" });
  redirect("/sign-in");
}
