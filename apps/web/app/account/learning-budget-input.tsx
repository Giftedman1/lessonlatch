"use client";

import { useState } from "react";

export function LearningBudgetInput({
  initial,
  presets,
}: {
  initial: string;
  presets: string[];
}) {
  const [value, setValue] = useState(initial);

  return (
    <>
      <label htmlFor="limit">Learning budget (CKB)</label>
      <input
        id="limit"
        name="limitCkb"
        type="text"
        inputMode="decimal"
        spellCheck={false}
        required
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-describedby="budget-help budget-result"
      />
      {presets.length > 0 && (
        <div className="row" role="group" aria-label="Preset learning budgets">
          {presets.map((preset) => (
            <button
              key={preset}
              type="button"
              className="btn alt"
              onClick={() => setValue(preset)}
            >
              {preset} CKB
            </button>
          ))}
        </div>
      )}
    </>
  );
}
