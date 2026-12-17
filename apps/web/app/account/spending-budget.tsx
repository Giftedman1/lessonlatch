import { FragmentLink as Link } from "../fragment-link";
import type { accountData } from "../../lib/account-data";
import {
  budgetPresetAmounts,
  budgetReturnCourse,
} from "../../lib/learning-budget";
import { LearningBudgetInput } from "./learning-budget-input";
import { ckb, ckbDecimal } from "../../lib/money";
import "./purchase-experience.css";

type Account = NonNullable<Awaited<ReturnType<typeof accountData>>>;
export function SpendingBudget({
  account,
  result,
  next,
  courseHref,
  authorize,
}: {
  account: Pick<Account, "budget" | "checkoutMode" | "available">;
  result?: string;
  next?: string;
  courseHref?: string;
  authorize?: (form: FormData) => Promise<void>;
}) {
  const { budget, available, checkoutMode } = account;
  const returnTo = budgetReturnCourse(next);
  const total = budget?.limit ? BigInt(budget.limit) : 0n;
  const used = budget ? BigInt(budget.settled) + BigInt(budget.held) : 0n;
  const percent = total > 0n ? Math.min(100, Number((used * 100n) / total)) : 0;
  return (
    <section
      id="budget"
      className="panel stack"
      aria-labelledby="budget-heading"
    >
      <h2 id="budget-heading">Learning budget</h2>
      <p className="muted">
        {authorize
          ? "Set a spending cap for " +
            (checkoutMode === "pudge"
              ? "Fiber Testnet purchases."
              : "simulated purchases.")
          : "Learning budget changes are closed."}{" "}
        Your budget covers purchases and routing fees. Reserved amounts are on
        hold. Settled spending is the amount already charged.
      </p>
      {budget ? (
        <>
          <dl className="details-list">
            <dt>Authorized learning budget</dt>
            <dd className="figure">
              {budget.authorized && budget.limit ? ckb(budget.limit) : "None"}
            </dd>
            <dt>Available learning budget</dt>
            <dd className="figure">{ckb(available)}</dd>
            <dt>Reserved amount</dt>
            <dd className="figure">{ckb(budget.held)}</dd>
            <dt>Settled spending</dt>
            <dd className="figure">{ckb(budget.settled)}</dd>
          </dl>
          {total > 0n && (
            <>
              <label className="micro" htmlFor="budget-used">
                Settled and reserved share of budget
              </label>
              <progress
                className="editorial-progress"
                id="budget-used"
                value={percent}
                max={100}
              >
                {percent}%
              </progress>
            </>
          )}
          {authorize && (
            <>
              <form className="stack" action={authorize}>
                <input type="hidden" name="next" value={returnTo ?? ""} />
                <LearningBudgetInput
                  initial={ckbDecimal(budget.limit ?? budget.suggested)}
                  presets={budgetPresetAmounts(used, BigInt(budget.maximum))}
                />
                <p id="budget-help" className="micro muted">
                  Maximum {ckb(budget.maximum)}. Enter up to eight decimal
                  places. Authorizing a learning budget does not charge you. You
                  confirm each purchase separately.
                </p>
                <label className="check-label">
                  <input
                    type="checkbox"
                    name="authorized"
                    value="yes"
                    required
                  />
                  I authorize this{" "}
                  {checkoutMode === "pudge" ? "Fiber Testnet" : "simulated"}{" "}
                  learning budget.
                </label>
                <div>
                  <button className="btn" type="submit">
                    Save learning budget
                  </button>
                </div>
              </form>
              <div id="budget-result">
                {result === "saved" ? (
                  <p role="status" className="notice success">
                    Learning budget saved.
                  </p>
                ) : (
                  (result === "rejected" || result === "invalid") && (
                    <p role="alert" className="notice error">
                      Enter an amount within the maximum and at least as high as
                      your settled and reserved amounts, then confirm your
                      consent.
                    </p>
                  )
                )}
              </div>
            </>
          )}
          {(returnTo || courseHref) && (
            <Link
              className="inline-link"
              href={
                returnTo
                  ? returnTo + "#curriculum"
                  : (courseHref ?? "/catalogue")
              }
            >
              Return to course
            </Link>
          )}
        </>
      ) : (
        <p role="status" className="notice">
          Learning budgets are temporarily unavailable.
        </p>
      )}
    </section>
  );
}
