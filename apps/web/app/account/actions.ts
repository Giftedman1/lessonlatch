"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { shannons } from "@lessonlatch/validation";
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
  const limit = shannons.safeParse(form.get("limit"));
  if (form.get("authorized") !== "yes" || !limit.success)
    redirect("/account?budget=invalid");
  const client = await serverSupabase();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/sign-in");
  const { error } = await client.rpc("authorize_budget", {
    limit_shannons: limit.data,
  });
  const next = form.get("next");
  if (
    !error &&
    typeof next === "string" &&
    /^\/courses\/[a-z0-9-]+$/.test(next)
  )
    redirect(next);
  redirect(
    error ? "/account?budget=rejected#budget" : "/account?budget=saved#budget",
  );
}

export async function completeOwnedCheckpoint(form: FormData) {
  const checkpoint = z.uuid().safeParse(form.get("checkpoint"));
  const slug = z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .safeParse(form.get("course"));
  if (!checkpoint.success || !slug.success)
    redirect("/account?progress=rejected");

  const client = await serverSupabase();
  if (!client || !(await client.auth.getUser()).data.user) redirect("/sign-in");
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

  const { error } = await client.rpc("set_checkpoint_progress", {
    checkpoint: checkpoint.data,
    completed: true,
  });
  const state = error ? "?progress=rejected" : "?progress=saved";
  if (fromAccount)
    redirect(
      error ? "/account?progress=rejected#progress" : "/account#progress",
    );
  if (fromWorkspace && release && part)
    redirect(lessonHref(release, part.key) + state + "#completion");
  redirect("/courses/" + slug.data + state + "#" + checkpoint.data);
}
