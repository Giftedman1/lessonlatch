import { sameOrigin } from "../../../../../../lib/config";
import { serverSupabase } from "../../../../../../lib/supabase";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ assetId: string }> },
) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!sameOrigin(request)) {
    return Response.json({ error: "Forbidden" }, { status: 403, headers });
  }
  const { assetId } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(assetId)) {
    return Response.json(
      { error: "Asset not found" },
      { status: 404, headers },
    );
  }
  const client = await serverSupabase();
  if (!client)
    return Response.json(
      { error: "Storage unavailable" },
      { status: 503, headers },
    );
  if (!(await client.auth.getUser()).data.user) {
    return Response.json(
      { error: "Sign-in required" },
      { status: 401, headers },
    );
  }
  const { data, error } = await client.rpc("content_location", {
    asset: assetId,
  });
  if (error)
    return Response.json(
      { error: "Storage unavailable" },
      { status: 503, headers },
    );
  if (
    !data ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    data.bucket !== "lessonlatch-content" ||
    typeof data.key !== "string"
  ) {
    return Response.json(
      { error: "Asset not found" },
      { status: 404, headers },
    );
  }
  const expiresInSeconds = 60;
  const signed = await client.storage
    .from(data.bucket)
    .createSignedUrl(data.key, expiresInSeconds);
  if (signed.error || !signed.data)
    return Response.json(
      { error: "Storage unavailable" },
      { status: 503, headers },
    );
  return Response.json(
    { url: signed.data.signedUrl, expiresInSeconds },
    { headers },
  );
}
