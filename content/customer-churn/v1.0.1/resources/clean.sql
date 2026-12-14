-- SQLite. Import raw.csv into raw_telecom with all columns initially declared TEXT.
-- Sort by the fixed-width UTC export timestamp before resolving duplicate customer IDs.
CREATE TEMP VIEW clean_telecom AS
WITH ranked AS (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY customer_id ORDER BY export_updated_at DESC, source_row_id ASC
  ) AS row_priority
  FROM raw_telecom
)
SELECT customer_id,
       CAST(age AS INTEGER) AS age,
       region,
       CASE WHEN instr(activated_on, '/') > 0
         THEN substr(activated_on,7,4)||'-'||substr(activated_on,1,2)||'-'||substr(activated_on,4,2)
         ELSE activated_on END AS activated_on,
       CAST(tenure_months AS INTEGER) AS tenure_months,
       snapshot_date,
       CASE lower(trim(plan)) WHEN 'starter' THEN 'Starter' WHEN 'standard' THEN 'Standard' WHEN 'plus' THEN 'Plus' END AS plan,
       CASE lower(trim(contract_type)) WHEN 'month-to-month' THEN 'Month-to-month' WHEN '12-month' THEN '12-month' WHEN '24-month' THEN '24-month' END AS contract_type,
       CASE WHEN monthly_charge_cents LIKE 'USD %' THEN
         CAST(round(100*CAST(substr(monthly_charge_cents,5) AS REAL)) AS INTEGER)
         ELSE CAST(monthly_charge_cents AS INTEGER) END AS monthly_charge_cents,
       CASE lower(trim(payment_method)) WHEN 'automatic debit' THEN 'Automatic debit' WHEN 'card' THEN 'Card' WHEN 'manual transfer' THEN 'Manual transfer' END AS payment_method,
       internet_service,
       CASE WHEN lower(trim(data_usage_gb)) IN ('','n/a') THEN NULL
         ELSE CAST(replace(trim(data_usage_gb),' GB','') AS REAL) END AS data_usage_gb,
       CAST(support_contacts AS INTEGER) AS support_contacts,
       CAST(late_payments AS INTEGER) AS late_payments,
       CAST(service_interruptions AS INTEGER) AS service_interruptions,
       CASE WHEN lower(trim(satisfaction_score)) IN ('','unknown') THEN NULL
         ELSE CAST(satisfaction_score AS INTEGER) END AS satisfaction_score,
       CASE lower(trim(churned)) WHEN '1' THEN 1 WHEN 'yes' THEN 1 WHEN '0' THEN 0 WHEN 'no' THEN 0 END AS churned,
       NULLIF(churn_date,'') AS churn_date
FROM ranked WHERE row_priority = 1;
