import Logo from "./Logo";

// A plain centred card for the pages around sign-in (reset, forced change).
export default function AuthShell({ title, children }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", justifyContent: "center", padding: "64px 20px" }}>
      <div style={{ width: "100%", maxWidth: 440, display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="row" style={{ gap: 10 }}>
          <Logo size={30} />
          <span style={{ fontSize: 18, fontWeight: 700 }}>Shastho Clinic</span>
          <span className="chip chip-muted">Demo · synthetic data</span>
        </div>
        <section className="card stack" style={{ padding: 28, gap: 16 }}>
          <h1 style={{ fontSize: 24 }}>{title}</h1>
          {children}
        </section>
      </div>
    </div>
  );
}
