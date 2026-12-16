import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { patientScopeWhere } from "@/lib/scope";
import { can } from "@/lib/permissions";
import { writeAudit } from "@/lib/audit";
import { addDays, dhakaDateString, dhakaDayRange, dhakaTimeString, TRANSITIONS } from "@/lib/appointments";
import { bookableDoctors } from "@/lib/booking";
import PageHeader from "@/components/PageHeader";
import StatusChip from "@/components/StatusChip";
import StatusButtons from "@/components/StatusButtons";

export const metadata = { title: "Appointments · Shastho Clinic (demo)" };

export default async function AppointmentsPage({ searchParams }) {
  const user = await requirePermission("appointments", "read");
  if (user.scope === "OWN") redirect("/portal");
  const sp = await searchParams;
  const date = typeof sp.date === "string" && dhakaDayRange(sp.date) ? sp.date : dhakaDateString();
  const isDoctor = user.template === "doctor";
  // Each role gets its own view: a doctor's day list defaults to their own visits.
  const doctorFilter = typeof sp.doctor === "string" ? sp.doctor : isDoctor ? user.id : "";
  const range = dhakaDayRange(date);
  const [visits, doctors] = await Promise.all([
    prisma.visit.findMany({
      where: {
        startsAt: { gte: range.start, lt: range.end },
        patient: patientScopeWhere(user),
        ...(doctorFilter ? { doctorId: doctorFilter } : {}),
      },
      orderBy: [{ startsAt: "asc" }, { doctor: { name: "asc" } }],
      include: {
        patient: { select: { id: true, firstName: true, lastName: true, mrn: true } },
        doctor: { select: { id: true, name: true } },
      },
    }),
    bookableDoctors(),
  ]);
  await writeAudit({
    user,
    action: "appointments.list",
    module: "appointments",
    detail: { date, doctor: doctorFilter || null, count: visits.length },
  });
  const canEdit = can(user, "appointments", "edit");
  const title = isDoctor && doctorFilter === user.id ? "My day" : "Clinic calendar";

  return (
    <>
      <PageHeader
        title={title}
        subtitle={`${visits.length} appointments on ${date} (Dhaka time).`}
        testId="appointments-heading"
      >
        {can(user, "appointments", "create") && (
          <Link className="btn" href={`/appointments/new?date=${date}`} data-testid="appointments-book-button">
            Book appointment
          </Link>
        )}
      </PageHeader>
      <form className="card row" style={{ alignItems: "flex-end", gap: 12 }} data-testid="appointments-filter-form">
        <div className="field">
          <label htmlFor="appt-date">Date</label>
          <input
            id="appt-date"
            type="date"
            name="date"
            className="in"
            defaultValue={date}
            data-testid="appointments-date-input"
          />
        </div>
        <div className="field" style={{ flex: "1 1 220px" }}>
          <label htmlFor="appt-doctor">Doctor</label>
          <select
            id="appt-doctor"
            name="doctor"
            className="in"
            defaultValue={doctorFilter}
            data-testid="appointments-doctor-select"
          >
            <option value="">All doctors</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
        <button className="btn2" type="submit" data-testid="appointments-filter-button">
          Show
        </button>
        <a
          className="btn2"
          href={`/appointments?date=${addDays(date, -1)}${doctorFilter ? `&doctor=${doctorFilter}` : ""}`}
          data-testid="appointments-prev-day"
        >
          Previous day
        </a>
        <a
          className="btn2"
          href={`/appointments?date=${addDays(date, 1)}${doctorFilter ? `&doctor=${doctorFilter}` : ""}`}
          data-testid="appointments-next-day"
        >
          Next day
        </a>
      </form>
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="t" data-testid="appointments-table">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Patient</th>
              <th scope="col">Doctor</th>
              <th scope="col">Reason</th>
              <th scope="col">Status</th>
              {canEdit && <th scope="col">Next step</th>}
            </tr>
          </thead>
          <tbody>
            {visits.map((v) => (
              <tr key={v.id} data-testid="appointments-row" data-visit-id={v.id}>
                <td>
                  <Link href={`/visits/${v.id}`} data-testid="appointments-row-link">
                    {dhakaTimeString(v.startsAt)}
                  </Link>
                </td>
                <td>
                  {v.patient.firstName} {v.patient.lastName} <span className="muted">{v.patient.mrn}</span>
                </td>
                <td>{v.doctor.name}</td>
                <td>{v.reason}</td>
                <td>
                  <StatusChip status={v.status} testId="appointments-row-status" />
                </td>
                {canEdit && (
                  <td>
                    <StatusButtons visitId={v.id} next={TRANSITIONS[v.status]} />
                  </td>
                )}
              </tr>
            ))}
            {visits.length === 0 && (
              <tr>
                <td colSpan={canEdit ? 6 : 5} data-testid="appointments-empty">
                  No appointments on this day.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
