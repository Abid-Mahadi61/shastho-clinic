import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { formatDhakaDateTime } from "@/lib/dates";

export const metadata = { title: "Audit log · Shastho Clinic (demo)" };

export default async function AuditPage() {
  await requirePermission("audit", "read");
  const rows = await prisma.auditEvent.findMany({
    orderBy: { id: "desc" },
    take: 50,
    include: { user: { select: { name: true } } },
  });
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 style={{ fontSize: 26 }}>Audit log</h1>
        <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>
          The latest 50 events, in Dhaka time. Filters and CSV export arrive with the audit log viewer.
        </p>
      </div>
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="t" data-testid="audit-table">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">User</th>
              <th scope="col">Role</th>
              <th scope="col">Action</th>
              <th scope="col">Outcome</th>
              <th scope="col">Patient</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id.toString()} data-testid="audit-row">
                <td>{formatDhakaDateTime(r.at)}</td>
                <td>{r.user?.name ?? "Unknown"}</td>
                <td>{r.role ?? "—"}</td>
                <td>
                  <code>{r.action}</code>
                </td>
                <td>{r.outcome}</td>
                <td>{r.patientId ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
