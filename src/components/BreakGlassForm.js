"use client";

import { requestBreakGlass } from "@/app/actions/breakglass";
import { useActionForm } from "@/hooks/useActionForm";
import Field from "./Field";
import FormError from "./FormError";

export default function BreakGlassForm({ patientId, returnTo, minutes }) {
  const [state, onSubmit, pending] = useActionForm(requestBreakGlass);
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="card stack"
      style={{ maxWidth: 640, borderColor: "#f0c36d" }}
      data-testid="breakglass-form"
    >
      <h2 style={{ fontSize: 18 }}>Emergency access (break-glass)</h2>
      <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>
        This patient is outside your scope. In an emergency you can open the record for {minutes} minutes. Your reason
        and every action you take are flagged in the audit log for review.
      </p>
      <FormError state={state} testId="breakglass-error" />
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <Field
        label="Reason (required)"
        name="reason"
        as="textarea"
        testId="breakglass-reason-input"
        error={state?.error?.fields?.reason}
      />
      <div className="row">
        <button className="btn btn-danger" type="submit" disabled={pending} data-testid="breakglass-submit-button">
          Open record for {minutes} minutes
        </button>
      </div>
    </form>
  );
}
