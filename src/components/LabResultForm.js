"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { enterLabResult } from "@/app/actions/labs";
import { useActionForm } from "@/hooks/useActionForm";

/** Lab technician's entry: value with unit and reference range (pre-filled from the catalogue). */
export default function LabResultForm({ orderId, defaults }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useActionForm(enterLabResult);
  const fields = state?.error?.fields ?? {};
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  const input = (name, label, value, width = 90) => (
    <div className="field" style={{ width }}>
      <label htmlFor={`${name}-${orderId}`} style={{ fontSize: 12 }}>
        {label}
      </label>
      <input
        id={`${name}-${orderId}`}
        name={name}
        className="in"
        style={{ height: 34, fontSize: 14 }}
        defaultValue={value ?? ""}
        inputMode={name === "unit" ? undefined : "decimal"}
        aria-invalid={fields[name] ? true : undefined}
        data-testid={`labs-result-${name === "refLow" ? "ref-low" : name === "refHigh" ? "ref-high" : name}-input`}
      />
    </div>
  );
  return (
    <form onSubmit={onSubmit} noValidate className="stack" style={{ gap: 6 }} data-testid="labs-result-form">
      <input type="hidden" name="orderId" value={orderId} />
      <div className="row" style={{ alignItems: "flex-end", gap: 6 }}>
        {input("value", "Result", defaults.value)}
        {input("unit", "Unit", defaults.unit, 80)}
        {input("refLow", "Ref low", defaults.refLow, 80)}
        {input("refHigh", "Ref high", defaults.refHigh, 80)}
        <button className="btn btn-sm" type="submit" disabled={pending} data-testid="labs-result-save-button">
          Save
        </button>
      </div>
      {state && !state.ok && (
        <span className="field-error" role="alert" data-testid="labs-result-error">
          {Object.values(fields)[0] ?? state.error.message}
        </span>
      )}
      {state?.ok && (
        <span className={state.data.isAbnormal ? "field-error" : "muted"} role="status" data-testid="labs-result-saved">
          {state.data.message}
        </span>
      )}
    </form>
  );
}
