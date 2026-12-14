"use client";
import { useState } from "react";

export function CopyPaymentHash({ hash }: { hash: string }) {
  const [message, setMessage] = useState("");
  return (
    <div className="stack">
      <code className="figure micro purchase-identifier">{hash}</code>
      <div className="row">
        <button
          type="button"
          className="btn alt"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(hash);
              setMessage("Payment hash copied.");
            } catch {
              setMessage("Select and copy the payment hash above.");
            }
          }}
        >
          Copy payment hash
        </button>
        <p role="status" className="micro muted">
          {message}
        </p>
      </div>
    </div>
  );
}
