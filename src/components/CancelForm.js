"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { cancelAppointment } from "@/app/actions/appointments";
import { useActionForm } from "@/hooks/useActionForm";
import Field from "./Field";
import FormError from "./FormError";

export default function CancelForm({ visitId, testPrefix = "appointments" }) {
  const router = useRouter();
  const [state, onSubmit, pending] = useActionForm(cancelAppointment);
  useEffect(() => {
    if (state?.ok) router.refresh();
  }, [state, router]);
  return (
    <form onSubmit={onSubmit} noValidate className="stack" data-testid={`${testPrefix}-cancel-form`}>
      <FormError state={state} testId={`${testPrefix}-cancel-error`} />
      <input type="hidden" name="visitId" value={visitId} />
      <div className="row" style={{ alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 240px" }}>
          <Field
            label="Reason for cancelling"
            name="reason"
            id={`cancel-reason-${visitId}`}
            testId={`${testPrefix}-cancel-reason-input`}
            error={state?.error?.fields?.reason}
          />
        </div>
        <button className="btn btn-danger" type="submit" disabled={pending} data-testid={`${testPrefix}-cancel-button`}>
          Cancel appointment
        </button>
      </div>
    </form>
  );
}
