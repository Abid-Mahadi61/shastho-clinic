import Link from "next/link";
import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { TEMPLATES, templateLabel } from "@/lib/templates";
import { can } from "@/lib/permissions";
import PageHeader from "@/components/PageHeader";

export const metadata = { title: "Users · Shastho Clinic (demo)" };

function one(v) {
  return typeof v === "string" ? v.trim() : "";
}

export default async function UsersPage({ searchParams }) {
  const actor = await requirePermission("users", "manage");
  const sp = await searchParams;
  const q = one(sp.q);
  const template = one(sp.template);
  const department = one(sp.department);
  const status = one(sp.status);
  const where = {
    ...(q
      ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }] }
      : {}),
    ...(TEMPLATES[template] ? { template } : {}),
    ...(department === "none" ? { departmentId: null } : department ? { departmentId: department } : {}),
    ...(status === "active" ? { isActive: true } : status === "inactive" ? { isActive: false } : {}),
  };
  const [users, departments] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: [{ template: "asc" }, { email: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        template: true,
        isActive: true,
        lockedUntil: true,
        department: { select: { name: true } },
      },
    }),
    prisma.department.findMany({ orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="Users" subtitle={`${users.length} users match.`} testId="users-heading">
        {can(actor, "users", "create") && (
          <Link className="btn" href="/users/new" data-testid="users-new-button">
            New user
          </Link>
        )}
      </PageHeader>
      <form className="card row" style={{ gap: 12, alignItems: "flex-end" }} data-testid="users-filter-form">
        <div className="field" style={{ flex: "2 1 220px" }}>
          <label htmlFor="users-q">Search</label>
          <input
            id="users-q"
            name="q"
            className="in"
            defaultValue={q}
            placeholder="Name or email"
            data-testid="users-search-input"
          />
        </div>
        <div className="field" style={{ flex: "1 1 160px" }}>
          <label htmlFor="users-template">Template</label>
          <select
            id="users-template"
            name="template"
            className="in"
            defaultValue={template}
            data-testid="users-filter-template"
          >
            <option value="">All</option>
            {Object.entries(TEMPLATES).map(([key, t]) => (
              <option key={key} value={key}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ flex: "1 1 160px" }}>
          <label htmlFor="users-department">Department</label>
          <select
            id="users-department"
            name="department"
            className="in"
            defaultValue={department}
            data-testid="users-filter-department"
          >
            <option value="">All</option>
            <option value="none">No department</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ flex: "1 1 140px" }}>
          <label htmlFor="users-status">Status</label>
          <select
            id="users-status"
            name="status"
            className="in"
            defaultValue={status}
            data-testid="users-filter-status"
          >
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="inactive">Deactivated</option>
          </select>
        </div>
        <button className="btn2" type="submit" data-testid="users-filter-button">
          Apply
        </button>
      </form>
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
                <td style={{ fontWeight: 600 }}>
                  <Link href={`/users/${u.id}`} data-testid="users-row-link">
                    {u.name}
                  </Link>
                </td>
                <td data-testid="users-row-email">{u.email}</td>
                <td>{templateLabel(u.template)}</td>
                <td>{u.department?.name ?? "—"}</td>
                <td data-testid="users-row-status">
                  {!u.isActive ? (
                    <span className="chip chip-muted">Deactivated</span>
                  ) : u.lockedUntil && u.lockedUntil > new Date() ? (
                    <span className="chip chip-warn">Locked</span>
                  ) : (
                    <span className="chip chip-ok">Active</span>
                  )}
                </td>
              </tr>
            ))}
            {users.length === 0 && (
              <tr>
                <td colSpan={5} data-testid="users-empty">
                  No users match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
