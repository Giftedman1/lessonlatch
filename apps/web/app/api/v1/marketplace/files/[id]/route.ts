import { createHash } from "node:crypto";
import { z } from "zod";
import {
  marketClient,
  marketResource,
  privateMarketStorage,
} from "../../../../../../lib/marketplace";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const id = z.uuid().safeParse((await params).id).data;
  const client = await marketClient();
  if (!id || !client) return new Response(null, { status: 404 });
  const result = await client.rpc("market_file", {
    file: id,
    draft_preview: new URL(request.url).searchParams.get("draft") === "1",
  });
  const file = marketResource.safeParse(result.data).data;
  if (!file || result.error) return new Response(null, { status: 404 });
  const storage = privateMarketStorage();
  if (!storage) return new Response(null, { status: 503 });
  const read = await storage.download(file.key);
  if (read.error || !read.data || read.data.size !== file.bytes)
    return new Response(null, { status: 503 });
  const bytes = await read.data.arrayBuffer();
  if (
    createHash("sha256").update(Buffer.from(bytes)).digest("hex") !==
    file.sha256
  )
    return new Response(null, { status: 503 });
  return new Response(bytes, {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.bytes),
      "Content-Disposition":
        (file.mime === "image/png" ? "inline" : "attachment") +
        '; filename="' +
        file.name +
        '"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Referrer-Policy": "no-referrer",
    },
  });
}
