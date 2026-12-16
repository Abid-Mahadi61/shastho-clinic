"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { prescribe } from "@/app/actions/prescriptions";
import { useActionForm } from "@/hooks/useActionForm";
import { FREQUENCIES } from "@/lib/frequencies";
import Field from "./Field";
import FormError from "./FormError";
import Notice from "./Notice";

export default function PrescriptionForm({ visitId, drugs }) {
  const router = useRouter();
  const ref = useRef(null);
  const [state, onSubmit, pending] = useActionForm(prescribe);
  const fields = state?.error?.fields ?? {};
  const warning = state?.error?.code === "ALLERGY_WARNING" ? state.error : null;
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      router.refresh();
    }
  }, [state, router]);
  return (
    <form ref={ref} onSubmit={onSubmit} noValidate className="stack" data-testid="rx-form">
      {!warning && <FormError state={state} testId="rx-form-error" />}
      {state?.ok && (
        <Notice tone="ok" testId="rx-form-saved">
          {state.data.message}
        </Notice>
      )}
      <input type="hidden" name="visitId" value={visitId} />
      <div className="grid-form">
        <Field label="Drug" name="drugId" as="select" defaultValue="" testId="rx-drug-select" error={fields.drugId}>
          <option value="">Choose from the catalogue…</option>
          {drugs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} {d.strength} ({d.form})
            </option>
          ))}
        </Field>
        <Field label="Dose" name="dose" placeholder="1 tablet" testId="rx-dose-input" error={fields.dose} />
        <Field
          label="Frequency"
          name="frequency"
          as="select"
          defaultValue=""
          testId="rx-frequency-select"
          error={fields.frequency}
        >
          <option value="">Choose…</option>
          {FREQUENCIES.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </Field>
        <Field
          label="Duration (days)"
          name="durationDays"
          inputMode="numeric"
          testId="rx-duration-input"
          error={fields.durationDays}
        />
      </div>
      <Field
        label="Instructions"
        name="instructions"
        placeholder="Take after food."
        testId="rx-instructions-input"
        error={fields.instructions}
      />
      {warning && (
        <div className="notice notice-danger stack" role="alert" data-testid="rx-allergy-warning" style={{ gap: 8 }}>
          <strong>{warning.message}</strong>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {warning.allergies.map((a) => (
              <li key={a.substance}>
                {a.substance}: {a.reaction} ({a.severity})
              </li>
            ))}
          </ul>
          <Field
            label="Reason to override (required)"
            name="overrideReason"
            as="textarea"
            testId="rx-override-reason-input"
            error={fields.overrideReason}
            hint="At least 10 characters. Saved with the prescription and in the audit log."
          />
        </div>
      )}
      <div className="row">
        <button
          className={warning ? "btn btn-danger" : "btn"}
          type="submit"
          disabled={pending}
          data-testid="rx-save-button"
        >
          {pending ? "Saving…" : warning ? "Override and prescribe" : "Prescribe"}
        </button>
      </div>
    </form>
  );
}
