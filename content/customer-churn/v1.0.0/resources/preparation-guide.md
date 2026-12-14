# Data preparation · Lesson guide

Dataset release 1.0.0.

## Import and profile the export · 25 min

### Learning objectives

- Identify the grain, column types and missing markers.
- Build a raw profile before transforming the export.

The raw extract has one row per exported record, which can differ from one row per customer. Customer ID is text. Counts and cents are integers after cleaning; activation and churn dates are dates; usage is decimal GB. Explicitly recording types prevents Excel from silently overriding the source representation.

The profile should include row count, distinct ID count and number of repeated keys, along with candidate missing tokens per field. Profile dollar-formatted charges and mixed date strings as text first.

Example. T0001's customer ID remains text and its usage field is missing in the original export. Counting it in the eligible cohort and leaving that field unknown are separate decisions.

### Exercise

1. In Excel choose Data → Get Data → From Text/CSV. Select the raw file, choose Transform Data and remove the automatic Changed Type step. Retain an untouched staging query.
2. Use Column Quality, Column Distribution and Column Profile for the entire dataset. In a reference query, count rows and group by customer_id to count distinct keys and IDs with more than one row.
3. Inspect an example each of a charge with USD, a slash date and a satisfaction field with an unknown marker. Log the affected field, proposed rule and audit check.

**Expected outcome.** Produce a staging profile, with counts for records, unique IDs and duplicate keys, and at least four documented quality issues.

**Common mistake.** The source row count is not the number of customers. Do not infer schema types from Excel's first screen.

## Resolve records and standardize fields · 30 min

### Learning objectives

- Apply an explicit, deterministic duplicate rule.
- Normalize categorical values and convert dates, cents and missing markers consistently.

Keep the row with the greatest UTC export_updated_at per account. Break ties by the alphabetically earliest source_row_id. An older export can contain a different charge, so simply keeping the first imported row can change the result.

Unknown satisfaction and usage stay blank. Trim and standardize category labels with the dictionary, parse slash dates with an explicit US locale, and convert USD-prefixed dollar amounts into integer cents. Keep plain integer charges as cents.

Example. T0201 is one of the repeated account keys. After comparing its provenance fields and checking that its business values agree, keep one record under the documented tie-breaker.

### Exercise

1. In Power Query group by customer_id using All Rows. In each nested table sort export_updated_at descending and source_row_id ascending, and take the first row. Expand the selected fields. This guarantees order inside each group.
2. Replace usage N/A and whitespace or unknown satisfaction with null. Trim and map plan, contract and payment labels. Strip the GB suffix from usage and convert to decimal.
3. For charge fields starting with USD, parse the number with US decimal conventions, multiply by 100 and round to an integer. For slash dates use MM/dd/yyyy; parse ISO values otherwise. Map Yes/No and 1/0 to binary values.
4. Export the clean result with one row per customer and consistent column names. Run the SQLite cleaning script on a fresh raw import as an independent reference.

**Expected outcome.** Produce a cleaned CSV with consistent units, valid categories and one record per customer.

**Common mistake.** SATISFACTION 0 is not a valid replacement for missing. Do not multiply already-normalized cents by 100.

## Reconcile and sign off the clean dataset · 20 min

### Learning objectives

- Verify row and key counts in SQLite.
- Test ranges, date windows and the separation of predictor and outcome fields.

Validation is an evidence trail. An old row removed by deduplication needs a different explanation from an unknown value kept for analysis. Use the data dictionary as a contract and compare your clean output to the reference before doing EDA.

Example. Compare the clean table's row count and distinct ID count. Equal results show there are no duplicate keys, while the date and missing-value checks establish different constraints.

### Exercise

1. Import raw.csv as text into raw_telecom. Run clean.sql and validation.sql in that order, then compare the results with your Power Query profile.
2. Confirm that each churn date falls in April and that churn dates are blank for customers who stayed. Inspect type, range, category and null checks.
3. Complete the data-quality report and record any differences. Keep churn_date, churned and export metadata outside the pre-cutoff predictor list.

**Expected outcome.** Deliver a reproducible clean dataset and quality report signed off against the documented checks.

**Common mistake.** Export timestamps track export order. They do not describe an event available at the March cutoff.
