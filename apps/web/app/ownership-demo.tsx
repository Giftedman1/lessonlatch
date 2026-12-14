"use client";

import { useState } from "react";
import { ckb, dollars } from "../lib/money";

type Checkpoint = {
  id: string;
  title: string;
  cents: string;
  shannons: string;
};

export function OwnershipDemo({
  checkpoints,
  fullCents,
  fullShannons,
}: {
  checkpoints: Checkpoint[];
  fullCents: string;
  fullShannons: string;
}) {
  const [owned, setOwned] = useState<string[]>([]);
  const selected = checkpoints.filter((cp) => owned.includes(cp.id));
  const full = BigInt(fullCents);
  const total = BigInt(fullShannons);
  const credit = selected.reduce((sum, cp) => sum + BigInt(cp.cents), 0n);
  const applied = selected.reduce((sum, cp) => sum + BigInt(cp.shannons), 0n);
  const remaining = full > credit ? full - credit : 0n;
  const remainingCKB = total > applied ? total - applied : 0n;
  const percent = full
    ? Math.min(100, Math.round(Number((credit * 10000n) / full) / 100))
    : 0;

  return (
    <div className="demo-grid">
      <fieldset className="demo-options">
        <legend>Choose checkpoints</legend>
        {checkpoints.map((cp) => (
          <label key={cp.id} className="demo-option">
            <input
              type="checkbox"
              checked={owned.includes(cp.id)}
              onChange={(event) => {
                const checked = event.currentTarget.checked;
                setOwned((ids) =>
                  checked ? [...ids, cp.id] : ids.filter((id) => id !== cp.id),
                );
              }}
            />
            <span>{cp.title}</span>
            <span className="figure">
              {dollars(cp.cents)} <small>{ckb(cp.shannons)}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="demo-results">
        <div className="demo-result-heading">
          <strong>Reference course price covered</strong>
          <span className="figure">{percent}%</span>
        </div>
        <progress
          className="editorial-progress"
          value={percent}
          max={100}
          aria-label="Share of the reference course price covered"
        />
        <dl>
          <div>
            <dt>Full-course price</dt>
            <dd>
              {dollars(fullCents)} · {ckb(fullShannons)}
            </dd>
          </div>
          <div>
            <dt>Credit toward the full course</dt>
            <dd>{dollars(credit.toString())}</dd>
          </div>
          <div>
            <dt>Remaining price</dt>
            <dd>
              {dollars(remaining.toString())} · {ckb(remainingCKB.toString())}
            </dd>
          </div>
        </dl>
        {selected.length === checkpoints.length && (
          <p className="notice success demo-ownership-confirmation">
            All paid checkpoints selected
          </p>
        )}
        <p className="sr-only" role="status" aria-atomic="true">
          {selected.length === checkpoints.length &&
            "All paid checkpoints selected. "}
          {percent}% of the reference course price covered. Credit{" "}
          {dollars(credit.toString())}. Remaining{" "}
          {dollars(remaining.toString())}, {ckb(remainingCKB.toString())}.
        </p>
        <div className="row">
          <button
            type="button"
            className="btn"
            onClick={() => setOwned(checkpoints.map((cp) => cp.id))}
            disabled={selected.length === checkpoints.length}
          >
            Simulate upgrade
          </button>
          <button
            type="button"
            className="btn alt"
            onClick={() => setOwned([])}
            disabled={!owned.length}
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
