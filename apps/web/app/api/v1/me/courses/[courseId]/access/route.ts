import { z } from "zod";
import { librarySchema } from "../../../../../../../lib/library";
import { serverSupabase } from "../../../../../../../lib/supabase";

const headers = { "Cache-Control": "private, no-store" };
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ courseId: string }> },
) {
  const { courseId } = await params;
  if (!z.uuid().safeParse(courseId).success)
    return Response.json(
      { error: "Course not found" },
      { status: 404, headers },
    );
  const supabase = await serverSupabase();
  if (!supabase || !(await supabase.auth.getUser()).data.user) {
    return Response.json(
      { error: "Sign-in required" },
      { status: 401, headers },
    );
  }
  const { data, error } = await supabase.rpc("my_learning_library");
  const library = librarySchema.safeParse(data);
  if (error || !library.success)
    return Response.json(
      { error: "Course access unavailable" },
      { status: 503, headers },
    );
  const course = library.data.find((item) => item.courseId === courseId);
  if (!course)
    return Response.json(
      { error: "Course access not found" },
      { status: 404, headers },
    );
  return Response.json(
    {
      ...course,
      ownedCheckpointIds: course.checkpoints.map((item) => item.id),
    },
    { headers },
  );
}
