# Worked business recommendations · instructor solution

April had **225 voluntary disconnections among 1,000 eligible accounts (22.5%)**. Cutoff monthly charges associated with those 225 accounts total **$13,926.00**. The figures are synthetic observational results. The amount represents baseline billed charges.

1. **Contract opportunity.** Month-to-month accounts contributed 157 churns out of 520 (30.19%), compared with 45/304 (14.80%) for 12-month and 23/176 (13.07%) for 24-month contracts. Month-to-month accounts contribute the largest affected volume.
2. **Service contact signal.** Three or more support contacts were associated with 133/408 churn (32.60%) versus 21/196 (10.71%) for zero contacts. Contact count may capture account complexity or underlying service trouble.
3. **Check tenure.** In the under-12-month group, month-to-month was 64/199 (32.16%) and 12-month was 6/50 (12.00%). Among accounts with 12 or more months, the corresponding rates were 93/321 (28.97%) and 39/254 (15.35%). The under-12-month 24-month-contract cell has 4/24 (16.67%) and belongs in the small-base category. These comparisons do not establish causality.

**Decision.** Test service-recovery outreach for currently active month-to-month customers with recent repeat support contacts. Rebuild eligibility from data available before randomization. Baseline counts above are separate views; query the intersection when sizing the pilot.

**Experiment.** Randomize eligible customers 1:1 between a proactive resolution check-in and business as usual. Evaluate voluntary disconnection within 30 days of assignment using all randomized customers. Track complaints, opt-outs, outreach cost and time to issue resolution. Specify a minimum worthwhile effect and analyze uncertainty before deciding whether to expand. Neither campaign uplift nor net savings is measured by this dataset.
