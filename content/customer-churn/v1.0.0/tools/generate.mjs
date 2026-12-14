import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const seed = 20251204;
const asOf = "2025-03-31";
const columns = [
  "customer_id",
  "age",
  "region",
  "activated_on",
  "tenure_months",
  "snapshot_date",
  "plan",
  "contract_type",
  "monthly_charge_cents",
  "payment_method",
  "internet_service",
  "data_usage_gb",
  "support_contacts",
  "late_payments",
  "service_interruptions",
  "satisfaction_score",
  "churned",
  "churn_date",
];
let state = seed >>> 0;
function random() {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return (state >>> 0) / 4294967296;
}
const pick = (values) => values[Math.floor(random() * values.length)];
const integer = (min, max) => min + Math.floor(random() * (max - min + 1));
const bounded = (x, min, max) => Math.max(min, Math.min(max, x));
const weighted = (values, first, second) => {
  const p = random();
  return p < first ? values[0] : p < first + second ? values[1] : values[2];
};
const noise = () => random() + random() + random() + random() - 2;
const pad = (n) => String(n).padStart(2, "0");
const date = (value) => value.toISOString().slice(0, 10);
const entities = Array.from({ length: 1000 }, (_, i) => {
  const age = bounded(Math.round(46 + 22 * noise()), 18, 85);
  const customer_id = "T" + String(i + 1).padStart(4, "0");
  const region = pick(["Central", "Coastal", "Lake", "Metro", "Highlands"]);
  const tenure_months = Math.floor(96 * random() ** 1.7);
  const activated_on = date(
    new Date(Date.UTC(2025, 2 - tenure_months, integer(1, 28))),
  );
  const plan = weighted(["Starter", "Standard", "Plus"], 0.31, 0.48);
  const contract_type = weighted(
    ["Month-to-month", "12-month", "24-month"],
    tenure_months < 12 ? 0.74 : 0.46,
    tenure_months < 12 ? 0.17 : 0.34,
  );
  const internet_service =
    plan === "Plus"
      ? pick(["Fiber", "Fiber", "DSL"])
      : weighted(["DSL", "Fiber", "Mobile only"], 0.38, 0.38);
  const payment_method = weighted(
    ["Automatic debit", "Card", "Manual transfer"],
    contract_type === "Month-to-month" ? 0.4 : 0.63,
    0.25,
  );
  const monthly_charge_cents =
    { Starter: 3500, Standard: 5500, Plus: 7900 }[plan] +
    (internet_service === "Fiber"
      ? 800
      : internet_service === "Mobile only"
        ? -600
        : 0) +
    integer(0, 12) * 100 -
    (contract_type === "24-month" ? 500 : 0);
  const interruptions = bounded(
    Math.floor(random() ** 1.65 * (internet_service === "DSL" ? 8 : 6)),
    0,
    7,
  );
  const contacts = bounded(
    Math.floor(random() ** 1.8 * 5 + interruptions * 0.45),
    0,
    8,
  );
  const late_payments = bounded(
    Math.floor(random() ** (payment_method === "Manual transfer" ? 2 : 4) * 4),
    0,
    3,
  );
  const satisfaction = bounded(
    Math.round(4.8 - interruptions * 0.33 - contacts * 0.21 + noise() * 1.5),
    1,
    5,
  );
  const usage =
    Math.round(
      10 *
        (5 +
          (plan === "Plus" ? 210 : plan === "Starter" ? 68 : 128) *
            random() ** 0.9),
    ) / 10;
  const score =
    -2.7 +
    (contract_type === "Month-to-month"
      ? 0.75
      : contract_type === "24-month"
        ? -0.24
        : 0) +
    (tenure_months < 12 ? 0.48 : -0.12) +
    0.17 * interruptions +
    0.14 * contacts +
    0.24 * late_payments +
    0.26 * (3 - satisfaction) +
    (monthly_charge_cents - 5500) / 15000 +
    noise() * 0.33;
  const churned = random() < 1 / (1 + Math.exp(-score)) ? 1 : 0;
  return {
    customer_id,
    age,
    region,
    activated_on,
    tenure_months,
    snapshot_date: asOf,
    plan,
    contract_type,
    monthly_charge_cents,
    payment_method,
    internet_service,
    data_usage_gb: i < 12 ? "" : usage,
    support_contacts: contacts,
    late_payments,
    service_interruptions: interruptions,
    satisfaction_score: i >= 12 && i < 36 ? "" : satisfaction,
    churned,
    churn_date: churned ? "2025-04-" + pad(integer(1, 30)) : "",
  };
});

const raw = entities.map((row, i) => {
  const copy = {
    ...row,
    source_row_id: "R" + pad(i + 1),
    export_updated_at: "2025-05-02T08:00:00Z",
  };
  if (i < 12) copy.data_usage_gb = "N/A";
  if (i >= 12 && i < 36) copy.satisfaction_score = i % 2 ? "unknown" : " ";
  if (i >= 40 && i < 58) copy.plan = " " + row.plan.toUpperCase() + " ";
  if (i >= 60 && i < 70)
    copy.contract_type = " " + row.contract_type.toUpperCase() + " ";
  if (i >= 70 && i < 80)
    copy.payment_method = " " + row.payment_method.toLowerCase() + " ";
  if (i >= 80 && i < 100) {
    copy.monthly_charge_cents =
      "USD " + (row.monthly_charge_cents / 100).toFixed(2);
  }
  if (i >= 100 && i < 115) {
    const [year, month, day] = row.activated_on.split("-");
    copy.activated_on = month + "/" + day + "/" + year;
  }
  if (i >= 115 && i < 125) copy.churned = row.churned ? "Yes" : "No";
  if (i >= 125 && i < 135)
    copy.data_usage_gb = row.data_usage_gb.toFixed(1) + " GB";
  return copy;
});
for (let i = 0; i < 20; i++)
  raw.push({ ...raw[200 + i], source_row_id: "D" + pad(i + 1) });
for (let i = 0; i < 5; i++) {
  const row = raw[300 + i];
  raw.push({
    ...row,
    source_row_id: "H" + pad(i + 1),
    export_updated_at: "2025-05-01T08:00:00Z",
    monthly_charge_cents: row.monthly_charge_cents - 300,
  });
}
for (let i = raw.length - 1; i > 0; i--) {
  const j = integer(0, i);
  [raw[i], raw[j]] = [raw[j], raw[i]];
}

const csv = (keys, rows) =>
  keys.join(",") +
  "\n" +
  rows
    .map((row) => keys.map((key) => String(row[key] ?? "")).join(","))
    .join("\n") +
  "\n";
const clean = csv(columns, entities);
const rawCsv = csv([...columns, "source_row_id", "export_updated_at"], raw);
const by = (field) => (r) => r[field];
const band = (field, breaks) => (r) => {
  if (r[field] === "") return "Unknown";
  return breaks.find(([max]) => r[field] <= max)[1];
};
const groupers = {
  plan: by("plan"),
  contract_type: by("contract_type"),
  region: by("region"),
  tenure: band("tenure_months", [
    [5, "0–5"],
    [11, "6–11"],
    [23, "12–23"],
    [96, "24+"],
  ]),
  charge: band("monthly_charge_cents", [
    [4999, "Under $50"],
    [7499, "$50–74.99"],
    [100000, "$75+"],
  ]),
  support: band("support_contacts", [
    [0, "0"],
    [2, "1–2"],
    [8, "3+"],
  ]),
  interruptions: band("service_interruptions", [
    [0, "0"],
    [2, "1–2"],
    [7, "3+"],
  ]),
  satisfaction: band("satisfaction_score", [
    [2, "1–2"],
    [3, "3"],
    [5, "4–5"],
  ]),
  contract_tenure: (r) =>
    r.contract_type +
    " | " +
    (r.tenure_months < 12 ? "Under 12 months" : "12+ months"),
};
function summarize(rows) {
  const churned = rows.filter((r) => r.churned === 1);
  return {
    customers: rows.length,
    churned: churned.length,
    churn_rate: rows.length
      ? Number((churned.length / rows.length).toFixed(8))
      : null,
    churned_monthly_charge_cents: churned.reduce(
      (sum, row) => sum + row.monthly_charge_cents,
      0,
    ),
  };
}
const groups = Object.fromEntries(
  Object.entries(groupers).map(([name, classify]) => {
    const buckets = Map.groupBy(entities, classify);
    return [
      name,
      Object.fromEntries(
        [...buckets]
          .sort(([a], [b]) => a.localeCompare(b, "en"))
          .map(([k, v]) => [k, summarize(v)]),
      ),
    ];
  }),
);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const preview = csv(
  ["customer_id", "plan", "tenure_months", "support_contacts", "churned"],
  entities.slice(0, 5),
);
const assets = {
  "raw.csv": rawCsv,
  "clean.csv": clean,
  "preview.csv": preview,
  "defects.json":
    JSON.stringify(
      {
        dataset_version: "1.0.0",
        seed,
        raw_records: 1025,
        unique_customers: 1000,
        repeated_records: 20,
        older_conflicting_records: 5,
        duplicate_customer_keys: 25,
        missing_usage: 12,
        missing_satisfaction: 24,
        plan_case_padding: 18,
        contract_case_padding: 10,
        payment_case_padding: 10,
        formatted_currency_fields: 20,
        us_date_strings: 15,
        yes_no_outcomes: 10,
        usage_unit_strings: 10,
        resolution:
          "Group by customer_id; greatest export_updated_at wins; break ties by ascending source_row_id. Missing analytical values remain null.",
      },
      null,
      2,
    ) + "\n",
  "answers.json":
    JSON.stringify(
      {
        dataset_version: "1.0.0",
        seed,
        snapshot_date: asOf,
        outcome_start: "2025-04-01",
        outcome_end_exclusive: "2025-05-01",
        unit: "USD cents",
        hashes: {
          raw: hash(rawCsv),
          clean: hash(clean),
          preview: hash(preview),
        },
        totals: summarize(entities),
        groups,
        empty_filter: summarize([]),
      },
      null,
      2,
    ) + "\n",
};
for (const [name, value] of Object.entries(assets)) {
  const path = fileURLToPath(new URL("../data/" + name, import.meta.url));
  if (process.argv.includes("--check"))
    assert.equal(
      readFileSync(path, "utf8"),
      value,
      name + " is not reproducible",
    );
  else writeFileSync(path, value, "utf8");
}
console.log(
  JSON.stringify({ seed, raw_records: raw.length, ...summarize(entities) }),
);
