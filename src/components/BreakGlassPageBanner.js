import { formatDhakaDateTime } from "@/lib/dates";

// On the record opened through break-glass: says so, and when access ends.
export default function BreakGlassPageBanner({ expiresAt }) {
  return (
    <div className="banner-bg" role="status" data-testid="breakglass-page-banner">
      Break-glass access: you are outside your usual scope. Access ends at{" "}
      <span data-testid="breakglass-expires">{formatDhakaDateTime(expiresAt)}</span>, and everything you do here is
      flagged in the audit log.
    </div>
  );
}
