import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { formatDhakaDateTime } from "@/lib/dates";
import { MODULES } from "@/lib/permissions";
import { auditFilters, filterQuery } from "@/lib/auditQuery";
import { writeAudit } from "@/lib/audit";
import PageHeader from "@/components/PageHeader";

export const metadata = { title: "Audit log · Shastho Clinic (demo)" };

const PAGE_SIZE = 50;

export default async function AuditPage({ searchParams }) {
  const actor = await requirePermission("audit", "read");
  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page, 10) || 1);
  const { filters, where } = await auditFilters(sp);
  const [total, rows, users] = await Promise.all([
    prisma.auditEvent.count({ where }),
    prisma.auditEvent.findMany({
      where,
      orderBy: { id: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { user: { select: { name: true } } },
    }),
    prisma.user.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const patientIds = [...new Set(rows.map((r) => r.patientId).filter(Boolean))];
  const patients = await prisma.patient.findMany({
    where: { id: { in: patientIds } },
    select: { id: true, mrn: true },
  });
  const mrn = Object.fromEntries(patients.map((p) => [p.id, p.mrn]));
  await writeAudit({ user: actor, action: "audit.read", module: "audit", detail: { filters, page } });
  const qs = filterQuery(filters);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <PageHeader
        title="Audit log"
        subtitle={`${total} events match. Times are Dhaka time. Rows can't be edited or deleted.`}
        testId="audit-heading"
      >
        <a className="btn2" href={`/audit/export${qs ? `?${qs}` : ""}`} data-testid="audit-export-button">
          Export CSV
        </a>
      </PageHeader>
      <form className="card grid-form" style={{ alignItems: "end" }} data-testid="audit-filter-form">
        <div className="field">
          <label htmlFor="audit-user">User</label>
          <select
            id="audit-user"
            name="user"
            className="in"
            defaultValue={filters.user}
            data-testid="audit-filter-user"
          >
            <option value="">Anyone</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="audit-patient">Patient (MRN)</label>
          <input
            id="audit-patient"
            name="patient"
            className="in"
            defaultValue={filters.patient}
            placeholder="SC-000001"
            data-testid="audit-filter-patient"
          />
        </div>
        <div className="field">
          <label htmlFor="audit-action">Action contains</label>
          <input
            id="audit-action"
            name="action"
            className="in"
            defaultValue={filters.action}
            placeholder="e.g. read, sign, login"
            data-testid="audit-filter-action"
          />
        </div>
        <div className="field">
          <label htmlFor="audit-module">Module</label>
          <select
            id="audit-module"
            name="module"
            className="in"
            defaultValue={filters.module}
            data-testid="audit-filter-module"
          >
            <option value="">Any</option>
            {MODULES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="audit-from">From</label>
          <input
            id="audit-from"
            type="date"
            name="from"
            className="in"
            defaultValue={filters.from}
            data-testid="audit-filter-from"
          />
        </div>
        <div className="field">
          <label htmlFor="audit-to">To</label>
          <input
            id="audit-to"
            type="date"
            name="to"
            className="in"
            defaultValue={filters.to}
            data-testid="audit-filter-to"
          />
        </div>
        <label className="row" style={{ gap: 8, fontSize: 14, minHeight: 44 }}>
          <input
            type="checkbox"
            name="breakGlass"
            value="1"
            defaultChecked={filters.breakGlass}
            data-testid="audit-filter-breakglass"
          />
          Break-glass only
        </label>
        <div className="row">
          <button className="btn" type="submit" data-testid="audit-filter-button">
            Filter
          </button>
          <a className="btn2" href="/audit" data-testid="audit-filter-clear">
            Clear
          </a>
        </div>
      </form>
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
              <th scope="col">Break-glass</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id.toString()} data-testid="audit-row" data-breakglass={r.breakGlass ? "true" : "false"}>
                <td>{formatDhakaDateTime(r.at)}</td>
                <td data-testid="audit-row-user">{r.user?.name ?? "Unknown"}</td>
                <td>{r.role ?? "—"}</td>
                <td>
                  <code data-testid="audit-row-action">{r.action}</code>
                </td>
                <td data-testid="audit-row-outcome">{r.outcome}</td>
                <td data-testid="audit-row-patient">{r.patientId ? (mrn[r.patientId] ?? r.patientId) : "—"}</td>
                <td>
                  {r.breakGlass ? (
                    <span className="chip chip-warn" data-testid="audit-row-breakglass">
                      Break-glass
                    </span>
                  ) : (
                    ""
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} data-testid="audit-empty">
                  No events match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ justifyContent: "space-between", fontSize: 13, color: "var(--muted)" }}>
        <span data-testid="audit-pagination-summary">
          Page {page} of {pages}
        </span>
        <div className="row">
          {page > 1 && (
            <a
              className="btn2"
              href={`/audit?${qs}${qs ? "&" : ""}page=${page - 1}`}
              data-testid="audit-pagination-prev"
            >
              Previous
            </a>
          )}
          {page < pages && (
            <a
              className="btn2"
              href={`/audit?${qs}${qs ? "&" : ""}page=${page + 1}`}
              data-testid="audit-pagination-next"
            >
              Next
            </a>
          )}
        </div>
      </div>
    </>
  );
}
