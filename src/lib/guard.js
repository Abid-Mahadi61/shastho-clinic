import "server-only";
import { forbidden, redirect } from "next/navigation";
import { can, permissionName } from "./permissions.js";
import { getCurrentUser } from "./session.js";
import { writeAudit } from "./audit.js";
import { patientAccess } from "./access.js";
import { fail } from "./result.js";

/** For pages: the signed-in user, or a redirect to the login page (or the forced password change). */
export async function requireUser({ allowPasswordChange = false } = {}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !allowPasswordChange) redirect("/change-password");
  return user;
}

async function deny(user, module, needed, extra = {}) {
  await writeAudit({ user, action: "access.denied", module, outcome: "denied", detail: { needed }, ...extra });
}

/**
 * For pages: the signed-in user if can(user, module, action), otherwise the shared
 * Access denied page with HTTP 403. The denied attempt is audited.
 */
export async function requirePermission(module, action) {
  const user = await requireUser();
  if (!can(user, module, action)) {
    await deny(user, module, permissionName(module, action) ?? `${module}.${action}`);
    forbidden();
  }
  return user;
}

/** For pages: row-level scope on one patient (the IDOR check). 403 when out of scope. */
export async function requirePatientAccess(user, patientId, module) {
  const access = await patientAccess(user, patientId);
  if (!access) {
    await deny(user, module, "scope", { patientId });
    forbidden();
  }
  return access;
}

/**
 * For server actions: { user } when signed in and allowed, otherwise { denied } holding the
 * standard error result. Hidden buttons are never the only protection.
 */
export async function guardAction(module, action) {
  const user = await getCurrentUser();
  if (!user) return { denied: fail("UNAUTHENTICATED", "Your session has ended. Sign in again.") };
  if (user.mustChangePassword) return { denied: fail("PASSWORD_CHANGE", "Change your password first.") };
  if (module && !can(user, module, action)) {
    await deny(user, module, permissionName(module, action) ?? `${module}.${action}`);
    return { denied: fail("FORBIDDEN", "You don't have permission to do that.") };
  }
  return { user };
}

/** For server actions: row-level scope on one patient. */
export async function guardPatient(user, patientId, module) {
  const access = await patientAccess(user, patientId);
  if (!access) {
    await deny(user, module, "scope", { patientId: typeof patientId === "string" ? patientId : null });
    return { denied: fail("FORBIDDEN", "You don't have access to this patient.") };
  }
  return { access };
}
