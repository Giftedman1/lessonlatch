import { courseResourceResponse } from "../../../../../lib/course-resource-response";
import { flagshipCourse } from "../../../../../lib/course-registry";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ resource: string }> },
) {
  return courseResourceResponse(flagshipCourse.slug, (await params).resource);
}
