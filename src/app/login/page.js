import { redirect } from "next/navigation";
import Logo from "@/components/Logo";
import LoginForm from "@/components/LoginForm";
import { getCurrentUser } from "@/lib/session";

export const metadata = { title: "Sign in · Shastho Clinic (demo)" };

export default async function LoginPage({ searchParams }) {
  if (await getCurrentUser()) redirect("/dashboard");
  const { next, reason } = await searchParams;
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexWrap: "wrap" }}>
      <div
        style={{
          flex: "1 1 420px",
          background: "var(--header)",
          color: "var(--header-ink)",
          padding: 56,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 40,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Logo size={36} />
          <span style={{ fontSize: 20, fontWeight: 700 }}>Shastho Clinic</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 440 }}>
          <h1 style={{ fontSize: 40, lineHeight: 1.15, letterSpacing: "-0.02em" }}>
            One outpatient clinic, six ways to see it.
          </h1>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: "var(--header-muted)" }}>
            Each login sees only what its permissions allow, checked on the server for every page and every action.
          </p>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 8,
            fontSize: 13,
            lineHeight: 1.5,
            color: "var(--header-muted)",
          }}
        >
          <span
            data-testid="login-demo-banner"
            style={{
              alignSelf: "flex-start",
              background: "#14574A",
              color: "var(--header-ink)",
              padding: "4px 10px",
              borderRadius: 999,
              fontWeight: 600,
            }}
          >
            Demo · synthetic data only
          </span>
          <span>
            Not medical software. Stores no real patient data and gives no medical advice. The first load can take up to
            a minute while the demo server wakes.
          </span>
        </div>
      </div>
      <div
        style={{
          flex: "999 1 560px",
          minWidth: 0,
          padding: 56,
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
        }}
      >
        <LoginForm next={typeof next === "string" ? next : ""} reason={typeof reason === "string" ? reason : ""} />
      </div>
    </div>
  );
}
