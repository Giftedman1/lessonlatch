-- SQLite. Work on clean_telecom after Data preparation. Compare with eda-solutions.sql only after attempting the exercises.
-- 1. Return one row giving distinct total customers, distinct customers who churned,
--    churn rate and monthly charges for churned customers. Try an empty filter.
-- 2. Group by plan and contract type separately. Include the customer denominator with the churn count.
-- 3. Use CASE in a CTE to group tenure (0–5, 6–11, 12–23, 24+) and charges (<$50, $50–74.99, $75+).
-- 4. Repeat for support, interruptions and satisfaction. Give missing satisfaction an Unknown group.
-- 5. Cross contract with <12 or 12+ months of tenure to check a possible confounder.
-- 6. Use DENSE_RANK in a second query layer to rank eligible contract groups by churned count.
--    Use 30 customers as the minimum denominator. Describe how the ranking differs from rate alone.
SELECT customer_id, plan, contract_type, churned FROM clean_telecom ORDER BY customer_id LIMIT 8;
