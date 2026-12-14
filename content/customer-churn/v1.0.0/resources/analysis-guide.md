# Exploratory data analysis · Lesson guide

Dataset release 1.0.0.

## Define and reconcile churn metrics · 30 min

### Learning objectives

- Calculate distinct cohort size, churn count and churn rate.
- Reconcile Excel PivotTable totals with SQLite totals.

An eligible customer is a distinct active account at the cutoff. Divide churned customers by the eligible count under the same filters. After validating a one-row-per-customer table, the average of the 0/1 flag equals the ratio. Use blank for a rate with no eligible customers.

The churned monthly charge measure sums cutoff monthly charges for churned accounts. It describes charges associated with churn. It does not show cash lost, refunds or revenue saved.

Example. An Excel Count of Customer ID and Sum of churned answer different questions. Keep those results as separate value fields so a contract filter can change both together.

### Exercise

1. Open the analytical workbook. Build a PivotTable from the clean source rows with Count of customer_id and Sum of churned. Add contract_type as rows and turn on grand totals.
2. Add Average of churned as a percentage only after the one-row-per-customer check. Show the two counts alongside the rate. Repeat with plan.
3. In SQLite write COUNT(DISTINCT customer_id), conditional distinct count and the guarded division. Compare both tools and write one sentence about why the denominator matters.

**Expected outcome.** Produce an overall churn line with numerator, denominator, rate and baseline monthly charges for churned customers.

**Common mistake.** Avoid averaging displayed segment rates. Groups with different sizes need their actual counts.

## Compare customer segments · 40 min

### Learning objectives

- Use CASE, CTEs and counts to compare behavioral and subscription segments.
- Explain why sample size and exposed volume matter.

Start with plan and contract. Add tenure (0–5, 6–11, 12–23, 24+), monthly charge (under $50, $50–74.99, $75+), support contacts and service interruptions (0, 1–2, 3+) and satisfaction (1–2, 3, 4–5, Unknown). Include the cohort count with every churn count and rate.

Rates help compare groups. Churned counts help estimate where an outreach team could find volume. Flag fewer than 30 customers as a small base and use an Unknown group for satisfaction rather than excluding its accounts.

Example. T0002 enters the 0–5 month tenure band. Verify that the same boundary rule classifies that account in SQL, Excel and Power BI.

### Exercise

1. In a CTE create one named segment with CASE. Group by segment and calculate eligible customer count, churned count and rate. Repeat for all approved dimensions.
2. Use Excel PivotTables to reproduce one subscription breakdown and one support or satisfaction breakdown. Reconcile segment totals to the full cohort.
3. Rank qualifying contract segments by churned count with DENSE_RANK. Compare that ranking to an ordering by rate, and explain the criteria you would use for limited pilot capacity.

**Expected outcome.** Submit labelled plots or tables and clearly identify at least one segment to investigate.

**Common mistake.** A high rate on a small base is unstable. Keep numerator and denominator visible when presenting filtered results.

## Turn patterns into qualified findings · 25 min

### Learning objectives

- Check a plausible confounder by stratifying by tenure.
- Write three findings with counts, denominators and a next question.

Contract choice and tenure may be related. Compare contract groups separately among accounts under 12 months and accounts with 12 or more months. An observed difference can survive stratification without proving that changing contract terms changes churn.

Support contacts, interruptions and satisfaction may reflect related underlying service experiences. A single observed cohort cannot isolate which factor caused churn.

Example. T0001 and T0004 have the same plan, long tenure and support-contact count yet different outcomes. Use group-level comparisons rather than interpreting either individual row as a cause.

### Exercise

1. Create a contract × tenure table with a single CASE for the tenure split and group by both variables. Flag any cell below the minimum base.
2. Use the findings template. Write one finding on subscription mix, one on service or support, and one on a stratified comparison. Include numerator, denominator, rate, a limitation and a next question.
3. Use the worked solutions only after your first pass. Verify that the same date and segment rules appear in each table.

**Expected outcome.** Submit three evidence-supported findings ready to inform a report, plus one question for a follow-up dataset.

**Common mistake.** Do not label satisfaction or support as causes. No retention treatment was assigned in this cohort.
