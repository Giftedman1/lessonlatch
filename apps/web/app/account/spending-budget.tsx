import Link from "next/link";
import type { accountData } from "../../lib/account-data";
import { ckb } from "../../lib/money";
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
  const total = budget?.limit ? BigInt(budget.limit) : 0n;
  const used = budget ? BigInt(budget.settled) + BigInt(budget.held) : 0n;
  const percent = total > 0n ? Math.min(100, Number((used * 100n) / total)) : 0;
  return (
    <section
      id="budget"
      className="panel stack"
      aria-labelledby="budget-heading"
    >
      <h2 id="budget-heading">Spending limit</h2>
      <p className="muted">
        {authorize
          ? "Set a spending cap for " +
            (checkoutMode === "pudge"
              ? "Fiber Testnet purchases."
              : "simulated purchases.")
          : "Spending limit changes are closed."}{" "}
        The limit covers purchases and routing fees. Reserved amounts reduce
        what you can spend until the payment is resolved.
      </p>
      {budget ? (
        <>
          <dl className="details-list">
            <dt>Authorized spending limit</dt>
            <dd className="figure">
              {budget.authorized && budget.limit ? ckb(budget.limit) : "None"}
            </dd>
            <dt>Available spending limit</dt>
            <dd className="figure">{ckb(available)}</dd>
            <dt>Reserved</dt>
            <dd className="figure">{ckb(budget.held)}</dd>
            <dt>Settled</dt>
            <dd className="figure">{ckb(budget.settled)}</dd>
          </dl>
          {total > 0n && (
            <>
              <label className="micro" htmlFor="budget-used">
                Settled and reserved share of limit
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
                <input
                  type="hidden"
                  name="next"
                  value={typeof next === "string" ? next : ""}
                />
                <label htmlFor="limit">Spending limit (shannons)</label>
                <input
                  id="limit"
                  name="limit"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]+"
                  required
                  defaultValue={budget.limit ?? budget.suggested}
                  aria-describedby="budget-help budget-result"
                />
                <p id="budget-help" className="micro muted">
                  Maximum {ckb(budget.maximum)}. One CKB is 100,000,000
                  shannons. Saving a limit does not make a purchase. You confirm
                  each purchase separately.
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
                  spending limit.
                </label>
                <div>
                  <button className="btn" type="submit">
                    Save spending limit
                  </button>
                </div>
              </form>
              <div id="budget-result">
                {result === "saved" ? (
                  <p role="status" className="notice success">
                    Spending limit saved.
                  </p>
                ) : (
                  (result === "rejected" || result === "invalid") && (
                    <p role="alert" className="notice error">
                      Enter an authorized limit within the maximum and at least
                      as high as your settled and reserved amounts.
                    </p>
                  )
                )}
              </div>
            </>
          )}
          {courseHref && (
            <Link className="inline-link" href={courseHref}>
              Return to course
            </Link>
          )}
        </>
      ) : (
        <p role="status" className="notice">
          Spending limits are temporarily unavailable.
        </p>
      )}
    </section>
  );
}
