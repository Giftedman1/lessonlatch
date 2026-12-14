# Dashboard and recommendations · Lesson guide

Dataset release 1.0.0.

## Build a Power BI model and KPI measures · 35 min

### Learning objectives

- Import the cleaned cohort with stable types.
- Write filter-aware DAX for counts, churn rate and charge exposure.

A single Telecom table is sufficient for this fixed cohort. The customer row is the grain. Ensure customer ID is text, churned is a whole number, the charge is integer cents and snapshot and activation fields are dates.

Use DISTINCTCOUNT for the eligible population. KEEPFILTERS intersects the churn flag with report filters. DIVIDE leaves the rate blank when the denominator is empty.

Example. Apply the 24-month contract filter and compare the same KPI to the 24-month row in the manifest. The full-cohort rate and the filtered result have different denominators.

### Exercise

1. In Power BI Desktop import clean.csv, check types in Power Query, and name the table Telecom. Create the measures from the DAX reference one at a time.
2. Create cards for eligible customers, churned customers, churn rate and churned monthly charge USD. Format the rate as a percent and the charge as USD.
3. Compare the full cohort and a selected contract filter with the analytical answer manifest. Test an empty intersection and confirm it does not imply zero churn.

**Expected outcome.** Produce a typed model and four measure cards whose results reconcile with the SQLite cohort.

**Common mistake.** Use measures for totals that must follow report filters. A stored rate column averaged across segments gives different results.

## Build an interactive retention report · 40 min

### Learning objectives

- Present counts with rates and make filters discoverable.
- Use a visual hierarchy that supports an executive decision.

The top row answers how many customers are eligible, how many left and what baseline charge was associated with churn. The next section compares contract groups and support contacts. A detail table makes the denominators and small bases visible.

Use consistent units, a zero-baseline for bars, known filter state, an explicit reporting period and colour that conveys the same meaning throughout. Add text or accessible labels so colour is not required to understand the results.

Example. In the reference chart the 12-month contract bar is labelled 14.8% and 45/304. Showing the counts keeps its rate interpretable when filters change.

### Exercise

1. Use the reference layout to create four KPI cards, a contract-rate bar chart with churned and customer counts in tooltips, and a support-contact comparison. Include a table with both counts and churn rate. Create Tenure band and Support band as calculated columns using the reference before adding the slicers and chart.
2. Add contract, tenure band and region slicers. Test visual interactions, reset filters, spelling, reading order and an empty filter combination.
3. Capture one full-cohort and one filtered view. Note the population and exact filter selection on each screenshot. Compare selected values with SQLite.

**Expected outcome.** Deliver an interactive dashboard whose filters and KPI totals can be explained by another analyst.

**Common mistake.** Do not hide account counts in a tiny tooltip when a chart communicates risk. Give viewers a visible denominator table.

## Recommend and measure a retention experiment · 35 min

### Learning objectives

- Prioritize a testable opportunity from verified counts.
- Write an executive brief with a measurable retention experiment and guardrails.

A retention proposal needs a target group, cost or capacity assumption, a control and an outcome. Keep the treatment actionable before churn. Distinguish the population in the retrospective analysis from the new eligible population when the experiment begins.

Use an intent-to-treat comparison across all randomized eligible customers. Record outreach cost, complaint rate and opt-outs as guardrails. A baseline charge measure does not estimate campaign profit.

Example. An outreach offer might aim to resolve repeat service issues. Keep the at-random-assignment population fixed for follow-up even if some assigned customers cannot be reached.

### Exercise

1. Choose one segment and state the supporting count, denominator and rate. Explain a plausible rival explanation and the one missing measure you would request.
2. Design a randomized treatment versus business-as-usual pilot. Define eligibility using future pre-cutoff data, a 30-day outcome, guardrails and a decision rule agreed before launch.
3. Write the one-page executive brief. Submit SQL, Excel, dashboard images, data version and quality log with the brief. Score your work against the rubric.

**Expected outcome.** Deliver a portfolio-ready brief and transparent experiment plan. Keep the recommendation proportional to the evidence.

**Common mistake.** Selection into a treatment or contract group is not a causal estimate. Use a concurrent randomized control for the proposed pilot.
