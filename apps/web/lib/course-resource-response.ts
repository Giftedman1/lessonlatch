import { readCourseRelease, readCourseResource } from "./course-release";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const contentTypes = {
  csv: "text/csv; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  sql: "text/plain; charset=utf-8",
  json: "application/json",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  dax: "text/plain; charset=utf-8",
  png: "image/png",
  txt: "text/plain; charset=utf-8",
};

export async function courseResourceResponse(slug: string, resourceId: string) {
  const release = await readCourseRelease(slug);
  if (!release) return new Response(null, { status: 404, headers });
  const result = await readCourseResource(release, resourceId);
  if (result.status === 307)
    return new Response(null, {
      status: 307,
      headers: { ...headers, Location: result.location },
    });
  if (result.status !== 200)
    return new Response(null, { status: result.status, headers });
  const { resource, bytes } = result;
  return new Response(bytes, {
    headers: {
      ...headers,
      "Content-Type": contentTypes[resource.format],
      "Content-Disposition":
        (resource.format === "png" ? "inline" : "attachment") +
        '; filename="' +
        resource.file.split("/").at(-1) +
        '"',
    },
  });
}
