import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePatientAccess, requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { auditReads } from "@/lib/audit";
import { formatDateOfBirth, formatDhakaDate, formatDhakaDateTime } from "@/lib/dates";
import PageHeader from "@/components/PageHeader";
import Notice from "@/components/Notice";
import StatusChip from "@/components/StatusChip";
import AllergyList from "@/components/AllergyList";
import LabResultValue from "@/components/LabResultValue";
import BreakGlassPageBanner from "@/components/BreakGlassPageBanner";

export const metadata = { title: "Patient · Shastho Clinic (demo)" };

const SEX = { FEMALE: "Female", MALE: "Male", OTHER: "Other" };

export default async function PatientPage({ params, searchParams }) {
  const user = await requirePermission("patients", "read");
  if (user.scope === "OWN") redirect("/portal");
  const { id } = await params;
  const { registered } = await searchParams;
  const access = await requirePatientAccess(user, id, "patients");
  const patient = await prisma.patient.findUnique({ where: { id }, include: { department: true } });
  if (!patient) notFound();

  const show = {
    allergies: can(user, "notes", "read") || can(user, "prescriptions", "read") || can(user, "vitals", "read"),
    appointments: can(user, "appointments", "read"),
    prescriptions: can(user, "prescriptions", "read"),
    labResults: can(user, "lab_results", "read"),
  };
  const [allergies, visits, prescriptions, results] = await Promise.all([
    show.allergies ? prisma.allergy.findMany({ where: { patientId: id } }) : [],
    show.appointments
      ? prisma.visit.findMany({
          where: { patientId: id },
          orderBy: { startsAt: "desc" },
          take: 30,
          include: { doctor: { select: { name: true } } },
        })
      : [],
    show.prescriptions
      ? prisma.prescription.findMany({
          where: { patientId: id },
          orderBy: { createdAt: "desc" },
          take: 20,
          include: { drug: true },
        })
      : [],
    show.labResults
      ? prisma.labResult.findMany({
          where: { labOrder: { visit: { patientId: id } } },
          orderBy: { enteredAt: "desc" },
          take: 20,
          include: { labOrder: true },
        })
      : [],
  ]);
  await auditReads(
    user,
    [
      "patients",
      show.appointments && "appointments",
      show.prescriptions && "prescriptions",
      show.labResults && "lab_results",
    ].filter(Boolean),
    { patientId: id, breakGlass: access.breakGlass },
  );

  return (
    <>
      <PageHeader
        title={`${patient.firstName} ${patient.lastName}`}
        subtitle={
          <span>
            <span data-testid="patient-mrn">{patient.mrn}</span> · {patient.department.name}
          </span>
        }
        testId="patient-heading"
      >
        {can(user, "patients", "edit") && (
          <Link className="btn2" href={`/patients/${id}/edit`} data-testid="patient-edit-button">
            Edit details
          </Link>
        )}
        {can(user, "appointments", "create") && (
          <Link className="btn" href={`/appointments/new?patientId=${id}`} data-testid="patient-book-button">
            Book appointment
          </Link>
        )}
      </PageHeader>
      {access.breakGlass && <BreakGlassPageBanner expiresAt={access.expiresAt} />}
      {registered && (
        <Notice tone="ok" testId="patient-registered-message">
          Patient registered with MRN {patient.mrn}.
        </Notice>
      )}
      <section className="card grid-form" data-testid="patient-demographics">
        <div>
          <span className="lbl">Date of birth</span>
          <div data-testid="patient-dob">{formatDateOfBirth(patient.dateOfBirth)}</div>
        </div>
        <div>
          <span className="lbl">Sex</span>
          <div>{SEX[patient.sex]}</div>
        </div>
        <div>
          <span className="lbl">Phone</span>
          <div data-testid="patient-phone">{patient.phone}</div>
        </div>
        <div>
          <span className="lbl">Address</span>
          <div>{patient.address}</div>
        </div>
        <div>
          <span className="lbl">Emergency contact</span>
          <div>
            {patient.emergencyContactName} · {patient.emergencyContactPhone}
          </div>
        </div>
      </section>
      {show.allergies && (
        <section className="card stack" data-testid="patient-allergies">
          <span className="lbl">Allergies</span>
          <AllergyList allergies={allergies} />
        </section>
      )}
      {show.appointments && (
        <section className="card stack" data-testid="patient-visits">
          <span className="lbl">Appointments</span>
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Doctor</th>
                  <th scope="col">Reason</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {visits.map((v) => (
                  <tr key={v.id} data-testid="patient-visit-row">
                    <td>
                      <Link href={`/visits/${v.id}`} data-testid="patient-visit-link">
                        {formatDhakaDateTime(v.startsAt)}
                      </Link>
                    </td>
                    <td>{v.doctor.name}</td>
                    <td>{v.reason}</td>
                    <td>
                      <StatusChip status={v.status} />
                    </td>
                  </tr>
                ))}
                {visits.length === 0 && (
                  <tr>
                    <td colSpan={4}>No appointments yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {show.prescriptions && (
        <section className="card stack" data-testid="patient-prescriptions">
          <span className="lbl">Prescriptions</span>
          {prescriptions.length === 0 && <p className="muted">No prescriptions.</p>}
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {prescriptions.map((rx) => (
              <li key={rx.id} data-testid="patient-prescription-item">
                {rx.drug.name} {rx.drug.strength} · {rx.dose}, {rx.frequency.toLowerCase()} for {rx.durationDays} days ·{" "}
                <span className="muted">
                  {rx.status.toLowerCase()} · {formatDhakaDate(rx.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {show.labResults && (
        <section className="card stack" data-testid="patient-lab-results">
          <span className="lbl">Lab results</span>
          {results.length === 0 && <p className="muted">No lab results.</p>}
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {results.map((r) => (
              <li
                key={r.id}
                data-testid="patient-lab-result-item"
                className="row"
                style={{ gap: 8, display: "list-item" }}
              >
                {r.labOrder.testName}: <LabResultValue result={r} />{" "}
                <span className="muted">{r.status === "RELEASED" ? "released" : "awaiting release"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
