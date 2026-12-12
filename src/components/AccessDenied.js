import Link from "next/link";

// The one shared Access denied view. Tests look for data-testid="access-denied".
export default function AccessDenied() {
  return (
    <section
      className="card"
      data-testid="access-denied"
      style={{
        maxWidth: 640,
        padding: 36,
        display: "flex",
        flexDirection: "column",
        gap: 16,
        alignItems: "flex-start",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 52,
          height: 52,
          borderRadius: 14,
          background: "var(--danger-bg)",
          color: "#A3271B",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <svg
          width="26"
          height="26"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      </span>
      <h1 style={{ fontSize: 28 }}>Access denied</h1>
      <p
        data-testid="access-denied-message"
        style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: "var(--ink-2)" }}
      >
        You don&apos;t have permission to open this page. If you think you should, ask a clinic admin to check your
        access.
      </p>
      <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>This attempt was recorded in the audit log.</p>
      <Link className="btn" href="/dashboard" data-testid="access-denied-back-button">
        Back to dashboard
      </Link>
    </section>
  );
}
