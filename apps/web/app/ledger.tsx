import Image from "next/image";
import Link from "next/link";
import { ckb, dollars, remaining } from "../lib/money";

const artwork = {
  dashboard: "Customer churn summary charts",
  preparation: "A dataset table with fields highlighted for cleaning",
  exploration: "Distribution and scatter plots for exploratory analysis",
  cohorts: "A cohort heatmap showing different churn rates",
};
export const checkpointArt = [
  "preparation",
  "exploration",
  "dashboard",
] as const;
export function Art({
  name,
  decorative = false,
}: {
  name: keyof typeof artwork;
  decorative?: boolean;
}) {
  return (
    <Image
      className="art"
      src={"/ledger/" + name + ".svg"}
      width={400}
      height={240}
      alt={decorative ? "" : artwork[name]}
    />
  );
}
export function Price({
  cents,
  shannons,
}: {
  cents: string;
  shannons?: string;
}) {
  return (
    <div>
      <span className="price">{dollars(cents)}</span>
      <span className="muted micro"> reference USD</span>
      {shannons && <div className="figure micro">{ckb(shannons)} Testnet</div>}
    </div>
  );
}
export function Ownership({
  checkpoints,
  fullCents,
  fullShannons,
  creditCents = "0",
  creditShannons = "0",
  full = false,
  action,
  pricePreview = false,
}: {
  checkpoints: { id: string; title: string; cents: string; owned?: boolean }[];
  fullCents: string;
  fullShannons?: string;
  creditCents?: string;
  creditShannons?: string;
  full?: boolean;
  action?: React.ReactNode;
  pricePreview?: boolean;
}) {
  const max = Math.max(1, ...checkpoints.map((cp) => Number(cp.cents)));
  const count = checkpoints.filter((cp) => cp.owned).length;
  return (
    <section className="panel stack ownership" aria-label="Learn-to-Own">
      <div className="row">
        <strong>Learn-to-Own</strong>
        <span className={full ? "tag owned" : "tag"}>
          {full
            ? "All paid checkpoints unlocked"
            : pricePreview
              ? checkpoints.length + " paid checkpoints"
              : count + " of " + checkpoints.length + " unlocked"}
        </span>
      </div>
      <div className="steps" role="list" aria-label="Checkpoint access">
        {checkpoints.map((cp, index) => (
          <span
            role="listitem"
            key={cp.id}
            aria-label={
              cp.title + (cp.owned ? " access granted" : " available")
            }
            className={cp.owned ? "step-owned" : ""}
            style={{
              flex: Math.max(0.5, (Number(cp.cents) / max) * 2) + " 1 0",
              height: Math.round(34 + (Number(cp.cents) / max) * 38),
            }}
          >
            {cp.owned ? "✓" : index + 1}
          </span>
        ))}
      </div>
      <dl className="micro">
        <dt>Full course price</dt>
        <dd className="figure">{dollars(fullCents)}</dd>
        {!pricePreview && (
          <>
            <dt>Credit toward the full course</dt>
            <dd className="figure">{dollars(creditCents)}</dd>
            <dt>{full ? "Remaining" : "Course price remaining"}</dt>
            <dd className="figure">
              {dollars(full ? "0" : remaining(fullCents, creditCents))}
            </dd>
          </>
        )}
        {fullShannons && (
          <>
            <dt>
              {pricePreview
                ? "Full price in Testnet CKB"
                : "Remaining in Testnet CKB"}
            </dt>
            <dd className="figure">
              {ckb(full ? "0" : remaining(fullShannons, creditShannons))}
            </dd>
          </>
        )}
      </dl>
      {action}
    </section>
  );
}
export function LearningModel() {
  return (
    <section className="section stack" aria-labelledby="learning-model">
      <h2 id="learning-model">Learn at your pace. Keep what you buy.</h2>
      <div className="tiles">
        <article className="panel stack">
          <h3>Preview the project</h3>
          <p className="muted">
            Try the opening exercise and see what each checkpoint covers.
          </p>
        </article>
        <article className="panel stack">
          <h3>Buy any checkpoint</h3>
          <p className="muted">
            Choose the exercise you need. Guidance helps you decide where to
            start.
          </p>
        </article>
        <article className="panel stack">
          <h3>Apply your credit</h3>
          <p className="muted">
            Eligible purchases reduce the remaining course price. You can
            revisit purchased lessons without another charge.
          </p>
        </article>
      </div>
      <div className="panel sand split two">
        <div className="stack">
          <span className="tag">Learning progress</span>
          <p>Mark the free preview complete when you finish its exercise.</p>
        </div>
        <div className="stack">
          <span className="tag owned">Purchased access</span>
          <p>
            Verified purchases unlock content and earn credit even before you
            finish learning.
          </p>
        </div>
      </div>
      <Link href="/catalogue" className="inline-link">
        Explore the course catalogue →
      </Link>
    </section>
  );
}
