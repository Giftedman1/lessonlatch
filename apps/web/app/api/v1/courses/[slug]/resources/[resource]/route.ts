import { courseResourceResponse } from "../../../../../../../lib/course-resource-response";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  {
    params,
  }: {
    params: Promise<{ slug: string; resource: string }>;
  },
) {
  const { slug, resource } = await params;
  return courseResourceResponse(slug, resource);
}
