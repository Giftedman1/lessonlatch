import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cache } from "react";
import { z } from "zod";
import { supabaseConfig } from "./config";
import { marketplaceEnabled } from "./public-auth";
import { serverSupabase } from "./supabase";

const lesson = z.object({ title: z.string(), body: z.string() });
export const draftDocument = z.object({
  slug: z.string().max(70),
  title: z.string().max(120),
  summary: z.string().max(4000),
  objectives: z.string().max(4000),
  category: z.string().max(80),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]),
  parts: z
    .array(
      z.object({
        key: z.uuid(),
        title: z.string().max(120),
        summary: z.string().max(1200),
        preview: z.boolean(),
        cents: z.string().regex(/^\d{1,6}$/),
        shannons: z.string().regex(/^\d{1,15}$/),
        lessons: z
          .array(
            lesson.extend({
              title: z.string().max(120),
              body: z.string().max(16000),
            }),
          )
          .max(12),
      }),
    )
    .max(12),
});
export type DraftDocument = z.infer<typeof draftDocument>;
export const blankDocument: DraftDocument = {
  slug: "",
  title: "",
  summary: "",
  objectives: "",
  category: "",
  difficulty: "Beginner",
  parts: [],
};
const fileView = z.object({ id: z.uuid(), name: z.string() });
export const draftView = z.object({
  id: z.uuid(),
  revision: z.number().int(),
  stage: z.enum(["draft", "submitted", "rejected", "published"]),
  feedback: z.string(),
  document: z.record(z.string(), z.unknown()),
  files: z.array(fileView.extend({ slot: z.string(), mime: z.string() })),
});
export const educatorView = z.object({
  profile: z.object({
    name: z.string(),
    bio: z.string(),
    expertise: z.string(),
  }),
  drafts: z.array(
    z.object({
      id: z.uuid(),
      revision: z.number(),
      stage: z.string(),
      title: z.string().nullable(),
      feedback: z.string(),
      slug: z.string().nullable(),
      listed: z.boolean().nullable(),
      salesSuspended: z.boolean().nullable(),
    }),
  ),
});
export const adminView = z.object({
  queue: z.array(
    z.object({
      id: z.uuid(),
      revision: z.number(),
      title: z.string(),
      educator: z.string(),
    }),
  ),
  releases: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      listed: z.boolean(),
      salesSuspended: z.boolean(),
    }),
  ),
  accounts: z.array(
    z.object({
      id: z.uuid(),
      email: z.string().nullable(),
      suspended: z.boolean(),
      admin: z.boolean(),
    }),
  ),
  exceptions: z.array(
    z.object({
      id: z.uuid(),
      course: z.string(),
      status: z.string(),
      principal: z.string(),
      feeCap: z.string(),
    }),
  ),
  paymentOpen: z.boolean(),
});
const publicCourse = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  category: z.string(),
  difficulty: z.string(),
  objectives: z.string(),
  educator: z.string(),
  bio: z.string(),
  expertise: z.string(),
  salesSuspended: z.boolean(),
  cover: z.uuid(),
  parts: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      summary: z.string(),
      preview: z.boolean(),
      cents: z.string(),
      shannons: z.string(),
    }),
  ),
});
export const marketPart = z.object({
  title: z.string(),
  slug: z.string(),
  partTitle: z.string(),
  preview: z.boolean(),
  lessons: z.array(lesson),
  files: z.array(fileView),
});
export const marketResource = z.object({
  key: z
    .string()
    .regex(/^[a-f0-9-]{36}\/[a-f0-9-]{36}\/[a-f0-9]{64}-\d{1,6}\.(txt|png)$/),
  mime: z.enum(["image/png", "text/plain"]),
  name: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/),
  bytes: z.number().int().min(1).max(512000),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
export const ownedRoutes = z.array(
  z.object({ courseId: z.uuid(), slug: z.string(), checkpointId: z.uuid() }),
);
export const marketRole = z.object({
  admin: z.boolean(),
  educator: z.boolean(),
});

export async function marketClient() {
  return marketplaceEnabled() ? serverSupabase() : null;
}

export const readMarketCourse = cache(async (slug: string) => {
  const client = await marketClient();
  const result = await client?.rpc("market_content", { slug });
  return result?.error ? undefined : publicCourse.safeParse(result?.data).data;
});

export function privateMarketStorage() {
  const url = supabaseConfig()?.url;
  const key = process.env.LESSONLATCH_MARKETPLACE_STORAGE_KEY;
  if (!marketplaceEnabled() || !url || !key) return null;
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }).storage.from("lessonlatch-marketplace");
}

const sponsoredBudget = z.object({
  limit: z.string().regex(/^\d+$/).nullable(),
  held: z.string().regex(/^\d+$/),
  settled: z.string().regex(/^\d+$/),
  available: z.string().regex(/^\d+$/),
  maximum: z.string().regex(/^\d+$/),
  authorized: z.boolean(),
});
export async function marketCheckoutState(course: string) {
  const client = await marketClient();
  if (!client) return undefined;
  const [availability, budget] = await Promise.all([
    client.rpc("market_checkout_available", { course }),
    client.rpc("market_learning_budget"),
  ]);
  return availability.data === true && !budget.error
    ? sponsoredBudget.safeParse(budget.data).data
    : undefined;
}
