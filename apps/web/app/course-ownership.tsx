import type { ReactNode } from "react";
import { ckb, dollars, remaining } from "../lib/money";

type PaidCheckpoint = {
  id: string;
  title: string;
  cents: string;
  owned?: boolean;
};

export function CourseOwnership({
  checkpoints,
  fullCents,
  fullShannons,
  creditCents = "0",
  creditShannons = "0",
  full = false,
  known = true,
  action,
}: {
  checkpoints: PaidCheckpoint[];
  fullCents: string;
  fullShannons: string;
  creditCents?: string;
  creditShannons?: string;
  full?: boolean;
  known?: boolean;
  action?: ReactNode;
}) {
  const fullValue = BigInt(fullCents);
  const creditValue = BigInt(creditCents);
  const percent = full
    ? 100
    : fullValue === 0n
      ? 0
      : Math.min(
          100,
          Number((creditValue * 100n + fullValue / 2n) / fullValue),
        );
  const owned = checkpoints.filter((cp) => cp.owned).length;
  return (
    <section
      className="panel course-ownership"
      aria-labelledby="course-ownership-heading"
    >
      <div className="course-ownership-heading">
        <h2 id="course-ownership-heading">Learn-to-Own</h2>
        {known && (
          <span className={full ? "tag owned" : "tag"}>
            {full
              ? "All paid checkpoints unlocked"
              : owned + " of " + checkpoints.length + " unlocked"}
          </span>
        )}
      </div>
      {known && (
        <div className="course-ownership-progress">
          <label htmlFor="course-ownership-progress">
            Ownership by price <strong className="figure">{percent}%</strong>
          </label>
          <progress
            className="editorial-progress"
            id="course-ownership-progress"
            max={100}
            value={percent}
          />
        </div>
      )}
      <dl className="course-price-list">
        <div>
          <dt>Full-course reference price</dt>
          <dd>{dollars(fullCents)}</dd>
        </div>
        {known && (
          <>
            <div>
              <dt>Credit toward the full course</dt>
              <dd>{dollars(creditCents)}</dd>
            </div>
            <div>
              <dt>
                {full
                  ? "Remaining price"
                  : owned
                    ? "Remaining upgrade price"
                    : "Price to own"}
              </dt>
              <dd>{dollars(full ? "0" : remaining(fullCents, creditCents))}</dd>
            </div>
            <div>
              <dt>
                {full || owned
                  ? "Remaining course price in Testnet CKB"
                  : "Full course in Testnet CKB"}
              </dt>
              <dd>
                {ckb(full ? "0" : remaining(fullShannons, creditShannons))}
              </dd>
            </div>
          </>
        )}
      </dl>
      {known && (
        <p className="micro muted">
          {full
            ? "All paid checkpoints are available to you. Revisit them from the curriculum."
            : owned
              ? "Your credit reduces the upgrade price. An upgrade unlocks every remaining paid checkpoint."
              : "Buy a checkpoint on its own or get all paid checkpoints with the full course. Eligible checkpoint purchases reduce the remaining course price."}
        </p>
      )}
      {action}
      <p className="micro muted">
        USD reference prices and Testnet CKB amounts are listed separately.
      </p>
    </section>
  );
}
