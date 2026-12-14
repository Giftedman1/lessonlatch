# Data dictionary · 1.0.0

All records are synthetic. The fictional provider's eligible cohort consists of single accounts active at close on **31 March 2025**. March and April are separate windows. Age, tenure, subscription and price are measured at the cutoff. The 30-day lookback is 2–31 March inclusive and the 90-day lookback is 1 January–31 March inclusive. Churn is voluntary disconnection from 1 April up to but excluding 1 May 2025. No time-based forecasting is inferred from this single cohort.

| Column | Type and valid range | Meaning |
| --- | --- | --- |
| customer_id | Text, T0001–T1000, unique in clean data | Synthetic account identifier. Preserve as text. |
| age | Integer, 18–85 | Approximate adult account holder age at the snapshot. Reserved for profiling, not outreach eligibility. |
| region | Central, Coastal, Lake, Metro, Highlands | Fictional service region. |
| activated_on | ISO date at or before the snapshot | Initial activation date. Raw versions may use MM/DD/YYYY. |
| tenure_months | Integer, 0–95 | Complete calendar months since activation at the cutoff. |
| snapshot_date | ISO date, 2025-03-31 | Date defining the eligible cohort. |
| plan | Starter, Standard, Plus | Commercial tier. Raw values can have mixed case and spaces. |
| contract_type | Month-to-month, 12-month, 24-month | Contract term at snapshot. |
| monthly_charge_cents | Non-negative integer USD cents | Monthly billed charge at snapshot. Some raw values use USD dollars such as USD 54.00. |
| payment_method | Automatic debit, Card, Manual transfer | Billing method at snapshot. |
| internet_service | DSL, Fiber, Mobile only | Main service technology. |
| data_usage_gb | Decimal GB, 0–215 or null | Usage in the 30-day lookback. Raw numeric text may end in GB. Missing is not zero. |
| support_contacts | Integer, 0–8 | Support contacts in the 30-day lookback. |
| late_payments | Integer, 0–3 | Late payments in the 90-day lookback. |
| service_interruptions | Integer, 0–7 | Service interruptions in the 30-day lookback. |
| satisfaction_score | Integer, 1–5 or null | Latest observed pre-cutoff rating. One is low and five is high. Blank means unknown. |
| churned | Integer 0 or 1 | Outcome flag. Raw Yes and No are equivalent encodings. |
| churn_date | ISO date in April 2025 or blank | Outcome timing. Blank for customers who stayed. Neither this field nor churned is a predictor. |
| source_row_id | Text, raw extract only | Audit ID and ascending tie-breaker after timestamp. |
| export_updated_at | UTC timestamp, raw extract only | Snapshot export provenance. Used to select the latest row, never as a feature. |

Clean CSV blanks are imported as nulls for optional values. Source timestamps are after the outcome window because they describe the joined export. Data preparation uses them only to resolve record versions. Keep data types, currency and the cohort filters identical across Excel, SQLite and Power BI.
