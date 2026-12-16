"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { bookAppointment } from "@/app/actions/appointments";
import { useActionForm } from "@/hooks/useActionForm";
import Field from "./Field";
import FormError from "./FormError";

export default function BookForm({ patientId, doctorId, date, slots, afterBook = "visit" }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useActionForm(bookAppointment);
  const fields = state?.error?.fields ?? {};

  useEffect(() => {
    if (state?.ok) router.push(afterBook === "portal" ? "/portal?booked=1" : `/visits/${state.data.id}?booked=1`);
  }, [state, router, afterBook]);

  if (slots.length === 0) {
    return (
      <p className="muted" data-testid="booking-no-slots">
        No free slots that day. Try another date.
      </p>
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="stack" data-testid="booking-form">
      <FormError state={state} testId="booking-error" />
      <input type="hidden" name="patientId" value={patientId} />
      <input type="hidden" name="doctorId" value={doctorId} />
      <input type="hidden" name="date" value={date} />
      <div className="grid-form">
        <Field
          label="Time (Dhaka)"
          name="time"
          as="select"
          defaultValue=""
          testId="booking-time-select"
          error={fields.time}
        >
          <option value="">Choose a slot…</option>
          {slots.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Field>
        <Field label="Reason for visit" name="reason" testId="booking-reason-input" error={fields.reason} />
      </div>
      <div className="row">
        <button className="btn" type="submit" disabled={pending} data-testid="booking-submit-button">
          {pending ? "Booking…" : "Book appointment"}
        </button>
      </div>
    </form>
  );
}
