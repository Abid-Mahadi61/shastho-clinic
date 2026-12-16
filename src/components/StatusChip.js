import { STATUS_LABELS } from "@/lib/appointments";

const TONE = {
  BOOKED: "chip-muted",
  CHECKED_IN: "chip-warn",
  IN_CONSULTATION: "chip-warn",
  COMPLETED: "chip-ok",
  CANCELLED: "chip-danger",
  NO_SHOW: "chip-danger",
};

export default function StatusChip({ status, testId }) {
  return (
    <span className={`chip ${TONE[status] ?? "chip-muted"}`} data-testid={testId} data-status={status}>
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}
