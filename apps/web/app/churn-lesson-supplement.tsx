import Image from "next/image";
import manifest from "../../../content/customer-churn/v1.0.0/manifest.json";
const codeExamples = {
  validate: {
    language: "SQLite",
    text: "SELECT COUNT(*) AS rows,\n       COUNT(DISTINCT customer_id) AS customers\nFROM clean_telecom;",
  },
  segments: {
    language: "SQLite",
    text: "WITH eligible AS (\n  SELECT contract_type, churned FROM clean_telecom\n)\nSELECT contract_type, COUNT(*) AS customers,\n       SUM(churned) AS churned,\n       1.0 * SUM(churned) / NULLIF(COUNT(*), 0) AS churn_rate\nFROM eligible\nGROUP BY contract_type;",
  },
  model: {
    language: "DAX",
    text: "Customers = DISTINCTCOUNT ( Telecom[customer_id] )\n\nChurned customers =\n  CALCULATE ( [Customers], KEEPFILTERS ( Telecom[churned] = 1 ) ) + 0\n\nChurn rate = DIVIDE ( [Churned customers], [Customers] )",
  },
};
const keyword =
  /^(?:SELECT|FROM|AS|WITH|GROUP BY|WHERE|COUNT|DISTINCT|SUM|NULLIF|DISTINCTCOUNT|CALCULATE|KEEPFILTERS|DIVIDE)$/i;

function CodeExample({ language, text }: { language: string; text: string }) {
  const tokens = text.split(
    /(\b(?:SELECT|FROM|AS|WITH|GROUP BY|WHERE|COUNT|DISTINCT|SUM|NULLIF|DISTINCTCOUNT|CALCULATE|KEEPFILTERS|DIVIDE)\b|\b\d+(?:\.\d+)?\b)/gi,
  );
  return (
    <figure className="lesson-code">
      <figcaption>{language} example</figcaption>
      <pre tabIndex={0}>
        <code>
          {tokens.map((token, i) => (
            <span
              className={
                keyword.test(token)
                  ? "lesson-keyword"
                  : /^\d/.test(token)
                    ? "lesson-number"
                    : undefined
              }
              key={i}
            >
              {token}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
}

function CohortTable() {
  return (
    <div
      className="lesson-table"
      tabIndex={0}
      role="region"
      aria-label="Example PivotTable output"
    >
      <table>
        <caption>Example PivotTable output · April 2025 cohort</caption>
        <thead>
          <tr>
            <th scope="col">Contract</th>
            <th scope="col">Customers</th>
            <th scope="col">Churned</th>
            <th scope="col">Churn rate</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["Month-to-month", "520", "157", "30.19%"],
            ["12-month", "304", "45", "14.80%"],
            ["24-month", "176", "23", "13.07%"],
          ].map(([label, customers, churned, rate]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{customers}</td>
              <td>{churned}</td>
              <td>{rate}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ChurnLessonSupplement({
  courseId,
  version,
  lessonId,
}: {
  courseId: string;
  version: string;
  lessonId: string;
}) {
  if (courseId !== manifest.course.id || version !== manifest.version)
    return null;
  const example = codeExamples[lessonId as keyof typeof codeExamples];
  return (
    <>
      {example && <CodeExample {...example} />}
      {lessonId === "metrics" && <CohortTable />}
      {lessonId === "report" && (
        <figure className="stack">
          <Image
            unoptimized
            src="/api/v1/course-resources/dashboard-image"
            alt="Reference Power BI layout with four KPI cards, two segment charts, and visible customer counts"
            width={1180}
            height={650}
            className="lesson-figure"
          />
          <figcaption className="muted micro">
            Visual reference using the verified April results. Build the
            interactive report in Power BI.
          </figcaption>
        </figure>
      )}
    </>
  );
}
