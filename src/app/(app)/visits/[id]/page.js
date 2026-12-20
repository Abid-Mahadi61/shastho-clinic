import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requirePatientAccess, requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { auditReads } from "@/lib/audit";
import { formatDhakaDate, formatDhakaDateTime } from "@/lib/dates";
import { dhakaDateString, TRANSITIONS } from "@/lib/appointments";
import { vitalsEditable } from "@/lib/vitals";
import { stopPrescription, completePrescription } from "@/app/actions/prescriptions";
import { cancelLabOrder, releaseLabResult } from "@/app/actions/labs";
import PageHeader from "@/components/PageHeader";
import Notice from "@/components/Notice";
import StatusChip from "@/components/StatusChip";
import StatusButtons from "@/components/StatusButtons";
import CancelForm from "@/components/CancelForm";
import RescheduleForm from "@/components/RescheduleForm";
import VitalsForm from "@/components/VitalsForm";
import VitalsSummary from "@/components/VitalsSummary";
import NoteEditor from "@/components/NoteEditor";
import SignedNote from "@/components/SignedNote";
import AddendumForm from "@/components/AddendumForm";
import PrescriptionForm from "@/components/PrescriptionForm";
import ReasonActionForm from "@/components/ReasonActionForm";
import ActionButton from "@/components/ActionButton";
import LabOrderForm from "@/components/LabOrderForm";
import LabResultValue from "@/components/LabResultValue";
import AllergyList from "@/components/AllergyList";
import BreakGlassPageBanner from "@/components/BreakGlassPageBanner";
import AiSummaryPanel from "@/components/AiSummaryPanel";
import { AiDraftProvider } from "@/components/AiDraftContext";

export const metadata = { title: "Visit · Shastho Clinic (demo)" };

const IN_CLINIC = ["CHECKED_IN", "IN_CONSULTATION", "COMPLETED"];

export default async function VisitPage({ params, searchParams }) {
  const user = await requirePermission("appointments", "read");
  if (user.scope === "OWN") redirect("/portal");
  const { id } = await params;
  const { booked } = await searchParams;
  const visit = await prisma.visit.findUnique({
    where: { id },
    include: {
      patient: { select: { id: true, firstName: true, lastName: true, mrn: true } },
      doctor: { select: { name: true } },
      department: { select: { name: true } },
    },
  });
  if (!visit) notFound();
  const access = await requirePatientAccess(user, visit.patientId, "appointments");

  // Each section exists in the page only with its permission (a receptionist gets the appointment alone).
  const show = {
    vitals: can(user, "vitals", "read"),
    notes: can(user, "notes", "read"),
    prescriptions: can(user, "prescriptions", "read"),
    labOrders: can(user, "lab_orders", "read"),
    labResults: can(user, "lab_results", "read"),
  };
  const clinical = show.notes || show.prescriptions || show.vitals;
  const [vitals, notes, prescriptions, labOrders, allergies, drugs, tests] = await Promise.all([
    show.vitals ? prisma.vitals.findUnique({ where: { visitId: id } }) : null,
    show.notes
      ? prisma.clinicalNote.findMany({
          where: { visitId: id },
          orderBy: { createdAt: "asc" },
          include: {
            author: { select: { id: true, name: true } },
            addenda: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } },
          },
        })
      : [],
    show.prescriptions
      ? prisma.prescription.findMany({
          where: { visitId: id },
          orderBy: { createdAt: "asc" },
          include: { drug: true, prescribedBy: { select: { name: true } } },
        })
      : [],
    show.labOrders
      ? prisma.labOrder.findMany({ where: { visitId: id }, orderBy: { orderedAt: "asc" }, include: { result: true } })
      : [],
    clinical ? prisma.allergy.findMany({ where: { patientId: visit.patientId } }) : [],
    can(user, "prescriptions", "create") ? prisma.drug.findMany({ orderBy: { name: "asc" } }) : [],
    can(user, "lab_orders", "create") ? prisma.labTest.findMany({ orderBy: { name: "asc" } }) : [],
  ]);
  await auditReads(
    user,
    [
      "appointments",
      ...Object.entries({
        vitals: show.vitals,
        notes: show.notes,
        prescriptions: show.prescriptions,
        lab_orders: show.labOrders,
        lab_results: show.labResults,
      })
        .filter(([, v]) => v)
        .map(([k]) => k),
    ],
    { patientId: visit.patientId, visitId: id, breakGlass: access.breakGlass },
  );

  const myNote = notes.find((n) => n.authorId === user.id);
  const canWriteNote = IN_CLINIC.includes(visit.status) && can(user, "notes", "create") && !myNote;
  const canClinicalOrder = IN_CLINIC.includes(visit.status);
  const canEditAppt = can(user, "appointments", "edit");
  // AI-1: drafting a summary is part of writing a note, so it needs both ticks.
  const showAi =
    show.notes && IN_CLINIC.includes(visit.status) && can(user, "ai", "use") && can(user, "notes", "create");
  const hasEditor = canWriteNote || (myNote?.status === "DRAFT" && can(user, "notes", "edit"));

  return (
    <>
      <PageHeader
        title={
          <span>
            Visit · {visit.patient.firstName} {visit.patient.lastName}
          </span>
        }
        subtitle={
          <span>
            <span data-testid="visit-patient-mrn">{visit.patient.mrn}</span> · {visit.department.name} ·{" "}
            {visit.doctor.name}
          </span>
        }
        testId="visit-heading"
      >
        {can(user, "patients", "read") && (
          <Link className="btn2" href={`/patients/${visit.patientId}`} data-testid="visit-patient-link">
            Patient record
          </Link>
        )}
      </PageHeader>
      {access.breakGlass && <BreakGlassPageBanner expiresAt={access.expiresAt} />}
      {booked && (
        <Notice tone="ok" testId="visit-booked-message">
          Appointment booked.
        </Notice>
      )}

      <section className="card stack" data-testid="visit-appointment">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="lbl">Appointment</span>
          <StatusChip status={visit.status} testId="visit-status" />
        </div>
        <div className="grid-form">
          <div>
            <span className="lbl">When</span>
            <div data-testid="visit-when">{formatDhakaDateTime(visit.startsAt)}</div>
          </div>
          <div>
            <span className="lbl">Reason</span>
            <div>{visit.reason}</div>
          </div>
          {visit.cancelReason && (
            <div>
              <span className="lbl">Cancelled because</span>
              <div data-testid="visit-cancel-reason">{visit.cancelReason}</div>
            </div>
          )}
        </div>
        {canEditAppt && <StatusButtons visitId={visit.id} next={TRANSITIONS[visit.status]} />}
        {canEditAppt && visit.status === "BOOKED" && can(user, "appointments", "create") && (
          <RescheduleForm visitId={visit.id} date={dhakaDateString(visit.startsAt)} minDate={dhakaDateString()} />
        )}
        {can(user, "appointments", "delete") && TRANSITIONS[visit.status].includes("CANCELLED") && (
          <CancelForm visitId={visit.id} />
        )}
      </section>

      {clinical && (
        <section className="card stack" data-testid="visit-allergies">
          <span className="lbl">Allergies</span>
          <AllergyList allergies={allergies} />
        </section>
      )}

      {show.vitals && (
        <section className="card stack" data-testid="vitals-section">
          <span className="lbl">Vitals</span>
          {vitals && <VitalsSummary vitals={vitals} />}
          {!vitals && (
            <p className="muted" data-testid="vitals-none">
              No vitals recorded for this visit.
            </p>
          )}
          {vitalsEditable(visit.status) && can(user, "vitals", vitals ? "edit" : "create") && (
            <VitalsForm
              visitId={visit.id}
              initial={
                vitals &&
                Object.fromEntries(
                  ["systolic", "diastolic", "heartRate", "temperatureC", "spo2", "weightKg", "heightCm"].map((k) => [
                    k,
                    String(vitals[k]),
                  ]),
                )
              }
            />
          )}
          {visit.status === "COMPLETED" && vitals && (
            <span className="muted" data-testid="vitals-locked">
              Locked: the visit is completed.
            </span>
          )}
        </section>
      )}

      <AiDraftProvider>
        {showAi && <AiSummaryPanel visitId={visit.id} canInsert={hasEditor} />}
        {show.notes && (
          <section className="card stack" data-testid="notes-section">
            <span className="lbl">Clinical notes (SOAP)</span>
            {notes.length === 0 && !canWriteNote && (
              <p className="muted" data-testid="notes-none">
                No notes for this visit.
              </p>
            )}
            {notes.map((n) =>
              n.status === "SIGNED" ? (
                <div key={n.id} className="stack">
                  <SignedNote note={n} />
                  {can(user, "notes", "edit") && <AddendumForm noteId={n.id} />}
                </div>
              ) : n.authorId === user.id && can(user, "notes", "edit") ? (
                <NoteEditor key={n.id} visitId={visit.id} note={n} canSign={can(user, "notes", "sign")} />
              ) : (
                <div key={n.id} className="notice notice-info" data-testid="notes-other-draft">
                  Draft by {n.author.name}, not signed yet.
                </div>
              ),
            )}
            {canWriteNote && <NoteEditor visitId={visit.id} note={null} canSign={can(user, "notes", "sign")} />}
          </section>
        )}
      </AiDraftProvider>

      {show.prescriptions && (
        <section className="card stack" data-testid="rx-section">
          <span className="lbl">Prescriptions</span>
          {prescriptions.length === 0 && (
            <p className="muted" data-testid="rx-none">
              No prescriptions for this visit.
            </p>
          )}
          {prescriptions.map((rx) => (
            <div
              key={rx.id}
              className="row"
              style={{ justifyContent: "space-between", borderBottom: "1px solid var(--line-2)", paddingBottom: 8 }}
              data-testid="rx-item"
            >
              <div className="stack" style={{ gap: 2 }}>
                <strong>
                  {rx.drug.name} {rx.drug.strength}
                </strong>
                <span className="muted">
                  {rx.dose}, {rx.frequency.toLowerCase()} for {rx.durationDays} days. {rx.instructions}
                </span>
                {rx.overrideReason && (
                  <span className="field-error" data-testid="rx-override-note">
                    Allergy override: {rx.overrideReason}
                  </span>
                )}
                {rx.stopReason && (
                  <span className="muted" data-testid="rx-stop-reason">
                    Stopped: {rx.stopReason}
                  </span>
                )}
              </div>
              <div className="row">
                <span className={`chip ${rx.status === "ACTIVE" ? "chip-ok" : "chip-muted"}`} data-testid="rx-status">
                  {rx.status.charAt(0) + rx.status.slice(1).toLowerCase()}
                </span>
                {rx.status === "ACTIVE" && can(user, "prescriptions", "edit") && (
                  <ActionButton
                    action={completePrescription}
                    fields={{ prescriptionId: rx.id }}
                    label="Mark completed"
                    className="btn2 btn-sm"
                    testId="rx-complete-button"
                  />
                )}
                {rx.status === "ACTIVE" && can(user, "prescriptions", "delete") && (
                  <ReasonActionForm
                    action={stopPrescription}
                    fields={{ prescriptionId: rx.id }}
                    label="Stop"
                    reasonLabel="Reason for stopping"
                    testId="rx-stop"
                  />
                )}
              </div>
            </div>
          ))}
          {canClinicalOrder && can(user, "prescriptions", "create") && (
            <PrescriptionForm visitId={visit.id} drugs={drugs} />
          )}
        </section>
      )}

      {show.labOrders && (
        <section className="card stack" data-testid="labs-section">
          <span className="lbl">Lab orders and results</span>
          {labOrders.length === 0 && (
            <p className="muted" data-testid="labs-none">
              No lab orders for this visit.
            </p>
          )}
          {labOrders.map((o) => (
            <div
              key={o.id}
              className="row"
              style={{ justifyContent: "space-between", borderBottom: "1px solid var(--line-2)", paddingBottom: 8 }}
              data-testid="labs-order-item"
            >
              <div className="stack" style={{ gap: 2 }}>
                <strong>{o.testName}</strong>
                <span className="muted">Ordered {formatDhakaDate(o.orderedAt)}</span>
              </div>
              <div className="row">
                {show.labResults && o.result && <LabResultValue result={o.result} />}
                <span className="chip chip-muted" data-testid="labs-order-status">
                  {o.status === "CANCELLED"
                    ? "Cancelled"
                    : !o.result
                      ? "Waiting for lab"
                      : o.result.status === "RELEASED"
                        ? "Released"
                        : "Ready for review"}
                </span>
                {o.result?.status === "ENTERED" && can(user, "lab_results", "release") && (
                  <ActionButton
                    action={releaseLabResult}
                    fields={{ orderId: o.id }}
                    label="Release to patient"
                    testId="labs-release-button"
                  />
                )}
                {o.status === "ORDERED" && can(user, "lab_orders", "delete") && (
                  <ReasonActionForm
                    action={cancelLabOrder}
                    fields={{ orderId: o.id }}
                    label="Cancel"
                    reasonLabel="Reason for cancelling"
                    testId="labs-cancel"
                  />
                )}
              </div>
            </div>
          ))}
          {canClinicalOrder && can(user, "lab_orders", "create") && <LabOrderForm visitId={visit.id} tests={tests} />}
        </section>
      )}
    </>
  );
}
