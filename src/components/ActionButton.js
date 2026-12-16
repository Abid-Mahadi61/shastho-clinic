"use client";

import { useActionState } from "react";

/** One button that runs a server action with fixed hidden fields, and shows its error. */
export default function ActionButton({ action, fields, label, pendingLabel, testId, className = "btn btn-sm" }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="row" style={{ gap: 8 }}>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <button className={className} type="submit" disabled={pending} data-testid={testId}>
        {pending ? (pendingLabel ?? "Working…") : label}
      </button>
      {state && !state.ok && (
        <span className="field-error" role="alert" data-testid={`${testId}-error`}>
          {state.error.message}
        </span>
      )}
      {state?.ok && state.data?.message && (
        <span className="muted" role="status" data-testid={`${testId}-done`}>
          {state.data.message}
        </span>
      )}
    </form>
  );
}
