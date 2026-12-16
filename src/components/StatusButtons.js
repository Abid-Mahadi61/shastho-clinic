"use client";

import { useActionState } from "react";
import { setAppointmentStatus } from "@/app/actions/appointments";

const LABELS = {
  CHECKED_IN: "Check in",
  IN_CONSULTATION: "Start consultation",
  COMPLETED: "Complete visit",
  NO_SHOW: "Mark no-show",
};

/** Only the transitions allowed from the current status are offered; the server checks again. */
export default function StatusButtons({ visitId, next }) {
  const [state, action, pending] = useActionState(setAppointmentStatus, null);
  const options = next.filter((s) => LABELS[s]);
  if (options.length === 0) return null;
  return (
    <form action={action} className="row" style={{ gap: 6 }} data-testid="appointments-status-form">
      <input type="hidden" name="visitId" value={visitId} />
      {options.map((s) => (
        <button
          key={s}
          type="submit"
          name="status"
          value={s}
          disabled={pending}
          className={s === "NO_SHOW" ? "btn2 btn-sm" : "btn btn-sm"}
          data-testid={`appointments-status-${s.toLowerCase().replace("_", "-")}`}
        >
          {LABELS[s]}
        </button>
      ))}
      {state && !state.ok && (
        <span className="field-error" role="alert" data-testid="appointments-status-error">
          {state.error.message}
        </span>
      )}
    </form>
  );
}
