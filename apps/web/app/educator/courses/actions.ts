"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  marketClient,
  draftDocument,
  draftView,
} from "../../../lib/marketplace";
import { validateMarketUpload } from "../../../lib/marketplace-file-input";
import type { Json } from "@lessonlatch/database";

const draftId = z.uuid();
const revision = z.coerce.number().int().min(1).max(2147483647);
const operations = z.enum([
  "new",
  "save",
  "profile",
  "submit",
  "revise",
  "remove_file",
]);
const base = "/educator/courses";

export async function manageCourse(form: FormData) {
  const op = operations.safeParse(form.get("op"));
  const id = draftId.safeParse(form.get("id")).data;
  const expected = revision.safeParse(form.get("revision") ?? undefined).data;
  const url = id ? base + "/" + id : base;
  const client = await marketClient();
  if (!op.success || !client) redirect(base + "?status=denied");
  let input: Json = {};
  if (op.data === "save") {
    const raw = form.get("document");
    if (typeof raw !== "string" || Buffer.byteLength(raw) > 240000)
      redirect(url + "?status=invalid");
    try {
      input = draftDocument.parse(JSON.parse(raw));
    } catch {
      redirect(url + "?status=invalid");
    }
  }
  if (op.data === "remove_file")
    input = { file: String(form.get("file") ?? "") };
  if (op.data === "profile")
    input = {
      name: String(form.get("name") ?? ""),
      bio: String(form.get("bio") ?? ""),
      expertise: String(form.get("expertise") ?? ""),
    };
  const result = await client.rpc("market_author", {
    operation: op.data,
    draft: id,
    expected,
    input,
  });
  if (result.error)
    redirect(
      (op.data === "profile"
        ? base + "?view=profile&status="
        : url + "?status=") +
        (result.error.code === "40001"
          ? "stale"
          : result.error.code === "23505"
            ? "slug"
            : "rejected"),
    );
  const next = z.object({ id: draftId }).safeParse(result.data).data?.id;
  redirect(
    op.data === "profile"
      ? base + "?view=profile&status=saved"
      : (next ? base + "/" + next : base) + "?status=saved",
  );
}

export async function uploadResource(form: FormData) {
  const id = draftId.safeParse(form.get("id")).data;
  const expected = revision.safeParse(form.get("revision")).data;
  if (!id || !expected) redirect(base + "?status=invalid");
  const url = base + "/" + id;
  const client = await marketClient();
  const file = form.get("file");
  const slot = form.get("slot");
  if (
    !client ||
    !(file instanceof File) ||
    file.size > 512000 ||
    (slot !== "cover" && !draftId.safeParse(slot).success)
  )
    redirect(url + "?status=upload");
  const permission = await client.rpc("market_workspace", {
    kind: "draft",
    target: id,
  });
  const draft = draftView.safeParse(permission.data).data;
  if (
    !draft ||
    !["draft", "rejected"].includes(draft.stage) ||
    draft.revision !== expected
  )
    redirect(url + "?status=denied");
  const doc = draftDocument.safeParse(draft.document).data;
  if (slot !== "cover" && !doc?.parts.some((part) => part.key === slot))
    redirect(url + "?status=upload");
  const data = Buffer.from(await file.arrayBuffer());
  const checked = validateMarketUpload(
    file.name,
    file.type,
    data,
    slot === "cover",
  );
  if (!checked) redirect(url + "?status=upload");
  const resource = randomUUID();
  const metadata = {
    draft: id,
    expected,
    file: resource,
    slot: String(slot),
    filename: file.name,
    mime: checked.mime,
    size: data.length,
    checksum: checked.sha256,
  };
  const prepared = await client.rpc("market_prepare_upload", metadata);
  if (prepared.error || !prepared.data) redirect(url + "?status=upload");
  const uploaded = await client.storage
    .from("lessonlatch-marketplace")
    .upload(prepared.data, data, {
      contentType: checked.mime,
      upsert: false,
      cacheControl: "0",
    });
  if (uploaded.error) redirect(url + "?status=upload");
  const attached = await client.rpc("market_attach", metadata);
  // An ambiguous attachment may already have committed. Retain its object for audited cleanup.
  if (attached.error) redirect(url + "?status=upload");
  redirect(url + "?status=uploaded");
}
