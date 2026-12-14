import "server-only";
import { flagshipCourse } from "./course-registry";

export type CourseCheckout =
  "simulation" | "pudge" | "actual-out-of-scope" | "ineligible" | "paused";

export function courseCheckout({
  courseId,
  published,
  accountMode,
  simulationOpen,
  pudgeOpen,
}: {
  courseId: string;
  published: boolean;
  accountMode?: "simulation" | "pudge";
  simulationOpen: boolean;
  pudgeOpen: boolean;
}): CourseCheckout {
  if (!published) return "paused";
  if (accountMode === "simulation")
    return simulationOpen ? "simulation" : "paused";
  if (accountMode !== "pudge") return "ineligible";

  // Mirror the course pinned by pudge_quote and pudge_scope for presentation.
  // Those server-side functions still authorize each account, slot and offer.
  if (courseId !== flagshipCourse.id) return "actual-out-of-scope";
  return pudgeOpen ? "pudge" : "paused";
}
