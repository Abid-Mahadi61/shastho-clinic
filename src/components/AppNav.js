import NavLink from "./NavLink";
import { can } from "@/lib/permissions";

// Menu items are hidden without permission, but every page also checks on the server.
const staff = (u) => u.scope !== "OWN";
const ITEMS = [
  { href: "/dashboard", label: "Dashboard", testId: "nav-dashboard", show: () => true },
  { href: "/portal", label: "My portal", testId: "nav-portal", show: (u) => u.scope === "OWN" && Boolean(u.patientId) },
  { href: "/users", label: "Users", testId: "nav-users", show: (u) => can(u, "users", "manage") },
  { href: "/patients", label: "Patients", testId: "nav-patients", show: (u) => staff(u) && can(u, "patients", "read") },
  {
    href: "/appointments",
    label: "Appointments",
    testId: "nav-appointments",
    show: (u) => staff(u) && can(u, "appointments", "read"),
  },
  { href: "/lab", label: "Lab queue", testId: "nav-lab", show: (u) => staff(u) && can(u, "lab_orders", "read") },
  { href: "/audit", label: "Audit log", testId: "nav-audit", show: (u) => can(u, "audit", "read") },
];

export default function AppNav({ user }) {
  return (
    <nav
      aria-label="Main"
      style={{
        flex: "1 1 200px",
        maxWidth: 232,
        padding: "20px 12px",
        borderRight: "1px solid var(--line)",
        background: "#fff",
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      {ITEMS.filter((item) => item.show(user)).map((item) => (
        <NavLink key={item.href} href={item.href} testId={item.testId}>
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
