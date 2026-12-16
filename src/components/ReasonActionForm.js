"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useActionForm } from "@/hooks/useActionForm";

/** A small inline form: hidden ids, one required reason, one button (stop, cancel order). */
export default function ReasonActionForm({ action, fields, label, reasonLabel, testId }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useActionForm(action);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  const id = `${testId}-${Object.values(fields).join("-")}`;
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="row"
      style={{ gap: 6, alignItems: "flex-start" }}
      data-testid={`${testId}-form`}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <div className="field" style={{ minWidth: 180 }}>
        <label htmlFor={id} className="sr-only">
          {reasonLabel}
        </label>
        <input
          id={id}
          name="reason"
          className="in"
          style={{ height: 32, fontSize: 13 }}
          placeholder={reasonLabel}
          data-testid={`${testId}-reason-input`}
        />
        {state && !state.ok && (
          <span className="field-error" role="alert" data-testid={`${testId}-error`}>
            {state.error.fields?.reason ?? state.error.message}
          </span>
        )}
      </div>
      <button className="btn2 btn-sm" type="submit" disabled={pending} data-testid={`${testId}-button`}>
        {label}
      </button>
    </form>
  );
}
