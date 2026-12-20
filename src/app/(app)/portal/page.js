import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { auditReads } from "@/lib/audit";
import { formatDhakaDate, formatDhakaDateTime } from "@/lib/dates";
import { patientMayChange } from "@/lib/appointments";
import { PATIENT_CANCEL_HOURS } from "@/lib/config";
import PageHeader from "@/components/PageHeader";
import Notice from "@/components/Notice";
import StatusChip from "@/components/StatusChip";
import CancelForm from "@/components/CancelForm";
import LabResultValue from "@/components/LabResultValue";
import PatientForm from "@/components/PatientForm";
import AiExplainButton from "@/components/AiExplainButton";

export const metadata = { title: "My portal · Shastho Clinic (demo)" };

/** F9: a Patient login sees only its own record, always filtered by its own patient id. */
export default async function PortalPage({ searchParams }) {
  const user = await requireUser();
  if (user.scope !== "OWN" || !user.patientId) redirect("/dashboard");
  const pid = user.patientId;
  const { booked } = await searchParams;
  const now = new Date();
  const show = {
    appointments: can(user, "appointments", "read"),
    prescriptions: can(user, "prescriptions", "read"),
    labResults: can(user, "lab_results", "read"),
    vitals: can(user, "vitals", "read"),
  };
  const [patient, upcoming, past, prescriptions, results, vitals] = await Promise.all([
    prisma.patient.findUnique({ where: { id: pid } }),
    show.appointments
      ? prisma.visit.findMany({
          where: { patientId: pid, startsAt: { gte: now }, status: { in: ["BOOKED", "CHECKED_IN"] } },
          orderBy: { startsAt: "asc" },
          include: { doctor: { select: { name: true } } },
        })
      : [],
    show.appointments
      ? prisma.visit.findMany({
          where: {
            patientId: pid,
            OR: [
              { startsAt: { lt: now } },
              { status: { in: ["COMPLETED", "CANCELLED", "NO_SHOW", "IN_CONSULTATION"] } },
            ],
          },
          orderBy: { startsAt: "desc" },
          take: 10,
          include: { doctor: { select: { name: true } } },
        })
      : [],
    show.prescriptions
      ? prisma.prescription.findMany({
          where: { patientId: pid, status: "ACTIVE" },
          include: { drug: true },
          orderBy: { createdAt: "desc" },
        })
      : [],
    // Patients see only released results.
    show.labResults
      ? prisma.labResult.findMany({
          where: { status: "RELEASED", labOrder: { visit: { patientId: pid } } },
          orderBy: { releasedAt: "desc" },
          include: { labOrder: true },
        })
      : [],
    show.vitals
      ? prisma.vitals.findFirst({ where: { visit: { patientId: pid } }, orderBy: { recordedAt: "desc" } })
      : null,
  ]);
  await auditReads(
    user,
    [
      "patients",
      show.appointments && "appointments",
      show.prescriptions && "prescriptions",
      show.labResults && "lab_results",
      show.vitals && "vitals",
    ].filter(Boolean),
    { patientId: pid, detail: { view: "portal" } },
  );

  return (
    <>
      <PageHeader
        title={`Hello, ${patient.firstName}`}
        subtitle={<span data-testid="portal-mrn">Your record: {patient.mrn}</span>}
        testId="portal-heading"
      >
        {can(user, "appointments", "create") && (
          <Link className="btn" href="/portal/book" data-testid="portal-book-button">
            Book a visit
          </Link>
        )}
      </PageHeader>
      {booked && (
        <Notice tone="ok" testId="portal-booked-message">
          Your visit is booked.
        </Notice>
      )}
      {show.appointments && (
        <section className="card stack" data-testid="portal-upcoming">
          <span className="lbl">Upcoming visits</span>
          {upcoming.length === 0 && <p className="muted">No upcoming visits.</p>}
          {upcoming.map((v) => (
            <div
              key={v.id}
              className="stack"
              style={{ borderBottom: "1px solid var(--line-2)", paddingBottom: 10 }}
              data-testid="portal-upcoming-item"
            >
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span>
                  <strong>{formatDhakaDateTime(v.startsAt)}</strong> with {v.doctor.name} · {v.reason}
                </span>
                <StatusChip status={v.status} />
              </div>
              {v.status === "BOOKED" &&
                can(user, "appointments", "delete") &&
                (patientMayChange(v.startsAt, now) ? (
                  <CancelForm visitId={v.id} testPrefix="portal" />
                ) : (
                  <span className="muted" data-testid="portal-cancel-too-late">
                    This visit is less than {PATIENT_CANCEL_HOURS} hours away, so it can&apos;t be cancelled online.
                    Please call the clinic.
                  </span>
                ))}
            </div>
          ))}
        </section>
      )}
      {show.prescriptions && (
        <section className="card stack" data-testid="portal-prescriptions">
          <span className="lbl">Active prescriptions</span>
          {prescriptions.length === 0 && <p className="muted">No active prescriptions.</p>}
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {prescriptions.map((rx) => (
              <li key={rx.id} data-testid="portal-prescription-item">
                {rx.drug.name} {rx.drug.strength}: {rx.dose}, {rx.frequency.toLowerCase()}. {rx.instructions}
              </li>
            ))}
          </ul>
        </section>
      )}
      {show.labResults && (
        <section className="card stack" data-testid="portal-lab-results">
          <span className="lbl">Lab results</span>
          <p className="muted" style={{ margin: 0 }}>
            Results appear here after your doctor has reviewed them. Talk to your doctor about what they mean.
          </p>
          {results.length === 0 && <p className="muted">No released results yet.</p>}
          {results.map((r) => (
            <div key={r.id} className="stack" style={{ gap: 6 }} data-testid="portal-lab-result-item">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span>
                  {r.labOrder.testName} · {formatDhakaDate(r.releasedAt)}
                </span>
                <LabResultValue result={r} testPrefix="portal" />
              </div>
              {can(user, "ai", "use") && <AiExplainButton resultId={r.id} />}
            </div>
          ))}
        </section>
      )}
      {show.vitals && vitals && (
        <section className="card stack" data-testid="portal-vitals">
          <span className="lbl">Latest vitals · {formatDhakaDate(vitals.recordedAt)}</span>
          <span>
            Blood pressure {vitals.systolic}/{vitals.diastolic} mmHg · Heart rate {vitals.heartRate} bpm · Weight{" "}
            {String(vitals.weightKg)} kg
          </span>
        </section>
      )}
      {show.appointments && past.length > 0 && (
        <section className="card stack" data-testid="portal-past">
          <span className="lbl">Past visits</span>
          {past.map((v) => (
            <div key={v.id} className="row" style={{ justifyContent: "space-between" }} data-testid="portal-past-item">
              <span>
                {formatDhakaDateTime(v.startsAt)} with {v.doctor.name} · {v.reason}
              </span>
              <StatusChip status={v.status} />
            </div>
          ))}
        </section>
      )}
      {can(user, "patients", "edit") && (
        <section className="card stack" data-testid="portal-contact">
          <span className="lbl">Your contact details</span>
          <PatientForm mode="edit" contactOnly initial={patient} />
        </section>
      )}
    </>
  );
}
