"use client";
import { useId, useState, type FormEvent } from "react";
import {
  budgetPresetAmounts,
  learningBudgetShannons,
} from "../lib/learning-budget";
import { ckb } from "../lib/money";

export function InlineCheckoutBudget({
  minimum,
  maximum,
  initial,
  busy,
  save,
}: {
  minimum: string;
  maximum: string;
  initial: string;
  busy: boolean;
  save: (value: string) => Promise<void>;
}) {
  const id = useId();
  const options = budgetPresetAmounts(BigInt(minimum), BigInt(maximum));
  const [value, setValue] = useState(options[0] ?? initial);
  const [consent, setConsent] = useState(false);
  const amount = learningBudgetShannons(value);
  const valid =
    amount !== null &&
    BigInt(amount) >= BigInt(minimum) &&
    BigInt(amount) <= BigInt(maximum);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (consent && valid && !busy) await save(value);
  }
  return (
    <form className="panel stack" onSubmit={submit}>
      <h3>Authorize a learning budget</h3>
      <p>
        This permission uses sponsored Testnet CKB. Saving it does not charge
        you, create a purchase or move funds.
      </p>
      {BigInt(minimum) > BigInt(maximum) ? (
        <p className="notice">
          This offer exceeds your sponsored limit including fees.
        </p>
      ) : (
        <>
          <label htmlFor={id}>Total learning budget (CKB)</label>
          <input
            id={id}
            type="text"
            inputMode="decimal"
            value={value}
            required
            onChange={(event) => {
              setValue(event.target.value);
              setConsent(false);
            }}
          />
          <div className="row">
            {options.map((option) => (
              <button
                className="btn alt"
                type="button"
                key={option}
                onClick={() => {
                  setValue(option);
                  setConsent(false);
                }}
              >
                {option} CKB
              </button>
            ))}
          </div>
          <p className="micro muted">
            Required total {ckb(minimum)}. Maximum cumulative authorization{" "}
            {ckb(maximum)}.
          </p>
          <label className="row">
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            I authorize this total sponsored Testnet learning budget.
          </label>
          <div>
            <button className="btn" disabled={!valid || !consent || busy}>
              Save budget and refresh quote
            </button>
          </div>
        </>
      )}
    </form>
  );
}
