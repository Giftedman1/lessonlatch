# Data preparation · Lesson guide

Course candidate 1.0.1 · Dataset 1.0.0.

## Set up the two tools

Use desktop Excel with Power Query for the visual workflow. In the Power Query Editor, create a Text parameter named RawCsvPath under Home → Manage Parameters → New Parameter. Set its current value to your full raw.csv path. Create a separate blank query, open Advanced Editor, paste power-query.txt and preview the output. Keep the profiling query unchanged. Use the explicit locale in the reference for slash dates and dollar strings. Check the preview for errors before loading. [Microsoft Power Query parameter instructions](https://support.microsoft.com/en-us/excel/create-a-parameter-query-power-query).

From the release directory start a fresh SQLite session with sqlite3 :memory:. Enter the following in the same session. The all-text staging schema keeps raw identifiers and values intact. The import skips the CSV header because the table already exists. [SQLite import reference](https://www.sqlite.org/cli.html#importing_files_as_csv_or_other_formats).

~~~text
CREATE TABLE raw_telecom (
  customer_id TEXT,
  age TEXT,
  region TEXT,
  activated_on TEXT,
  tenure_months TEXT,
  snapshot_date TEXT,
  plan TEXT,
  contract_type TEXT,
  monthly_charge_cents TEXT,
  payment_method TEXT,
  internet_service TEXT,
  data_usage_gb TEXT,
  support_contacts TEXT,
  late_payments TEXT,
  service_interruptions TEXT,
  satisfaction_score TEXT,
  churned TEXT,
  churn_date TEXT,
  source_row_id TEXT,
  export_updated_at TEXT
);
.import --csv --skip 1 data/raw.csv raw_telecom
.read resources/clean.sql
.read resources/validation.sql
~~~

Keep the session open for the EDA queries because clean_telecom is a temporary view. For a reproducible cross-check from the same directory, run node tools/verify.mjs with Node 22. Audit verification used SQLite through Node; the separate sqlite3 CLI and Excel desktop steps need execution during the course review.

## Import and profile the export · 30 min

### Learning objectives

- Identify the grain, column types and missing markers.
- Build a raw profile before transforming the export.

The raw extract has one row per exported record, which can differ from one row per customer. Customer ID is text. Counts and cents are integers after cleaning; activation and churn dates are dates; usage is decimal GB. Explicitly recording types prevents Excel from silently overriding the source representation.

The profile should include row count, distinct ID count and number of repeated keys, along with candidate missing tokens per field. Profile dollar-formatted charges and mixed date strings as text first.

Example. T0001's customer ID remains text and its usage field is missing in the original export. Counting it in the eligible cohort and leaving that field unknown are separate decisions.

### Exercise

1. Open raw.csv in desktop Excel through Data → Get Data → From Text/CSV and choose Transform Data. Keep the source columns as text for profiling and remove any automatic Changed Type step.
2. Use Column Quality, Column Distribution and Column Profile for the entire dataset. In a reference query, count rows and group by customer_id to count distinct keys and IDs with more than one row.
3. Inspect an example each of a charge with USD, a slash date and a satisfaction field with an unknown marker. Log the affected field, proposed rule and audit check.
4. Before cleaning, open the preparation guide and set up a separate Power Query cleaning query and an in-memory SQLite reference session.

**Expected outcome.** Produce a staging profile, with counts for records, unique IDs and duplicate keys, and at least four documented quality issues.

**Common mistake.** The source row count is not the number of customers. Do not infer schema types from Excel's first screen.

## Resolve records and standardize fields · 35 min

### Learning objectives

- Apply an explicit, deterministic duplicate rule.
- Normalize categorical values and convert dates, cents and missing markers consistently.

Keep the row with the greatest UTC export_updated_at per account. Break ties by the alphabetically earliest source_row_id. An older export can contain a different charge, so simply keeping the first imported row can change the result.

Unknown satisfaction and usage stay blank. Trim and standardize category labels with the dictionary, parse slash dates with an explicit US locale, and convert USD-prefixed dollar amounts into integer cents. Keep plain integer charges as cents.

Example. T0201 is one of the repeated account keys. After comparing its provenance fields and checking that its business values agree, keep one record under the documented tie-breaker.

### Exercise

1. Group by customer_id in Power Query, sort each nested group by export_updated_at descending and source_row_id ascending, and take its first row. Use power-query.txt in a blank query with a Text parameter named RawCsvPath if you want a reusable implementation.
2. Replace usage N/A and whitespace or unknown satisfaction with null. Trim and map plan, contract and payment labels. Strip the GB suffix from usage and convert to decimal.
3. For charge fields starting with USD, parse the number with US decimal conventions, multiply by 100 and round to an integer. For slash dates use MM/dd/yyyy; parse ISO values otherwise. Map Yes/No and 1/0 to binary values.
4. Export one cleaned row per customer with the canonical column names. Match the record count and types first, then reconcile against the independent SQLite output.

**Expected outcome.** Produce a cleaned CSV with consistent units, valid categories and one record per customer.

**Common mistake.** SATISFACTION 0 is not a valid replacement for missing. Do not multiply already-normalized cents by 100.

## Reconcile and sign off the clean dataset · 20 min

### Learning objectives

- Verify row and key counts in SQLite.
- Test ranges, date windows and the separation of predictor and outcome fields.

Validation is an evidence trail. An old row removed by deduplication needs a different explanation from an unknown value kept for analysis. Use the data dictionary as a contract and compare your clean output to the reference before doing EDA.

Example. Compare the clean table's row count and distinct ID count. Equal results show there are no duplicate keys, while the date and missing-value checks establish different constraints.

### Exercise

1. Follow the preparation guide to load raw.csv into the all-text raw_telecom table. Skip its header. In the same SQLite session, run clean.sql and validation.sql in that order and compare the results with the Power Query profile.
2. Confirm that each churn date falls in April and that churn dates are blank for customers who stayed. Inspect type, range, category and null checks.
3. Complete the data-quality report and record any differences. Keep churn_date, churned and export metadata outside the pre-cutoff predictor list.

**Expected outcome.** Deliver a clean CSV and quality log. Check for 1,025 raw records, 1,000 cleaned accounts, 12 unknown usage values, 24 unknown satisfaction ratings and zero invalid cleaned rows.

**Common mistake.** Export timestamps track export order. They do not describe an event available at the March cutoff.
