import { redirect } from "next/navigation";
import { requirePatientAccess, requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { patientScopeWhere } from "@/lib/scope";
import { patientSearchWhere } from "@/lib/patientSearch";
import PageHeader from "@/components/PageHeader";
import BookingPicker from "@/components/BookingPicker";

export const metadata = { title: "Book appointment · Shastho Clinic (demo)" };

export default async function NewAppointmentPage({ searchParams }) {
  const user = await requirePermission("appointments", "create");
  if (user.scope === "OWN") redirect("/portal/book");
  const sp = await searchParams;
  const patientId = typeof sp.patientId === "string" ? sp.patientId : "";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";

  if (!patientId) {
    const matches = q
      ? await prisma.patient.findMany({
          where: { AND: [patientScopeWhere(user), { isActive: true }, patientSearchWhere(q)] },
          orderBy: { mrn: "asc" },
          take: 20,
          select: { id: true, mrn: true, firstName: true, lastName: true, phone: true },
        })
      : [];
    return (
      <>
        <PageHeader title="Book appointment" subtitle="First find the patient." testId="booking-heading" />
        <form className="card row" style={{ alignItems: "flex-end", gap: 12 }} role="search">
          <div className="field" style={{ flex: "1 1 280px" }}>
            <label htmlFor="booking-q">Name, MRN or phone</label>
            <input id="booking-q" name="q" className="in" defaultValue={q} data-testid="booking-patient-search-input" />
          </div>
          {sp.date && <input type="hidden" name="date" value={String(sp.date)} />}
          <button className="btn2" type="submit" data-testid="booking-patient-search-button">
            Find patient
          </button>
        </form>
        {q && (
          <ul className="card" style={{ margin: 0, listStyle: "none" }} data-testid="booking-patient-results">
            {matches.map((p) => (
              <li key={p.id} style={{ padding: "6px 0" }}>
                <a
                  href={`/appointments/new?patientId=${p.id}${sp.date ? `&date=${sp.date}` : ""}`}
                  data-testid="booking-patient-result"
                >
                  {p.firstName} {p.lastName} · {p.mrn} · {p.phone}
                </a>
              </li>
            ))}
            {matches.length === 0 && <li>No patients match.</li>}
          </ul>
        )}
      </>
    );
  }

  await requirePatientAccess(user, patientId, "appointments");
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { firstName: true, lastName: true, mrn: true },
  });
  return (
    <>
      <PageHeader
        title="Book appointment"
        subtitle={
          <span data-testid="booking-patient">
            For {patient.firstName} {patient.lastName} ({patient.mrn}). Slots are 15 minutes, 09:00 to 17:00 Dhaka time.
          </span>
        }
        testId="booking-heading"
      />
      <section className="card">
        <BookingPicker
          action="/appointments/new"
          patientId={patientId}
          hidden={{ patientId }}
          doctorId={sp.doctorId}
          date={sp.date}
        />
      </section>
    </>
  );
}
