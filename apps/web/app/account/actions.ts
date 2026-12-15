"use server";

import { checkoutSandbox } from "@lessonlatch/database/checkout-sandbox";
import { redirect } from "next/navigation";
import { z } from "zod";
import { shannons } from "@lessonlatch/validation";
import { simulationQuery } from "@lessonlatch/database/connection";
import { accountWritesEnabled } from "../../lib/config";
import { sandboxMember } from "../../lib/simulation";
import {
  budgetAccountHref,
  budgetReturnCourse,
  learningBudgetShannons,
} from "../../lib/learning-budget";
import { serverSupabase } from "../../lib/supabase";
import { readCatalog } from "../../lib/catalog";
import {
  courseCheckpoint,
  lessonHref,
  readCourseRelease,
} from "../../lib/course-release";

export async function signOut(form?: FormData) {
  const client = await serverSupabase();
  if (client) await client.auth.signOut();
  const next = form?.get("next");
  if (typeof next === "string" && /^\/courses\/[a-z0-9-]+$/.test(next))
    redirect("/sign-in?next=" + encodeURIComponent(next));
  redirect("/sign-in");
}

export async function authorizeBudget(form: FormData) {
  const next = budgetReturnCourse(form.get("next"));
  const accountWritable = accountWritesEnabled();
  if (!accountWritable && checkoutSandbox().mode !== "sandbox")
    redirect(budgetAccountHref(next, "closed"));
  const legacyLimit = form.has("limitCkb")
    ? undefined
    : shannons.safeParse(form.get("limit"));
  const limit = legacyLimit?.success
    ? legacyLimit.data
    : learningBudgetShannons(form.get("limitCkb"));
  if (form.get("authorized") !== "yes" || limit === null)
    redirect(budgetAccountHref(next, "invalid"));
  const client = await serverSupabase();
  const user = client ? (await client.auth.getUser()).data.user : null;
  if (!user) redirect("/sign-in");
  if (!accountWritable && !(await sandboxMember(user.id)))
    redirect(budgetAccountHref(next, "closed"));
  try {
    await simulationQuery("authorizeBudget", [user.id, limit]);
  } catch {
    redirect(budgetAccountHref(next, "rejected"));
  }
  if (next) redirect(next + "?budget=saved#curriculum");
  redirect(budgetAccountHref(undefined, "saved"));
}

export async function completeOwnedCheckpoint(form: FormData) {
  if (!accountWritesEnabled()) redirect("/account?progress=closed#progress");
  const checkpoint = z.uuid().safeParse(form.get("checkpoint"));
  const slug = z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .safeParse(form.get("course"));
  if (!checkpoint.success || !slug.success)
    redirect("/account?progress=rejected");

  const client = await serverSupabase();
  const user = client ? (await client.auth.getUser()).data.user : null;
  if (!user) redirect("/sign-in");
  const [catalogue, release] = await Promise.all([
    readCatalog(),
    readCourseRelease(slug.data),
  ]);
  const course = catalogue.courses.find((item) => item.slug === slug.data);
  const published = course?.checkpoints.find(
    (part) => part.id === checkpoint.data,
  );
  const part =
    release && release.course.id === course?.id
      ? courseCheckpoint(release, checkpoint.data)
      : undefined;
  const fromWorkspace = form.get("workspace") === "yes";
  const fromAccount = form.get("preview") === "yes";
  if (
    !published ||
    (fromAccount && !published.preview) ||
    (fromWorkspace && !part) ||
    (part && (part.key === release?.previewKey) !== published.preview)
  )
    redirect("/account?progress=rejected");

  let error = false;
  try {
    await simulationQuery("setCheckpointProgress", [user.id, checkpoint.data]);
  } catch {
    error = true;
  }
  const state = error ? "?progress=rejected" : "?progress=saved";
  if (fromAccount)
    redirect(
      error ? "/account?progress=rejected#progress" : "/account#progress",
    );
  if (fromWorkspace && release && part)
    redirect(lessonHref(release, part.key) + state + "#completion");
  redirect("/courses/" + slug.data + state + "#" + checkpoint.data);
}
