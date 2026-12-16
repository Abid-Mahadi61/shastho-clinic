"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { rescheduleAppointment } from "@/app/actions/appointments";
import { useActionForm } from "@/hooks/useActionForm";
import { slotTimes } from "@/lib/appointments";
import Field from "./Field";
import FormError from "./FormError";
import Notice from "./Notice";

export default function RescheduleForm({ visitId, date, minDate }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useActionForm(rescheduleAppointment);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  const fields = state?.error?.fields ?? {};
  return (
    <form onSubmit={onSubmit} noValidate className="stack" data-testid="appointments-reschedule-form">
      <FormError state={state} testId="appointments-reschedule-error" />
      {state?.ok && (
        <Notice tone="ok" testId="appointments-reschedule-saved">
          {state.data.message}
        </Notice>
      )}
      <input type="hidden" name="visitId" value={visitId} />
      <div className="row" style={{ alignItems: "flex-end" }}>
        <Field
          label="New date"
          name="date"
          type="date"
          min={minDate}
          defaultValue={date}
          testId="appointments-reschedule-date-input"
          error={fields.date}
        />
        <Field
          label="New time"
          name="time"
          as="select"
          defaultValue=""
          testId="appointments-reschedule-time-select"
          error={fields.time}
        >
          <option value="">Choose…</option>
          {slotTimes().map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Field>
        <button className="btn2" type="submit" disabled={pending} data-testid="appointments-reschedule-button">
          Reschedule
        </button>
      </div>
    </form>
  );
}
