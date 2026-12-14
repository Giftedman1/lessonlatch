import { readDiscovery } from "../../lib/discovery";
import { CatalogueView, type CatalogueQuery } from "./catalogue-view";
import "../course-discovery.css";

export const metadata = {
  title: "Explore courses",
  openGraph: {
    title: "Explore courses | LessonLatch",
    description:
      "Browse courses with free previews and flexible checkpoint purchases.",
  },
  description:
    "Find a LessonLatch course and preview what you’ll learn before choosing checkpoints.",
};
export const dynamic = "force-dynamic";

export default async function Catalogue({
  searchParams,
}: {
  searchParams: Promise<CatalogueQuery>;
}) {
  const [catalogue, query] = await Promise.all([readDiscovery(), searchParams]);
  return <CatalogueView {...catalogue} query={query} />;
}
