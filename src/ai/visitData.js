// Reads one visit's clinical data as plain facts. Takes the Prisma client as an argument, so
// the app (src/ai/tools.js) and the seed check script (scripts/ai-seed-check.mjs) share it.
import { labFacts, notesFacts, prescriptionFacts, vitalsFacts } from "./facts.js";

export async function loadVisitData(db, module, visitId) {
  switch (module) {
    case "vitals":
      return vitalsFacts(await db.vitals.findUnique({ where: { visitId } }));
    case "notes":
      return {
        visit_reason: (await db.visit.findUnique({ where: { id: visitId }, select: { reason: true } }))?.reason ?? null,
        rows: notesFacts(
          await db.clinicalNote.findMany({
            where: { visitId },
            orderBy: { createdAt: "asc" },
            include: { addenda: { orderBy: { createdAt: "asc" } } },
          }),
        ),
      };
    case "prescriptions":
      return {
        rows: prescriptionFacts(
          await db.prescription.findMany({
            where: { visitId },
            orderBy: { createdAt: "asc" },
            include: { drug: true },
          }),
        ),
      };
    case "lab_results":
      return {
        rows: labFacts(
          await db.labOrder.findMany({ where: { visitId }, orderBy: { orderedAt: "asc" }, include: { result: true } }),
        ),
      };
    default:
      return null;
  }
}

/** The tool results in the shape the sensors check against. null = the caller can't read it. */
export function toFacts({ vitals, notes, prescriptions, labResults }) {
  return {
    vitals: vitals ?? null,
    visitReason: notes?.visit_reason ?? null,
    notes: notes?.rows ?? null,
    prescriptions: prescriptions?.rows ?? null,
    labResults: labResults?.rows ?? null,
  };
}
