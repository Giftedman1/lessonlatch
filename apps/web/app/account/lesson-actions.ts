"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { marketClient } from "../../lib/marketplace";
import { readLessonProgress } from "../../lib/lesson-progress";

export async function recordLesson(form: FormData) {
  const client = await marketClient();
  if (!client) redirect("/account");
  if (!(await client.auth.getUser()).data.user) redirect("/sign-in");
  const part = z.uuid().safeParse(form.get("checkpoint")).data;
  const lesson = z
    .string()
    .regex(/^[a-z0-9-]{1,100}$/)
    .safeParse(form.get("lesson")).data;
  const change = z
    .enum(["resume", "undo", "complete"])
    .safeParse(form.get("change")).data;
  if (!part || !lesson || !change) redirect("/account?lesson=unavailable");
  const result = await client.rpc("record_market_lesson", {
    part,
    lesson_key: lesson,
    ...(change === "resume" ? {} : { finished: change === "complete" }),
  });
  if (result.error) redirect("/account?lesson=unavailable");
  const item = (await readLessonProgress(part))?.find(
    (row) => row.lesson === lesson,
  );
  revalidatePath("/account");
  if (item) revalidatePath(item.href.split("#")[0]!);
  redirect(item?.href ?? "/account");
}
