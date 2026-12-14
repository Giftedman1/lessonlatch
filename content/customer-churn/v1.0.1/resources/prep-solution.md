# Data preparation · worked solution

SQLite reports 1,025 raw records, 1,000 unique customer IDs and 25 duplicated keys. Twenty repeat rows share their business values with a primary row. Five older rows disagree on charge and lose to the newer valid export. Keep one row per customer; within a key choose the latest export and the ascending source row ID for a tie.

Thirty-six optional values remain blank (12 usage values and 24 satisfaction ratings). Normalize 18 plan, 10 contract and 10 payment-method fields for whitespace and case; convert 20 explicit USD values to cents, 15 slash dates to ISO, 10 Yes/No labels and 10 usage strings with a GB suffix. The exported analytical table has 1,000 records, 1,000 unique IDs and zero invalid rows under the supplied rules. SQL output reconciles field by field to clean.csv.

A row with USD 54.00 becomes 5400 cents. A row with plain 5400 already has the desired unit. Do not replace unknown satisfaction with zero. Use the validated CSV for all downstream work.
