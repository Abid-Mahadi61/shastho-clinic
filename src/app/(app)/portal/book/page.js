import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import PageHeader from "@/components/PageHeader";
import BookingPicker from "@/components/BookingPicker";

export const metadata = { title: "Book a visit · Shastho Clinic (demo)" };

export default async function PortalBookPage({ searchParams }) {
  const user = await requirePermission("appointments", "create");
  if (user.scope !== "OWN" || !user.patientId) redirect("/appointments/new");
  const sp = await searchParams;
  return (
    <>
      <PageHeader
        title="Book a visit"
        subtitle="Pick a doctor and a day to see free 15-minute slots (Dhaka time)."
        testId="portal-book-heading"
      />
      <section className="card">
        <BookingPicker
          action="/portal/book"
          patientId={user.patientId}
          doctorId={sp.doctorId}
          date={sp.date}
          afterBook="portal"
        />
      </section>
    </>
  );
}
