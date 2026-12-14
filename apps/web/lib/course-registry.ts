import "server-only";
import { resolve } from "node:path";
import { courseRegistry } from "./course-package";
import proposedFiberCourse from "../../../content/fiber-micropayments/proposed-registration.json";

export const flagshipCourse = {
  id: "20000000-0000-4000-8000-000000000001",
  slug: "customer-churn-analysis",
  folder: "customer-churn",
  activeVersion: "1.0.0",
  sealSha256:
    "815094bee86b5a858d59ebf7288e62e1f4556b83b472ded829c4447113681829",
  legacy: { previewPath: "/preview", publicResources: ["preview-data"] },
  profile: {
    category: "Data and analytics",
    keywords: [
      "Excel",
      "SQL",
      "SQLite",
      "Power BI",
      "telecommunications",
      "retention",
      "portfolio",
    ],
    artwork: {
      source: "/ledger/cohorts.svg",
      variant: "telecom-case" as const,
      caption: "Telecommunications portfolio project",
    },
    tools: ["Excel", "SQL", "Power BI"],
    outcomes: [
      "Clean and validate a messy telecom customer extract in Excel and SQLite.",
      "Define voluntary churn and compare customer segments using SQL and an Excel PivotTable.",
      "Build a Power BI retention report with DAX measures tied to the right cohort.",
      "Use the analysis to propose a retention experiment and write a one-page executive brief.",
    ],
    audience:
      "For learners who want a practical portfolio project that connects data cleaning, analysis and a business decision.",
    prerequisites:
      "The free preview needs no specialist software. For the project, use desktop Excel with Power Query, a SQLite tool, and Power BI Desktop on Windows. Allow extra time for setup if these tools are new to you.",
    project:
      "HarborLine Mobile, a fictional telecommunications operator, needs to choose a retention pilot. Use synthetic customer data to make a recommendation the team can test.",
    deliverables: [
      { label: "Prepare", text: "Data quality log" },
      { label: "Explore", text: "SQLite query file" },
      {
        label: "Recommend",
        text: "Power BI dashboard · One-page executive brief",
      },
    ],
    resources:
      "The course includes synthetic data, an Excel workbook, SQLite exercises, DAX examples and portfolio templates. Start with the public five-row sample in the free preview.",
  },
};

export const fiberCourse = proposedFiberCourse;
const registrations =
  process.env.LESSONLATCH_FIBER_RELEASE_SEAL === fiberCourse.sealSha256
    ? [flagshipCourse, fiberCourse]
    : [flagshipCourse];
export const loadRegisteredCourse = courseRegistry(
  resolve(process.cwd(), "../../content"),
  registrations,
);

export function registeredSlug(courseId: string) {
  return registrations.find(({ id }) => id === courseId)?.slug;
}
