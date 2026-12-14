import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

const read = (file) =>
  readFileSync(new URL("../" + file, import.meta.url), "utf8");
const parse = (file) => {
  const [first, ...lines] = read(file).trimEnd().split(/\r?\n/);
  return {
    columns: first.split(","),
    rows: lines.map((line) => line.split(",")),
  };
};
const raw = parse("data/raw.csv");
const clean = parse("data/clean.csv");
const answers = JSON.parse(read("data/answers.json"));
const defects = JSON.parse(read("data/defects.json"));
const db = new DatabaseSync(":memory:");
db.exec(
  "CREATE TABLE raw_telecom (" +
    raw.columns.map((name) => name + " TEXT").join(",") +
    ")",
);
const insert = db.prepare(
  "INSERT INTO raw_telecom VALUES (" +
    raw.columns.map(() => "?").join(",") +
    ")",
);
for (const row of raw.rows) {
  assert.equal(row.length, raw.columns.length);
  insert.run(...row);
}
db.exec(read("resources/clean.sql"));
const rows = db
  .prepare("SELECT * FROM clean_telecom ORDER BY customer_id")
  .all();
assert.deepEqual(
  rows.map((row) => clean.columns.map((key) => String(row[key] ?? ""))),
  clean.rows,
  "SQL clean output",
);
const queries = (file) =>
  Object.fromEntries(
    [
      ...read(file).matchAll(
        /^-- @query (\w+)\n([\s\S]*?)(?=^-- @query |$(?![\s\S]))/gm,
      ),
    ].map(([, name, query]) => [
      name,
      db
        .prepare(query)
        .all()
        .map((row) => ({ ...row })),
    ]),
  );
const audit = queries("resources/validation.sql");
assert.deepEqual(audit.raw, [{ rows: 1025, customers: 1000, excess: 25 }]);
assert.deepEqual(audit.duplicates, [{ duplicate_keys: 25 }]);
assert.deepEqual(audit.quality, [
  {
    rows: 1000,
    customers: 1000,
    unknown_usage: 12,
    unknown_satisfaction: 24,
    invalid_rows: 0,
  },
]);
const rawRows = raw.rows.map((row) =>
  Object.fromEntries(raw.columns.map((key, index) => [key, row[index]])),
);
const observedCounts = {
  repeated_records: rawRows.filter((r) => r.source_row_id.startsWith("D"))
    .length,
  older_conflicting_records: rawRows.filter((r) =>
    r.source_row_id.startsWith("H"),
  ).length,
  missing_usage: rawRows.filter((r) => r.data_usage_gb === "N/A").length,
  missing_satisfaction: rawRows.filter((r) =>
    ["unknown", " "].includes(r.satisfaction_score),
  ).length,
  plan_case_padding: rawRows.filter((r) => r.plan !== r.plan.trim()).length,
  contract_case_padding: rawRows.filter(
    (r) => r.contract_type !== r.contract_type.trim(),
  ).length,
  payment_case_padding: rawRows.filter(
    (r) => r.payment_method !== r.payment_method.trim(),
  ).length,
  formatted_currency_fields: rawRows.filter((r) =>
    r.monthly_charge_cents.startsWith("USD "),
  ).length,
  us_date_strings: rawRows.filter((r) => r.activated_on.includes("/")).length,
  yes_no_outcomes: rawRows.filter((r) => ["Yes", "No"].includes(r.churned))
    .length,
  usage_unit_strings: rawRows.filter((r) => r.data_usage_gb.endsWith(" GB"))
    .length,
};
for (const [key, count] of Object.entries(observedCounts))
  assert.equal(count, defects[key], key);
const actual = queries("resources/eda-solutions.sql");
assert.deepEqual(actual.totals, [answers.totals]);
assert.deepEqual(actual.empty_filter, [answers.empty_filter]);
for (const [key, expected] of Object.entries(answers.groups)) {
  assert.deepEqual(
    Object.fromEntries(
      actual[key].map(({ segment, ...metrics }) => [segment, metrics]),
    ),
    expected,
    key,
  );
}
const ranking = Object.entries(answers.groups.contract_type)
  .filter(([, row]) => row.customers >= 30)
  .sort(([, a], [, b]) => b.churned - a.churned);
assert.deepEqual(
  actual.ranked_opportunities.map((r) => [r.segment, r.customers, r.churned]),
  ranking.map(([name, r]) => [name, r.customers, r.churned]),
);
assert.equal(actual.ranked_opportunities[0].outreach_rank, 1);
db.close();
console.log(
  "Verified 1,025/1,000 grain, all defect counts, SQL cleaning parity, nine segmentation tables, empty denominator and window ranking.",
);
