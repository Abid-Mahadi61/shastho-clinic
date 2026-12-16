import "server-only";
import { prisma } from "./db.js";
import { patientScopeWhere } from "./scope.js";

/**
 * Row-level access to one patient: in scope, or through an active break-glass grant.
 * Returns { breakGlass, expiresAt } or null when the user may not open this patient.
 */
export async function patientAccess(user, patientId) {
  if (!user || typeof patientId !== "string" || patientId.length === 0) return null;
  const inScope = await prisma.patient.count({ where: { AND: [{ id: patientId }, patientScopeWhere(user)] } });
  if (inScope === 1) return { breakGlass: false, expiresAt: null };
  // Break-glass never widens a Patient login, and needs the tick at the time of use.
  if (user.scope === "OWN" || !user.permissions.has("break_glass")) return null;
  const expiresAt = user.breakGlass?.get(patientId);
  return expiresAt ? { breakGlass: true, expiresAt } : null;
}
