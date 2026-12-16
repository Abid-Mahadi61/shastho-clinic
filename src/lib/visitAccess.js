import "server-only";
import { prisma } from "./db.js";
import { guardPatient } from "./guard.js";
import { fail } from "./result.js";

/** For server actions on a visit: the visit plus row-level access to its patient. */
export async function guardVisit(user, visitId, module) {
  const visit = await prisma.visit.findUnique({ where: { id: String(visitId ?? "") } });
  if (!visit) return { denied: fail("NOT_FOUND", "That visit doesn't exist.") };
  const scope = await guardPatient(user, visit.patientId, module);
  if (scope.denied) return scope;
  return { visit, access: scope.access };
}
