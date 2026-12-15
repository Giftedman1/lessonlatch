import "server-only";
import { z } from "zod";
import { marketClient } from "./marketplace";

const rows = z.array(
  z.object({
    checkpointId: z.uuid(),
    courseId: z.uuid(),
    lesson: z.string(),
    completed: z.boolean(),
    title: z.string(),
    checkpointTitle: z.string(),
    href: z
      .string()
      .regex(
        /^\/courses\/[a-z0-9-]+\/(?:preview|learn\/[a-z0-9-]+)#[a-z0-9-]+$/,
      ),
  }),
);

export async function readLessonProgress(checkpoint?: string) {
  const client = await marketClient();
  if (!client) return null;
  const response = await client.rpc(
    "market_lesson_progress",
    checkpoint ? { part: checkpoint } : {},
  );
  return response.error ? null : (rows.safeParse(response.data).data ?? null);
}
