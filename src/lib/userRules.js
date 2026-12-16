// F2 guard rules for saving a user, pure so they can be unit tested.
// Returns null when the change is allowed, or { code, message, field }.

// A Patient login may only hold these: its own record and nothing administrative.
export const PATIENT_ALLOWED = new Set([
  "patients.read",
  "patients.edit",
  "appointments.read",
  "appointments.create",
  "appointments.delete",
  "vitals.read",
  "prescriptions.read",
  "lab_results.read",
  "ai.use",
]);

export function checkUserChange({ actor, before, after, activeAdminIds }) {
  const isSelf = before && actor.id === before.id;
  if (isSelf && before.permissions.includes("users.manage") && !after.permissions.includes("users.manage")) {
    return {
      code: "GUARD_SELF_MANAGE",
      message: "You can't remove your own Manage users permission.",
      field: "permissions",
    };
  }
  if (isSelf && after.isActive === false) {
    return { code: "GUARD_SELF_DEACTIVATE", message: "You can't deactivate your own account.", field: "isActive" };
  }
  const remainingAdmins = new Set(activeAdminIds);
  if (before) remainingAdmins.delete(before.id);
  if (after.isActive !== false && after.permissions.includes("users.manage")) remainingAdmins.add(before?.id ?? "new");
  if (remainingAdmins.size === 0) {
    return {
      code: "GUARD_LAST_ADMIN",
      message: "At least one active admin with Manage users must remain.",
      field: "permissions",
    };
  }
  const isPatientLogin = after.template === "patient" || after.scope === "OWN" || Boolean(after.patientId);
  if (isPatientLogin) {
    if (after.scope !== "OWN") {
      return {
        code: "GUARD_PATIENT_SCOPE",
        message: "A Patient login is always limited to its own record.",
        field: "scope",
      };
    }
    if (!after.patientId) {
      return {
        code: "GUARD_PATIENT_LINK",
        message: "Link the Patient login to a patient record.",
        field: "patientMrn",
      };
    }
    const extra = after.permissions.filter((p) => !PATIENT_ALLOWED.has(p));
    if (extra.length > 0) {
      return {
        code: "GUARD_PATIENT_PERMISSIONS",
        message: `A Patient login can't have: ${extra.join(", ")}.`,
        field: "permissions",
      };
    }
  }
  return null;
}
