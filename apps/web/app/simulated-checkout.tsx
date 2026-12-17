"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { ckb } from "../lib/money";
import {
  CheckoutSummary,
  quoteSchema,
  type CheckoutCourse,
} from "./checkout-summary";
import { purchaseStatus } from "../lib/purchase-view";

const submissionSchema = z.object({ key: z.uuid(), quoteId: z.uuid() });
const errorSchema = z.object({ error: z.object({ code: z.string() }) });
const errors: Record<string, string> = {
  rate_limited: "Too many requests. Wait a moment and try again.",
  liquidity_unavailable:
    "The sponsored payment route does not have enough available liquidity.",
  global_limit: "The sponsored payment limit has been reached.",
  request_key_conflict: "This submission key belongs to a different quote.",
  already_owned: "You already have access to these lessons.",
  sign_in_required: "Sign in to continue.",
  allowance_exceeded:
    "The available Testnet sponsorship for this account cannot cover this purchase.",
  price_version_unavailable:
    "This course price is unavailable. Your existing access is preserved.",
  budget_exceeded:
    "Your available learning budget does not cover the purchase amount plus the maximum routing fee.",
  quote_stale:
    "This quote is out of date. Get a fresh quote and review it before confirming.",
  coverage_busy:
    "A purchase for this course is still being verified. Check purchase history and wait for the result before starting another purchase.",
  worker_unavailable:
    "Payment is temporarily unavailable. This purchase was not accepted.",
  checkout_paused: "Checkout is paused.",
  testnet_offer_unavailable:
    "This offer is currently unavailable for your account.",
  simulation_not_available_for_account:
    "Checkout is currently unavailable for your account.",
};
function saved(key: string) {
  try {
    return submissionSchema.safeParse(
      JSON.parse(window.localStorage.getItem(key) ?? "null"),
    ).data;
  } catch {
    return undefined;
  }
}
function save(key: string, submission?: z.infer<typeof submissionSchema>) {
  try {
    if (submission)
      window.localStorage.setItem(key, JSON.stringify(submission));
    else window.localStorage.removeItem(key);
  } catch {
    /* Server idempotency and coverage checks still apply. */
  }
}
async function post(path: string, payload: object, key?: string) {
  const response = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(key && { "Idempotency-Key": key }),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  const body: unknown = await response.json();
  return {
    ok: response.ok,
    body,
    code: errorSchema.safeParse(body).data?.error.code,
  };
}

export function SimulatedCheckout({
  courseId,
  learnerId,
  checkpointId,
  course,
  email,
  authorized,
  available,
  returnTo,
  upgrade,
  sponsored = false,
}: {
  courseId: string;
  learnerId: string;
  checkpointId?: string;
  course: CheckoutCourse;
  email?: string;
  authorized?: boolean;
  available: string;
  returnTo: string;
  upgrade?: boolean;
  sponsored?: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const running = useRef(false);
  const inMemory = useRef<z.infer<typeof submissionSchema> | undefined>(
    undefined,
  );
  const storageKey = "lessonlatch.confirm." + learnerId + "." + courseId;
  const [quote, setQuote] = useState<z.infer<typeof quoteSchema>>();
  const [uncertain, setUncertain] = useState(false);
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const read = () => setUncertain(Boolean(saved(storageKey)));
    const timer = setTimeout(read, 0);
    window.addEventListener("storage", read);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", read);
    };
  }, [storageKey]);

  useEffect(() => {
    if (!quote) return;
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    title.current?.focus();
    const timer = setTimeout(
      () => setExpired(true),
      Math.max(0, Date.parse(quote.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [quote]);

  async function requestQuote() {
    if (running.current) return;
    if (saved(storageKey) || inMemory.current) {
      setUncertain(true);
      return;
    }
    running.current = true;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const result = await post("/api/v1/purchase-quotes", {
        courseId,
        offer: checkpointId
          ? { kind: "checkpoint", checkpointId }
          : { kind: "course_access" },
      });
      if (!result.ok) {
        setMessage(
          errors[result.code ?? ""] ??
            "A quote is unavailable. Try again shortly.",
        );
        return;
      }
      const next = quoteSchema.parse(result.body);
      if (
        next.courseId !== courseId ||
        next.uncoveredCheckpointIds.some(
          (id) => !course.checkpoints.some((cp) => cp.id === id),
        )
      )
        throw new Error("Course coverage unavailable");
      setExpired(Date.parse(next.expiresAt) <= Date.now());
      setQuote(next);
    } catch {
      setMessage("A quote is temporarily unavailable.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  async function submit(recover = false) {
    if (running.current) return;
    const previous = saved(storageKey) ?? inMemory.current;
    if (!recover && previous) {
      setUncertain(true);
      dialog.current?.close();
      return;
    }
    if (!recover && quote && Date.parse(quote.expiresAt) <= Date.now()) {
      setExpired(true);
      return;
    }
    const submission = recover
      ? previous
      : quote && !expired
        ? { key: crypto.randomUUID(), quoteId: quote.quoteId }
        : undefined;
    if (!submission) return;
    running.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    inMemory.current = submission;
    save(storageKey, submission);
    try {
      const result = await post(
        "/api/v1/purchases",
        { quoteId: submission.quoteId, accepted: true },
        submission.key,
      );
      if (result.ok) {
        const payment = purchaseStatus.parse(result.body);
        inMemory.current = undefined;
        save(storageKey);
        setUncertain(false);
        dialog.current?.close();
        // Navigate only after the existing checkout call returns a purchase ID.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.href = "/account/payments/" + payment.purchaseId;
        return;
      }
      const rejection = errors[result.code ?? ""];
      if (rejection) {
        inMemory.current = undefined;
        save(storageKey);
        setUncertain(false);
        if (dialog.current?.open) setError(rejection);
        else setMessage(rejection);
        if (result.code === "quote_stale") setExpired(true);
        if (
          result.code === "coverage_busy" ||
          result.code === "budget_exceeded"
        )
          router.refresh();
        return;
      }
      throw new Error("Indeterminate confirmation");
    } catch {
      setUncertain(true);
      dialog.current?.close();
      setMessage(
        "We can’t confirm whether your purchase was submitted. Check the previous submission before starting another purchase.",
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {uncertain ? (
        <div className="stack">
          <p role="status">
            This purchase may have been submitted. Check the previous submission
            before starting another purchase.
          </p>
          <button
            className="btn alt"
            aria-busy={busy}
            disabled={busy}
            onClick={() => submit(true)}
          >
            Check previous submission
          </button>
        </div>
      ) : (
        <div>
          <button
            ref={trigger}
            type="button"
            className="btn"
            aria-busy={busy}
            disabled={busy}
            onClick={() => requestQuote()}
          >
            {busy
              ? "Getting quote…"
              : checkpointId
                ? "Buy checkpoint"
                : upgrade
                  ? "Review course upgrade"
                  : "Buy full course"}
          </button>
        </div>
      )}
      {message && (
        <p className="notice warning" role="alert">
          {message}
        </p>
      )}
      <dialog
        ref={dialog}
        className="pay-dialog checkout-dialog"
        aria-labelledby={"checkout-title-" + (checkpointId ?? courseId)}
        onCancel={(event) => {
          if (running.current) event.preventDefault();
        }}
        onClose={() => {
          setQuote(undefined);
          trigger.current?.focus();
        }}
      >
        {quote && (
          <div className="stack">
            <h2
              ref={title}
              tabIndex={-1}
              id={"checkout-title-" + (checkpointId ?? courseId)}
            >
              Review your purchase
            </h2>
            <CheckoutSummary
              quote={quote}
              course={course}
              email={email}
              authorized={authorized}
              available={available}
              sponsored={sponsored}
              returnTo={returnTo}
            />
            <div className="row">
              {(error || expired) && (
                <p className="notice error" role="alert">
                  {error ||
                    "This quote expired. Get a fresh quote and review its amounts before confirming."}
                </p>
              )}
            </div>
            {!expired && (
              <p className="micro muted">
                {quote.mode === "pudge"
                  ? "Maximum authorized Testnet charge"
                  : "Maximum simulated charge"}
                :{" "}
                <strong className="figure">
                  {ckb(quote.maxDebitShannons)}
                </strong>
                , including up to{" "}
                <strong className="figure">{ckb(quote.feeCapShannons)}</strong>{" "}
                in routing fees.
              </p>
            )}
            <div className="row checkout-actions">
              <button
                type="button"
                className="btn alt"
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </button>
              {expired ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => requestQuote()}
                >
                  Get fresh quote
                </button>
              ) : (
                <button
                  type="button"
                  className="btn"
                  aria-busy={busy}
                  disabled={
                    busy ||
                    (!sponsored &&
                      (authorized === false ||
                        BigInt(available) < BigInt(quote.maxDebitShannons)))
                  }
                  onClick={() => submit()}
                >
                  {busy
                    ? "Submitting…"
                    : quote.mode === "pudge"
                      ? "Confirm Testnet purchase"
                      : "Confirm simulated purchase"}
                </button>
              )}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
