-- SQLite. Run after loading raw_telecom and executing clean.sql.
-- @query raw
SELECT COUNT(*) AS rows, COUNT(DISTINCT customer_id) AS customers,
       COUNT(*) - COUNT(DISTINCT customer_id) AS excess
FROM raw_telecom;
-- @query duplicates
SELECT COUNT(*) AS duplicate_keys FROM (
  SELECT customer_id FROM raw_telecom GROUP BY customer_id HAVING COUNT(*) > 1
);
-- @query quality
SELECT COUNT(*) AS rows, COUNT(DISTINCT customer_id) AS customers,
       SUM(data_usage_gb IS NULL) AS unknown_usage,
       SUM(satisfaction_score IS NULL) AS unknown_satisfaction,
       SUM(CASE WHEN age NOT BETWEEN 18 AND 85 OR tenure_months NOT BETWEEN 0 AND 95
           OR monthly_charge_cents < 0 OR support_contacts NOT BETWEEN 0 AND 8
           OR late_payments NOT BETWEEN 0 AND 3 OR service_interruptions NOT BETWEEN 0 AND 7
           OR (satisfaction_score IS NOT NULL AND satisfaction_score NOT BETWEEN 1 AND 5)
           OR (data_usage_gb IS NOT NULL AND data_usage_gb < 0)
           OR activated_on > snapshot_date OR snapshot_date <> '2025-03-31'
           OR churned IS NULL OR plan IS NULL OR payment_method IS NULL OR contract_type IS NULL
           OR (churned = 1 AND (churn_date IS NULL OR churn_date < '2025-04-01' OR churn_date >= '2025-05-01'))
           OR (churned = 0 AND churn_date IS NOT NULL) THEN 1 ELSE 0 END) AS invalid_rows
FROM clean_telecom;
