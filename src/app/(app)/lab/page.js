import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { patientScopeWhere } from "@/lib/scope";
import { can } from "@/lib/permissions";
import { writeAudit } from "@/lib/audit";
import { formatDhakaDate } from "@/lib/dates";
import PageHeader from "@/components/PageHeader";
import LabResultForm from "@/components/LabResultForm";
import LabResultValue from "@/components/LabResultValue";

export const metadata = { title: "Lab queue · Shastho Clinic (demo)" };

const TABS = {
  queue: { label: "Waiting for results", where: { status: "ORDERED" } },
  review: { label: "Entered, not released", where: { status: "RESULTED", result: { status: "ENTERED" } } },
};

/** F8 lab queue. Field-level scope: only the patient's name and MRN, never notes or diagnosis. */
export default async function LabQueuePage({ searchParams }) {
  const user = await requirePermission("lab_orders", "read");
  const { tab: tabParam } = await searchParams;
  const tab = TABS[tabParam] ? tabParam : "queue";
  const [orders, tests] = await Promise.all([
    prisma.labOrder.findMany({
      where: { ...TABS[tab].where, visit: { patient: patientScopeWhere(user) } },
      orderBy: { orderedAt: "asc" },
      take: 100,
      select: {
        id: true,
        testCode: true,
        testName: true,
        orderedAt: true,
        result: true,
        visit: { select: { patient: { select: { firstName: true, lastName: true, mrn: true } } } },
      },
    }),
    prisma.labTest.findMany(),
  ]);
  const catalogue = Object.fromEntries(tests.map((t) => [t.code, t]));
  await writeAudit({ user, action: "lab_orders.list", module: "lab_orders", detail: { tab, count: orders.length } });
  const canEnter = can(user, "lab_results", "create") || can(user, "lab_results", "edit");
  return (
    <>
      <PageHeader
        title="Lab queue"
        subtitle={`${orders.length} orders · ${TABS[tab].label.toLowerCase()}.`}
        testId="labs-queue-heading"
      />
      <nav className="row" aria-label="Queue">
        {Object.entries(TABS).map(([key, t]) => (
          <a
            key={key}
            href={`/lab?tab=${key}`}
            className={key === tab ? "btn btn-sm" : "btn2 btn-sm"}
            aria-current={key === tab ? "page" : undefined}
            data-testid={`labs-tab-${key}`}
          >
            {t.label}
          </a>
        ))}
      </nav>
      <div className="card" style={{ padding: 0, overflowX: "auto" }}>
        <table className="t" data-testid="labs-queue-table">
          <thead>
            <tr>
              <th scope="col">Patient</th>
              <th scope="col">Test</th>
              <th scope="col">Ordered</th>
              <th scope="col">Result</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => {
              const t = catalogue[o.testCode];
              return (
                <tr key={o.id} data-testid="labs-queue-row" data-order-id={o.id}>
                  <td>
                    <span data-testid="labs-queue-patient-name" style={{ fontWeight: 600 }}>
                      {o.visit.patient.firstName} {o.visit.patient.lastName}
                    </span>
                    <div className="muted" data-testid="labs-queue-patient-mrn">
                      {o.visit.patient.mrn}
                    </div>
                  </td>
                  <td>{o.testName}</td>
                  <td>{formatDhakaDate(o.orderedAt)}</td>
                  <td>
                    {o.result && <LabResultValue result={o.result} />}
                    {canEnter && (
                      <LabResultForm
                        orderId={o.id}
                        defaults={{
                          value: o.result ? String(o.result.value) : "",
                          unit: o.result?.unit ?? t?.unit ?? "",
                          refLow: String(o.result?.refLow ?? t?.refLow ?? ""),
                          refHigh: String(o.result?.refHigh ?? t?.refHigh ?? ""),
                        }}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
            {orders.length === 0 && (
              <tr>
                <td colSpan={4} data-testid="labs-queue-empty">
                  Nothing here right now.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
