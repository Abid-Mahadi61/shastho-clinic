import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { dhakaDateString } from "@/lib/appointments";
import PageHeader from "@/components/PageHeader";
import PatientForm from "@/components/PatientForm";

export const metadata = { title: "Register patient · Shastho Clinic (demo)" };

export default async function NewPatientPage() {
  await requirePermission("patients", "create");
  const departments = await prisma.department.findMany({ orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader
        title="Register patient"
        subtitle="A medical record number (MRN) is generated when you save."
        testId="patients-new-heading"
      />
      <section className="card">
        <PatientForm mode="new" departments={departments} today={dhakaDateString()} />
      </section>
    </>
  );
}
