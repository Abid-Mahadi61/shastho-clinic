import Logo from "./Logo";
import LogoutButton from "./LogoutButton";
import { templateLabel } from "@/lib/templates";

function initials(name) {
  return name
    .replace(/^Dr\.?\s+/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export default function AppHeader({ user }) {
  const role = [templateLabel(user.template), user.departmentName].filter(Boolean).join(" · ");
  return (
    <header
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 16,
        padding: "12px 24px",
        background: "var(--header)",
        color: "var(--header-ink)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <Logo />
        <span style={{ fontSize: 17, fontWeight: 700 }}>Shastho Clinic</span>
      </div>
      <span
        className="chip"
        data-testid="app-demo-banner"
        style={{ background: "#14574A", color: "var(--header-ink)" }}
      >
        Demo · synthetic data
      </span>
      <div style={{ flex: 1 }} />
      <div data-testid="app-user-menu" style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span
          aria-hidden="true"
          style={{
            width: 32,
            height: 32,
            borderRadius: "50%",
            background: "var(--mint)",
            color: "var(--header)",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {initials(user.name)}
        </span>
        <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.25 }}>
          <span data-testid="app-user-name" style={{ fontSize: 14, fontWeight: 600 }}>
            {user.name}
          </span>
          <span data-testid="app-user-role" style={{ fontSize: 12, color: "var(--header-muted)" }}>
            {role}
          </span>
        </span>
      </div>
      <LogoutButton />
    </header>
  );
}
