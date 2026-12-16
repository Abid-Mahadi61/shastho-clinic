import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { patientScopeWhere } from "@/lib/scope";
import { patientSearchWhere } from "@/lib/patientSearch";
import { writeAudit } from "@/lib/audit";
import { formatDateOfBirth } from "@/lib/dates";
import { can } from "@/lib/permissions";
import PageHeader from "@/components/PageHeader";

export const metadata = { title: "Patients · Shastho Clinic (demo)" };

const PAGE_SIZE = 20;

export default async function PatientsPage({ searchParams }) {
  const user = await requirePermission("patients", "read");
  // Patient logins have no list; they go to their own portal (F9).
  if (user.scope === "OWN") redirect("/portal");

  const { page: pageParam, q: qParam } = await searchParams;
  const q = typeof qParam === "string" ? qParam.trim().slice(0, 80) : "";
  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const where = { AND: [patientScopeWhere(user), { isActive: true }, patientSearchWhere(q)] };
  const [total, patients] = await Promise.all([
    prisma.patient.count({ where }),
    prisma.patient.findMany({
      where,
      orderBy: { mrn: "asc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        mrn: true,
        firstName: true,
        lastName: true,
        dateOfBirth: true,
        phone: true,
        department: { select: { name: true } },
      },
    }),
  ]);
  await writeAudit({
    user,
    action: q ? "patients.search" : "patients.list",
    module: "patients",
    detail: { page, count: patients.length, ...(q ? { q } : {}) },
  });

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const qs = (p) => `/patients?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Patients"
        subtitle={
          <span data-testid="patients-scope-summary">
            {total} patients {q ? "match your search" : "in your scope"}.
          </span>
        }
        testId="patients-heading"
      >
        {can(user, "patients", "create") && (
          <Link className="btn" href="/patients/new" data-testid="patients-register-button">
            Register patient
          </Link>
        )}
      </PageHeader>
      <form
        className="card row"
        style={{ alignItems: "flex-end", gap: 12 }}
        role="search"
        data-testid="patients-search-form"
      >
        <div className="field" style={{ flex: "1 1 280px" }}>
          <label htmlFor="patients-q">Search by name, MRN or phone</label>
          <input
            id="patients-q"
            name="q"
            className="in"
            defaultValue={q}
            placeholder="e.g. Nusrat, SC-000001 or 01712"
            data-testid="patients-search-input"
          />
        </div>
        <button className="btn2" type="submit" data-testid="patients-search-button">
          Search
        </button>
        {q && (
          <Link className="btn2" href="/patients" data-testid="patients-search-clear">
            Clear
          </Link>
        )}
      </form>
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="t" data-testid="patients-table">
          <thead>
            <tr>
              <th scope="col">Patient</th>
              <th scope="col">Date of birth</th>
              <th scope="col">Phone</th>
              <th scope="col">Department</th>
            </tr>
          </thead>
          <tbody>
            {patients.map((p) => (
              <tr key={p.id} data-testid="patients-row">
                <td>
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <Link href={`/patients/${p.id}`} data-testid="patients-row-name" style={{ fontWeight: 600 }}>
                      {p.firstName} {p.lastName}
                    </Link>
                    <span data-testid="patients-row-mrn" style={{ fontSize: 12, color: "var(--muted)" }}>
                      {p.mrn}
                    </span>
                  </div>
                </td>
                <td>{formatDateOfBirth(p.dateOfBirth)}</td>
                <td data-testid="patients-row-phone">{p.phone}</td>
                <td>{p.department.name}</td>
              </tr>
            ))}
            {patients.length === 0 && (
              <tr>
                <td colSpan={4} data-testid="patients-empty">
                  {q ? "No patients match that search." : "No patients in your scope."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ justifyContent: "space-between", fontSize: 13, color: "var(--muted)" }}>
        <span data-testid="patients-pagination-summary">
          Showing {from}–{to} of {total} · page {page} of {pages}
        </span>
        <div className="row">
          {page > 1 && (
            <a className="btn2" href={qs(page - 1)} data-testid="patients-pagination-prev">
              Previous
            </a>
          )}
          {page < pages && (
            <a className="btn2" href={qs(page + 1)} data-testid="patients-pagination-next">
              Next
            </a>
          )}
        </div>
      </div>
    </>
  );
}
