import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { patientScopeWhere } from "@/lib/scope";
import { writeAudit } from "@/lib/audit";
import { formatDateOfBirth } from "@/lib/dates";

export const metadata = { title: "Patients · Shastho Clinic (demo)" };

const PAGE_SIZE = 20;

export default async function PatientsPage({ searchParams }) {
  const user = await requirePermission("patients", "read");
  // Patient logins have no list; they go to their own portal (F9).
  if (user.scope === "OWN") redirect("/dashboard");

  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam, 10) || 1);
  const where = { ...patientScopeWhere(user), isActive: true };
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
  await writeAudit({ user, action: "patients.list", module: "patients", detail: { page, count: patients.length } });

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 style={{ fontSize: 26 }}>Patients</h1>
        <p data-testid="patients-scope-summary" style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>
          {total} patients in your scope. Search, registration and patient pages arrive with the patient registry.
        </p>
      </div>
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
                    <span data-testid="patients-row-name" style={{ fontWeight: 600 }}>
                      {p.firstName} {p.lastName}
                    </span>
                    <span data-testid="patients-row-mrn" style={{ fontSize: 12, color: "var(--muted)" }}>
                      {p.mrn}
                    </span>
                  </div>
                </td>
                <td>{formatDateOfBirth(p.dateOfBirth)}</td>
                <td>{p.phone}</td>
                <td>{p.department.name}</td>
              </tr>
            ))}
            {patients.length === 0 && (
              <tr>
                <td colSpan={4} data-testid="patients-empty">
                  No patients in your scope.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          fontSize: 13,
          color: "var(--muted)",
        }}
      >
        <span data-testid="patients-pagination-summary">
          Showing {from}–{to} of {total} · page {page} of {pages}
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          {page > 1 && (
            <a className="btn2" href={`/patients?page=${page - 1}`} data-testid="patients-pagination-prev">
              Previous
            </a>
          )}
          {page < pages && (
            <a className="btn2" href={`/patients?page=${page + 1}`} data-testid="patients-pagination-next">
              Next
            </a>
          )}
        </div>
      </div>
    </>
  );
}
