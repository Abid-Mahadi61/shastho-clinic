export default function Notice({ tone = "info", testId, children, role }) {
  return (
    <div
      className={`notice notice-${tone}`}
      data-testid={testId}
      role={role ?? (tone === "danger" ? "alert" : "status")}
    >
      {children}
    </div>
  );
}
