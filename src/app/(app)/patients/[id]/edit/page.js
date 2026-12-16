import { notFound, redirect } from "next/navigation";
import { requirePatientAccess, requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { writeAudit } from "@/lib/audit";
import { dhakaDateString } from "@/lib/appointments";
import PageHeader from "@/components/PageHeader";
import PatientForm from "@/components/PatientForm";

export const metadata = { title: "Edit patient · Shastho Clinic (demo)" };

export default async function EditPatientPage({ params }) {
  const user = await requirePermission("patients", "edit");
  if (user.scope === "OWN") redirect("/portal");
  const { id } = await params;
  const access = await requirePatientAccess(user, id, "patients");
  const [patient, departments] = await Promise.all([
    prisma.patient.findUnique({ where: { id } }),
    prisma.department.findMany({ orderBy: { name: "asc" } }),
  ]);
  if (!patient) notFound();
  await writeAudit({ user, action: "patients.read", module: "patients", patientId: id, breakGlass: access.breakGlass });
  return (
    <>
      <PageHeader
        title={`Edit ${patient.firstName} ${patient.lastName}`}
        subtitle={patient.mrn}
        testId="patients-edit-heading"
      />
      <section className="card">
        <PatientForm
          mode="edit"
          departments={departments}
          today={dhakaDateString()}
          initial={{ ...patient, dateOfBirth: patient.dateOfBirth.toISOString().slice(0, 10) }}
        />
      </section>
    </>
  );
}
