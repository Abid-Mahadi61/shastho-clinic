"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { recordVitals } from "@/app/actions/vitals";
import { useActionForm } from "@/hooks/useActionForm";
import { VITAL_FIELDS } from "@/lib/vitals";
import Field from "./Field";
import FormError from "./FormError";
import Notice from "./Notice";

const IDS = {
  systolic: "systolic",
  diastolic: "diastolic",
  heartRate: "heart-rate",
  temperatureC: "temperature",
  spo2: "spo2",
  weightKg: "weight",
  heightCm: "height",
};

export default function VitalsForm({ visitId, initial }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useActionForm(recordVitals);
  const fields = state?.error?.fields ?? {};
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  return (
    <form onSubmit={onSubmit} noValidate className="stack" data-testid="vitals-form">
      <FormError state={state} testId="vitals-form-error" />
      {state?.ok && (
        <Notice tone={state.data.abnormal.length ? "warn" : "ok"} testId="vitals-form-saved">
          {state.data.message}
        </Notice>
      )}
      <input type="hidden" name="visitId" value={visitId} />
      <div className="grid-form" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
        {Object.entries(VITAL_FIELDS).map(([key, rule]) => (
          <Field
            key={key}
            label={`${rule.label} (${rule.unit})`}
            name={key}
            id={`vitals-${IDS[key]}`}
            inputMode="decimal"
            defaultValue={initial?.[key] != null ? String(initial[key]) : ""}
            testId={`vitals-${IDS[key]}-input`}
            error={fields[key]}
          />
        ))}
      </div>
      <div className="row">
        <button className="btn" type="submit" disabled={pending} data-testid="vitals-save-button">
          {pending ? "Saving…" : initial ? "Update vitals" : "Save vitals"}
        </button>
        <span className="muted">BMI is calculated from weight and height.</span>
      </div>
    </form>
  );
}
