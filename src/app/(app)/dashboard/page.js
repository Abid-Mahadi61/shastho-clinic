import { requireUser } from "@/lib/guard";
import { ALL_PERMISSIONS, can } from "@/lib/permissions";
import { templateLabel } from "@/lib/templates";

export const metadata = { title: "Dashboard · Shastho Clinic (demo)" };

const SCOPE_TEXT = {
  ALL: "All patients",
  DEPARTMENT: "Patients in your department",
  ASSIGNED: "Patients on your care team",
  OWN: "Your own record only",
};

export default async function DashboardPage() {
  const user = await requireUser();
  const granted = ALL_PERMISSIONS.filter((p) => {
    const [module, action] = p.split(".");
    return can(user, module, action);
  });
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 data-testid="dashboard-heading" style={{ fontSize: 26 }}>
          Welcome, {user.name}
        </h1>
        <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>
          Signed in as {templateLabel(user.template)}. More of the clinic opens up as each module is built.
        </p>
      </div>
      <section
        className="card"
        data-testid="dashboard-access-summary"
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
      >
        <span className="lbl">Your access</span>
        <p style={{ margin: 0, fontSize: 14 }}>
          Data scope: <strong data-testid="dashboard-scope">{SCOPE_TEXT[user.scope] ?? "None"}</strong>
        </p>
        <ul
          data-testid="dashboard-permission-list"
          style={{ margin: 0, paddingLeft: 18, columns: "220px", fontSize: 14, lineHeight: 1.7 }}
        >
          {granted.length === 0 && <li>No permissions yet. Ask a clinic admin.</li>}
          {granted.map((p) => (
            <li key={p}>
              <code>{p}</code>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
