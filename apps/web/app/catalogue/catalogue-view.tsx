import { FragmentLink as Link } from "../fragment-link";
import type { readDiscovery } from "../../lib/discovery";
import { searchCourses } from "../../lib/course-search";
import { DiscoveryCourseCard } from "../discovery-course-card";

export type CatalogueQuery = {
  q?: string;
  preview?: string;
  sort?: string;
  category?: string;
};
export function CatalogueView({
  courses,
  source,
  query,
}: Awaited<ReturnType<typeof readDiscovery>> & { query: CatalogueQuery }) {
  const search =
    typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const preview = query.preview === "free";
  const priceSort = query.sort === "price";
  const categories = [
    ...new Set(
      courses.flatMap((course) => (course.category ? [course.category] : [])),
    ),
  ].sort();
  const category =
    typeof query.category === "string" && categories.includes(query.category)
      ? query.category
      : "";
  const results = searchCourses(courses, search)
    .filter(
      (course) =>
        (!preview || Boolean(course.previewHref)) &&
        (!category || course.category === category),
    )
    .sort((a, b) => {
      if (priceSort) {
        const left = BigInt(a.fullCents),
          right = BigInt(b.fullCents);
        if (left !== right) return left < right ? -1 : 1;
      }
      return a.displayTitle.localeCompare(b.displayTitle);
    });
  const refined = Boolean(search || preview || priceSort || category);

  return (
    <div className="discovery-catalogue catalogue-refined">
      <section className="catalogue-intro">
        <h1>Explore courses</h1>
        <p>
          Find a course that fits what you want to learn. Try a free preview and
          choose the checkpoints you need.
        </p>
      </section>
      {source !== "database" ? (
        <p className="notice" role="status">
          The catalogue is temporarily unavailable.
        </p>
      ) : (
        <>
          <div className="catalogue-controls">
            <div>
              <p className="catalogue-count">
                {courses.length}{" "}
                {courses.length === 1
                  ? "published course"
                  : "published courses"}
              </p>
              {refined && (
                <p className="micro muted">
                  {results.length} {results.length === 1 ? "result" : "results"}
                  {search && (
                    <>
                      {" "}
                      for <strong>“{search}”</strong>
                    </>
                  )}
                </p>
              )}
            </div>
            {courses.length > 0 && (
              <form
                action="/catalogue"
                className="catalogue-refine"
                aria-label="Refine course results"
              >
                {search && <input type="hidden" name="q" value={search} />}
                <label>
                  Preview
                  <select name="preview" defaultValue={preview ? "free" : ""}>
                    <option value="">All courses</option>
                    <option value="free">Free preview available</option>
                  </select>
                </label>
                {categories.length > 1 && (
                  <label>
                    Category
                    <select name="category" defaultValue={category}>
                      <option value="">All categories</option>
                      {categories.map((item) => (
                        <option value={item} key={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Sort by
                  <select
                    name="sort"
                    defaultValue={priceSort ? "price" : "title"}
                  >
                    <option value="title">Title A–Z</option>
                    <option value="price">Lowest full-course price</option>
                  </select>
                </label>
                <button type="submit" className="btn alt">
                  Apply
                </button>
              </form>
            )}
          </div>
          {refined && (
            <Link className="inline-link catalogue-clear" href="/catalogue">
              {preview || priceSort
                ? "Clear search and filters"
                : "Clear search"}
            </Link>
          )}
          {results.length === 0 ? (
            <div className="catalogue-empty panel" role="status">
              <h2>
                {courses.length
                  ? search
                    ? "No courses match your search."
                    : "No courses match these filters."
                  : "No published courses are available yet."}
              </h2>
              {courses.length > 0 && (
                <p className="muted">
                  Try a course topic or clear the filters to see the published
                  catalogue.
                </p>
              )}
            </div>
          ) : (
            <div
              className="discovery-list catalogue-cards"
              data-single={results.length === 1}
            >
              {results.map((course) => (
                <DiscoveryCourseCard
                  course={course}
                  key={course.id}
                  heading="h2"
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
