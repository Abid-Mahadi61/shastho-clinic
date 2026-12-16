"use client";

import { useActionState } from "react";
import { addCareTeamPatient } from "@/app/actions/users";
import FormError from "./FormError";
import Notice from "./Notice";

export default function CareTeamForm({ userId }) {
  const [state, action, pending] = useActionState(addCareTeamPatient, null);
  return (
    <form action={action} className="stack" data-testid="careteam-add-form">
      <input type="hidden" name="userId" value={userId} />
      <FormError state={state} testId="careteam-error" />
      {state?.ok && (
        <Notice tone="ok" testId="careteam-saved">
          {state.data.message}
        </Notice>
      )}
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div className="field" style={{ flex: "1 1 200px" }}>
          <label htmlFor="careteam-mrn">Add patient by MRN</label>
          <input
            id="careteam-mrn"
            name="mrn"
            className="in"
            placeholder="SC-000123"
            data-testid="careteam-mrn-input"
            aria-invalid={state?.error?.fields?.mrn ? true : undefined}
          />
          {state?.error?.fields?.mrn && <span className="field-error">{state.error.fields.mrn}</span>}
        </div>
        <button className="btn2" type="submit" disabled={pending} data-testid="careteam-add-button">
          Add
        </button>
      </div>
    </form>
  );
}
