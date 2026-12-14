# Customer Churn v1.0.1 · Founder desktop validation

Run on a local working copy from `content/customer-churn/v1.0.1/`. Use Windows Excel with Power Query and Power BI Desktop. Record Windows release, Excel and Power BI versions, locale, date and tester. Keep the sealed release files unchanged. Save screenshots, exported checks and working files outside the release directory. Phase 5G.3 did not execute the desktop engines.

## 1. Excel workbook and independent PivotTables

- Open a copy of `resources/churn-analysis.xlsx`. Check tabs **Churn review**, **Pivot lab**, and **Cohort**. Recalculate the workbook. Capture Churn review C7:F7 and the formula bar for the count, total churn, guarded rate and monthly-charge formulas. Expected values are **1,000**, **225**, **22.5%**, **USD 13,926.00**.
- Build a PivotTable from the Cohort data and its single header row. Put contract_type in Rows. Set customer_id to **Count**, churned to **Sum**, and a second churned measure to **Average** as a percentage. Check grand totals and capture the PivotTable field settings. A numeric sum is required for churned. [Microsoft PivotTable instructions](https://support.microsoft.com/en-us/excel/get-started/create-a-pivottable-to-analyze-worksheet-data).
- Verify contract rows against the acceptance table below. Build a support-contact grouping using 0, 1–2 and 3+. Capture counts and rates for all bands. Record blank or n.a. for an undefined rate on a zero-eligible filtered sample. Keep rates based on counts across the selected cohort.

## 2. Power Query

- In a new workbook import `data/raw.csv` using From Text/CSV and Transform Data. Remove the automatic type inference step for the staging view. Confirm 1,025 rows, 1,000 distinct customer IDs and 25 duplicated IDs. Show the raw mixed date, currency and null markers in captured evidence.
- Open the Power Query Editor, create a Text parameter named RawCsvPath with the full local raw.csv path, then create a Blank Query and paste `resources/power-query.txt` into Advanced Editor. Refresh. Capture the parameter name without exposing the local personal path, query steps, normalized dates and cleaned types. [Microsoft Power Query parameter instructions](https://support.microsoft.com/en-us/excel/create-a-parameter-query-power-query).
- Expected clean result is 1,000 distinct accounts, 12 null usage entries, 24 null satisfaction ratings and zero invalid rows. Check T0001 retains its text ID and unknown usage. Check the 20 duplicate-repeat and five older-conflict cases against `data/defects.json`. Compare field values sorted by customer_id to `data/clean.csv`; CSV formatting differences can arise from Excel locale. Capture typed value parity and record any mismatch with input row, field and actual value.

## 3. Power BI Desktop and DAX

- In a new local report import `data/clean.csv`, name the table **Telecom**, and verify customer_id is text, churned and monthly_charge_cents are whole numbers, and snapshot/activation are dates. Use `resources/dashboard-guide.md` for the layout and `resources/dashboard-reference.png` as comparison. Keep the report local. [Microsoft Power BI Desktop instructions](https://learn.microsoft.com/en-us/power-bi/fundamentals/desktop-get-the-desktop).
- Copy each of the four measures from `resources/measures.dax` separately using New measure. Create Tenure band and Support band using New column. Add cards, a contract comparison, a support comparison and visible denominator data. Capture the four baseline cards and measures. Baseline expected output is 1,000, 225, 22.5% and USD 13,926.00.
- Filter to **24-month**. Confirm 176 eligible and 23 churns, displayed at approximately 13.07%. Run the other contract and support checks below. Apply a filter with no eligible rows. The rate must be blank, counts must establish there are no eligible accounts, and a zero charge or churn count must not display as a 0% churn rate. Verify reset, slicer interactions, reading order, keyboard focus and alt text. [Microsoft DAX DIVIDE reference](https://learn.microsoft.com/en-us/dax/divide-function-dax).
- Save a local .pbix and screenshots of the baseline, 24-month filter, empty-filter condition and the reading order. Record Pass/Fail with actual values. Report discrepancies before publication.

| Segment                        | Churned / eligible | Expected rate |
| ------------------------------ | -----------------: | ------------: |
| Total                          |        225 / 1,000 |        22.50% |
| Month-to-month                 |          157 / 520 |        30.19% |
| 12-month                       |           45 / 304 |        14.80% |
| 24-month                       |           23 / 176 |        13.07% |
| Zero support contacts          |           21 / 196 |        10.71% |
| One or two support contacts    |           71 / 396 |        17.93% |
| Three or more support contacts |          133 / 408 |        32.60% |

Use `data/answers.json` for checks by segment and the blank denominator. A pass requires return of the completed checklist, screenshots and a brief note on any variance. Re-seal only a reviewed content change in a separately approved candidate.
