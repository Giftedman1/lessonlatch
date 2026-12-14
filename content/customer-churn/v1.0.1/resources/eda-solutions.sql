-- SQLite. clean_telecom is the validated one-row-per-customer view.
-- @query totals
SELECT COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM clean_telecom;
-- @query plan
WITH segmented AS (
  SELECT *, plan AS segment FROM clean_telecom
)
SELECT segment, COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM segmented GROUP BY segment ORDER BY segment;

-- @query contract_type
WITH segmented AS (
  SELECT *, contract_type AS segment FROM clean_telecom
)
SELECT segment, COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM segmented GROUP BY segment ORDER BY segment;

-- @query region
WITH segmented AS (
  SELECT *, region AS segment FROM clean_telecom
)
SELECT segment, COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM segmented GROUP BY segment ORDER BY segment;

-- @query tenure
WITH segmented AS (
  SELECT *, CASE WHEN tenure_months < 6 THEN '0–5' WHEN tenure_months < 12 THEN '6–11' WHEN tenure_months < 24 THEN '12–23' ELSE '24+' END AS segment FROM clean_telecom
)
SELECT segment, COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM segmented GROUP BY segment ORDER BY segment;

-- @query charge
WITH segmented AS (
  SELECT *, CASE WHEN monthly_charge_cents < 5000 THEN 'Under $50' WHEN monthly_charge_cents < 7500 THEN '$50–74.99' ELSE '$75+' END AS segment FROM clean_telecom
)
SELECT segment, COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM segmented GROUP BY segment ORDER BY segment;

-- @query support
WITH segmented AS (
  SELECT *, CASE WHEN support_contacts = 0 THEN '0' WHEN support_contacts <= 2 THEN '1–2' ELSE '3+' END AS segment FROM clean_telecom
)
SELECT segment, COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM segmented GROUP BY segment ORDER BY segment;

-- @query interruptions
WITH segmented AS (
  SELECT *, CASE WHEN service_interruptions = 0 THEN '0' WHEN service_interruptions <= 2 THEN '1–2' ELSE '3+' END AS segment FROM clean_telecom
)
SELECT segment, COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM segmented GROUP BY segment ORDER BY segment;

-- @query satisfaction
WITH segmented AS (
  SELECT *, CASE WHEN satisfaction_score IS NULL THEN 'Unknown' WHEN satisfaction_score <= 2 THEN '1–2' WHEN satisfaction_score = 3 THEN '3' ELSE '4–5' END AS segment FROM clean_telecom
)
SELECT segment, COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM segmented GROUP BY segment ORDER BY segment;

-- @query contract_tenure
WITH segmented AS (
  SELECT *, contract_type || ' | ' || CASE WHEN tenure_months < 12 THEN 'Under 12 months' ELSE '12+ months' END AS segment FROM clean_telecom
)
SELECT segment, COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM segmented GROUP BY segment ORDER BY segment;

-- @query ranked_opportunities
WITH segments AS (
 SELECT contract_type AS segment, COUNT(*) AS customers, SUM(churned) AS churned,
  1.0*SUM(churned)/NULLIF(COUNT(*),0) AS churn_rate
 FROM clean_telecom GROUP BY contract_type HAVING COUNT(*)>=30
)
SELECT segment, customers, churned, churn_rate,
  DENSE_RANK() OVER (ORDER BY churned DESC) AS outreach_rank
FROM segments ORDER BY outreach_rank, segment;
-- @query empty_filter
SELECT COUNT(DISTINCT customer_id) AS customers,
       COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) AS churned,
       ROUND(1.0*COUNT(DISTINCT CASE WHEN churned=1 THEN customer_id END) /
             NULLIF(COUNT(DISTINCT customer_id),0),8) AS churn_rate,
       COALESCE(SUM(CASE WHEN churned=1 THEN monthly_charge_cents ELSE 0 END),0) AS churned_monthly_charge_cents
FROM clean_telecom WHERE 1=0;
