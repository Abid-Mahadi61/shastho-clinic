import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { templateLabel } from "@/lib/templates";

export const metadata = { title: "Users · Shastho Clinic (demo)" };

export default async function UsersPage() {
  await requirePermission("users", "manage");
  const users = await prisma.user.findMany({
    orderBy: [{ template: "asc" }, { email: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      template: true,
      isActive: true,
      department: { select: { name: true } },
    },
  });
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 style={{ fontSize: 26 }}>Users</h1>
        <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>
          Creating users and editing the permission grid arrive in the next phase.
        </p>
      </div>
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="t" data-testid="users-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Template</th>
              <th scope="col">Department</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} data-testid="users-row">
                <td style={{ fontWeight: 600 }}>{u.name}</td>
                <td>{u.email}</td>
                <td>{templateLabel(u.template)}</td>
                <td>{u.department?.name ?? "—"}</td>
                <td>{u.isActive ? "Active" : "Deactivated"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
