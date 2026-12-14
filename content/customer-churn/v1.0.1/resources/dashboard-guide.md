# Dashboard and recommendations · Lesson guide

Course candidate 1.0.1 · Dataset 1.0.0.

## Dashboard reference in text

The reference is a static PNG. Build your own interactive report. For the full cohort the four cards read 1,000 eligible accounts, 225 churns, 22.5% churn and USD 13,926.00 in cutoff monthly charges associated with churn. This amount describes baseline billed charges.

| Breakdown | Churned / eligible | Rate |
| --- | ---: | ---: |
| 12-month | 45 / 304 | 14.8% |
| 24-month | 23 / 176 | 13.1% |
| Month-to-month | 157 / 520 | 30.2% |
| Zero support contacts | 21 / 196 | 10.7% |
| One or two support contacts | 71 / 396 | 17.9% |
| Three or more support contacts | 133 / 408 | 32.6% |

Read the report in this order: title and cohort date, active filters, four cohort measures, contract comparison, support comparison, then the denominators table. Use clear reading order, visible counts, chart alt text and a reset action. A zero-eligible filter gives an undefined rate. The bars in the reference share a 0–40% scale.

## Build a Power BI model and KPI measures · 40 min

### Learning objectives

- Import the cleaned cohort with stable types.
- Write filter-aware DAX for counts, churn rate and charge exposure.

A single Telecom table is sufficient for this fixed cohort. The customer row is the grain. Ensure customer ID is text, churned is a whole number, the charge is integer cents and snapshot and activation fields are dates.

Use DISTINCTCOUNT for the eligible population. KEEPFILTERS intersects the churn flag with report filters. DIVIDE leaves the rate blank when the denominator is empty.

Apply the 24-month contract filter. In Analytical answer checks (answers.json), open groups → contract_type → 24-month. Expect 176 eligible accounts, 23 churns and a churn rate of 13.07% before display rounding.

### Exercise

1. In Power BI Desktop import clean.csv, check types in Power Query, and name the table Telecom. Create the measures from the DAX reference one at a time.
2. Create cards for eligible customers, churned customers, churn rate and churned monthly charge USD. Format the rate as a percent and the charge as USD.
3. Reconcile counts with Analytical answer checks before comparing rates. Test an empty filter. An undefined rate can display as n.a. in Excel, NULL in SQLite or blank in Power BI; all require an eligible count of zero.

**Expected outcome.** Produce a typed model and four measure cards whose results reconcile with the SQLite cohort.

**Common mistake.** Use measures for totals that must follow report filters. A stored rate column averaged across segments gives different results.

## Build an interactive retention report · 45 min

### Learning objectives

- Present counts with rates and make filters discoverable.
- Use a visual hierarchy that supports an executive decision.

The top row answers how many customers are eligible, how many left and what baseline charge was associated with churn. The next section compares contract groups and support contacts. A detail table makes the denominators and small bases visible.

Use consistent units, a zero-baseline for bars, known filter state, an explicit reporting period and colour that conveys the same meaning throughout. Add text or accessible labels so colour is not required to understand the results.

Example. In the reference chart the 12-month contract bar is labelled 14.8% and 45/304. Showing the counts keeps its rate interpretable when filters change.

### Exercise

1. Use the static reference image and its textual companion in the dashboard guide. Build four KPI cards, a contract chart, a support-contact chart, visible denominator counts and slicers. Add the Tenure band and Support band calculated columns before wiring up the visuals.
2. Test contract, tenure band and region slicers, their visual interactions, reset, reading order and an empty filter. Add a concise text summary and alt text for visuals.
3. Capture one full-cohort and one filtered view. Note the population and exact filter selection on each screenshot. Compare selected values with SQLite.

**Expected outcome.** Deliver an interactive dashboard whose filters and KPI totals can be explained by another analyst.

**Common mistake.** Do not hide account counts in a tiny tooltip when a chart communicates risk. Give viewers a visible denominator table.

## Recommend and measure a retention experiment · 45 min

### Learning objectives

- Prioritize a testable opportunity from verified counts.
- Write an executive brief with a measurable retention experiment and guardrails.

A retention proposal needs a target group, cost or capacity assumption, a control and an outcome. Keep the treatment actionable before churn. Distinguish the population in the retrospective analysis from the new eligible population when the experiment begins.

Use an intent-to-treat comparison across all randomized eligible customers. Record outreach cost, complaint rate and opt-outs as guardrails. A baseline charge measure does not estimate campaign profit.

Example. An outreach offer might aim to resolve repeat service issues. Keep the at-random-assignment population fixed for follow-up even if some assigned customers cannot be reached.

### Exercise

1. Choose one segment and state the supporting count, denominator and rate. Explain a plausible rival explanation and the one missing measure you would request.
2. Design a randomized treatment versus business-as-usual pilot. Define eligibility using future pre-cutoff data, a 30-day outcome, guardrails and a decision rule agreed before launch.
3. Score your work using the 20-point rubric. Keep the quality log, reproducible SQL, reconciled workbook outputs, Power BI report and a one-page brief together as your local portfolio package.

**Expected outcome.** Save a locally reviewed portfolio package: quality log, SQL, workbook, Power BI report and executive brief. Include the test population, 30-day outcome, guardrails and a predeclared decision rule.

**Common mistake.** Selection into a treatment or contract group is not a causal estimate. Use a concurrent randomized control for the proposed pilot.
