import Link from "next/link";
import { z } from "zod";
import { shannons } from "@lessonlatch/validation";
import { receiptKinds } from "../lib/library";
import { budgetAccountHref, budgetReturnCourse } from "../lib/learning-budget";
import { ckb, dollars, remaining } from "../lib/money";
import { signOut } from "./account/actions";
import "./account/purchase-experience.css";

export const quoteSchema = z.object({
  quoteId: z.uuid(),
  courseId: z.uuid(),
  uncoveredCheckpointIds: z.array(z.uuid()).min(1),
  principalShannons: shannons,
  feeCapShannons: shannons,
  referencePriceCents: shannons,
  maxDebitShannons: shannons,
  referenceCreditCents: shannons,
  referenceFullCents: shannons,
  expiresAt: z.iso.datetime({ offset: true }),
  kind: z.enum(["checkpoint", "full_course", "upgrade"]),
  mode: z.enum(["simulation", "pudge"]),
});

export type CheckoutCourse = {
  title: string;
  cover?: string;
  checkpoints: {
    id: string;
    title: string;
    owned: boolean;
    lessons: string[];
  }[];
};

export function CheckoutSummary({
  quote,
  course,
  email,
  available,
  authorized,
  returnTo,
  budget,
}: {
  quote: z.infer<typeof quoteSchema>;
  course: CheckoutCourse;
  email?: string;
  available: string;
  authorized?: boolean;
  returnTo: string;
  budget?: { held: string; settled: string; limit: string | null };
}) {
  const included = new Set(quote.uncoveredCheckpointIds);
  const short = BigInt(available) < BigInt(quote.maxDebitShannons);
  const budgetUrl = budgetAccountHref(budgetReturnCourse(returnTo));
  return (
    <>
      <div className="checkout-identity">
        <p className="muted">
          Purchasing as{" "}
          <strong>{email ?? "your signed-in learner account"}</strong>
        </p>
        <form action={signOut}>
          <input name="next" type="hidden" value={returnTo} />
          <button className="inline-link" type="submit">
            Sign out to switch accounts
          </button>
        </form>
      </div>
      <div className="checkout-heading">
        <div>
          <span className="tag">
            {quote.mode === "pudge"
              ? "Fiber Testnet purchase"
              : "Simulated checkout"}
          </span>
          <h3>{course.title}</h3>
          <p className="muted">{receiptKinds[quote.kind]}</p>
        </div>
      </div>
      <div className="checkout-columns">
        <section
          className="panel stack checkout-amounts"
          aria-label="Price and learning budget"
        >
          <h3>Price and learning budget</h3>
          <dl className="details-list micro">
            <dt>USD reference price</dt>
            <dd className="figure">{dollars(quote.referencePriceCents)} USD</dd>
            <dt>
              {quote.mode === "pudge"
                ? "Testnet purchase amount"
                : "Simulated purchase amount"}
            </dt>
            <dd className="figure">{ckb(quote.principalShannons)}</dd>
            <dt>Maximum routing fee</dt>
            <dd className="figure">{ckb(quote.feeCapShannons)}</dd>
            <dt>
              {quote.mode === "pudge"
                ? "Maximum authorized Testnet charge"
                : "Maximum simulated charge"}
            </dt>
            <dd className="figure">
              <strong>{ckb(quote.maxDebitShannons)}</strong>
            </dd>
            {budget && (
              <>
                <dt>Authorized total</dt>
                <dd>{budget.limit === null ? "None" : ckb(budget.limit)}</dd>
                <dt>Reserved</dt>
                <dd>{ckb(budget.held)}</dd>
                <dt>Settled spending</dt>
                <dd>{ckb(budget.settled)}</dd>
              </>
            )}
            <dt>Available learning budget</dt>
            <dd className="figure">{ckb(available)}</dd>
            {budget && (
              <>
                <dt>Available after maximum charge</dt>
                <dd>{ckb(remaining(available, quote.maxDebitShannons))}</dd>
              </>
            )}
            <dt>Credit toward the full course</dt>
            <dd className="figure">{dollars(quote.referenceCreditCents)}</dd>
            <dt>Course price remaining before purchase (USD reference)</dt>
            <dd className="figure">
              {dollars(
                remaining(quote.referenceFullCents, quote.referenceCreditCents),
              )}
            </dd>
            <dt>Course price remaining after purchase (USD reference)</dt>
            <dd className="figure">
              {dollars(
                remaining(
                  quote.referenceFullCents,
                  quote.referenceCreditCents,
                  quote.referencePriceCents,
                ),
              )}
            </dd>
          </dl>
          <p className="micro muted">
            USD figures are reference prices. The final charge includes the
            purchase amount and the routing fee once it is verified.
          </p>
        </section>
        <section
          className="panel stack checkout-coverage"
          aria-label="Checkpoints covered"
        >
          <h3>Course access</h3>
          <ul>
            {course.checkpoints.map((checkpoint) => {
              const covers = included.has(checkpoint.id);
              return (
                <li key={checkpoint.id}>
                  <strong>{checkpoint.title}</strong>
                  <span
                    className={
                      "tag " +
                      (covers
                        ? "quote-included"
                        : checkpoint.owned
                          ? "owned"
                          : "")
                    }
                  >
                    {covers
                      ? "Included in this purchase"
                      : checkpoint.owned
                        ? "You already have access"
                        : "Remains locked"}
                  </span>
                  {covers && checkpoint.lessons.length > 0 && (
                    <ul className="checkout-lessons">
                      {checkpoint.lessons.map((lesson) => (
                        <li key={lesson}>{lesson}</li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="micro muted">
            Included lessons unlock after payment is verified.
          </p>
        </section>
      </div>
      <p className="micro muted">
        Quote valid until{" "}
        <time dateTime={quote.expiresAt}>
          {new Intl.DateTimeFormat("en-GB", {
            dateStyle: "medium",
            timeStyle: "medium",
            timeZone: "UTC",
          }).format(new Date(quote.expiresAt))}{" "}
          UTC
        </time>
        . If it expires, get a fresh quote and review it before confirming.
      </p>
      {!budget && (authorized === false || short) && (
        <p className="notice warning" role="status">
          {authorized === false
            ? "Authorize a learning budget before confirming this purchase."
            : "Your available learning budget is below the maximum charge, including the routing fee."}{" "}
          <Link href={budgetUrl} className="inline-link">
            Update learning budget
          </Link>{" "}
          Then return to this course for a fresh quote.
        </p>
      )}
    </>
  );
}
