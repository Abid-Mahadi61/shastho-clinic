import "server-only";
import { prisma } from "./db.js";
import { templateLabel } from "./templates.js";

// The only way the app touches audit_events. It exposes no update or delete on purpose
// (AGENTS.md rule 4), and a database trigger rejects UPDATE and DELETE as a second line.
export async function writeAudit({
  user,
  action,
  module,
  patientId,
  visitId,
  outcome = "allowed",
  detail,
  breakGlass = false,
}) {
  await prisma.auditEvent.create({
    data: {
      userId: user?.id ?? null,
      role: user ? templateLabel(user.template) : null,
      action,
      module,
      patientId: patientId ?? null,
      visitId: visitId ?? null,
      breakGlass,
      outcome,
      detail: detail ?? undefined,
    },
  });
}

/** One audit row per clinical module shown on a page, so filters by module stay exact. */
export async function auditReads(user, modules, { patientId, visitId, breakGlass = false, detail } = {}) {
  for (const mod of modules) {
    await writeAudit({ user, action: `${mod}.read`, module: mod, patientId, visitId, breakGlass, detail });
  }
}
