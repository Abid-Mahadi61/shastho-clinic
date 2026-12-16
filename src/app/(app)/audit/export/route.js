import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { writeAudit } from "@/lib/audit";
import { auditFilters } from "@/lib/auditQuery";
import { toCsv } from "@/lib/csv";

const MAX_ROWS = 50_000;

/** F10 CSV export of the filtered audit log. Same permission as the viewer, and audited itself. */
export async function GET(request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in first.", { status: 401 });
  if (user.mustChangePassword || !can(user, "audit", "read")) {
    if (user)
      await writeAudit({
        user,
        action: "access.denied",
        module: "audit",
        outcome: "denied",
        detail: { needed: "audit.read", export: true },
      });
    return new Response("Access denied.", { status: 403 });
  }
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const { filters, where } = await auditFilters(sp);
  const rows = await prisma.auditEvent.findMany({
    where,
    orderBy: { id: "asc" },
    take: MAX_ROWS,
    include: { user: { select: { name: true, email: true } } },
  });
  await writeAudit({ user, action: "audit.export", module: "audit", detail: { filters, rows: rows.length } });
  const csv = toCsv(
    [
      "id",
      "time_utc",
      "user_id",
      "user_name",
      "user_email",
      "role",
      "action",
      "module",
      "patient_id",
      "visit_id",
      "break_glass",
      "outcome",
      "detail",
    ],
    rows.map((r) => [
      r.id.toString(),
      r.at.toISOString(),
      r.userId,
      r.user?.name,
      r.user?.email,
      r.role,
      r.action,
      r.module,
      r.patientId,
      r.visitId,
      r.breakGlass ? "true" : "false",
      r.outcome,
      r.detail ? JSON.stringify(r.detail) : "",
    ]),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="shastho-audit-${stamp}.csv"`,
      "cache-control": "no-store",
    },
  });
}
