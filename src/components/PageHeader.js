export default function PageHeader({ title, subtitle, testId, children }) {
  return (
    <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end", gap: 16 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 data-testid={testId} style={{ fontSize: 26 }}>
          {title}
        </h1>
        {subtitle && <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>{subtitle}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}
