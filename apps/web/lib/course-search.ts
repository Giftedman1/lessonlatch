export type SearchableCourse = {
  slug: string;
  displayTitle: string;
  educator: string;
  keywords: string[];
};

const normalize = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

export function searchCourses<T extends SearchableCourse>(
  courses: T[],
  query: string,
) {
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  return courses.filter((course) => {
    const searchable = normalize(course.keywords.join(" "));
    return words.every((word) => searchable.includes(word));
  });
}
