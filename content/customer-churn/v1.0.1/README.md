# HarborLine Mobile · course candidate 1.0.1

This is the local five-hour curriculum for **Customer Churn Analysis — From Raw Data to Business Decisions**. The hosted catalogue and existing six-record protected sample remain separate. Use the preview first, then Data preparation, Exploratory data analysis, and Dashboard and recommendations. Each lesson pairs an explanation and exercise with expected outcomes and a common mistake. Separate solutions are listed after the practice resources.

| Path          | Contents                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------- |
| manifest.json | Release identity, existing checkpoint bindings, learner-facing labels and proposed immutable private Storage keys         |
| lessons/      | Structured lesson sources for four checkpoints                                                                            |
| data/         | 1,025-row raw extract, 1,000-customer canonical CSV, public five-row sample, defect counts and checked analytical answers |
| resources/    | Checkpoint guides, workbook, SQLite resources, Power Query example, DAX and dashboard reference, and portfolio templates  |
| tools/        | Deterministic generator, SQLite and release verifier                                                                      |

## Start here

Unpublished review candidate. Dataset 1.0.0 and the original course/checkpoint identities are retained. The ten lesson estimates total 5 hours 45 minutes. These are planning estimates; allow another 20–45 minutes for first-time software setup and more time for optional extensions. The free preview requires only a browser. For the project use desktop Excel with Power Query, SQLite, and Power BI Desktop on Windows. The [preparation guide](resources/preparation-guide.md), [analysis guide](resources/analysis-guide.md), [dashboard guide](resources/dashboard-guide.md) and [project rubric](resources/rubric.md) include setup, checked figures and self-assessment.

## Learn and verify

1. In SQLite, import raw.csv into a table called raw_telecom with a header row and the raw columns stored as text. Execute resources/clean.sql, then resources/validation.sql. In the SQLite CLI, use CSV import mode and ensure the header is used as columns when creating the table, or skip it when importing into an existing text schema. The Node verification script demonstrates a reproducible import.
2. Use the [EDA guide](resources/analysis-guide.md) and [Excel workbook](resources/churn-analysis.xlsx). The workbook includes the canonical source table and formula-based reconciliation. Build the native PivotTables as a lab. Run the SQLite exercise file and compare your query to the solutions after trying the exercises.
3. Follow the [Power BI guide](resources/dashboard-guide.md) using the canonical CSV and DAX measures. The reference is a rendered design, and learners build their own interactive report. Submit the final portfolio using the rubric.

From this release directory, run the generator with `--check` to compare existing data bytes to the deterministic output and run `node tools/verify.mjs` to execute the SQLite checks. Node 22 is the project baseline. The course has no dependency on a hosted analytical database.

The local reader is opt-in with `LESSONLATCH_LOCAL_COURSE_RELEASE=1` on a loopback server with both Pudge flags disabled. Entitlements must exist before a paid lesson or download is served. The preview remains public. See the [approval and publication plan](../../../docs/CUSTOMER_CHURN_CONTENT_PLAN.md) before allowing the release on a hosted environment.
