// Role templates only pre-fill ticks; the stored truth is each user's own permission rows.
import { normalizePermissions } from "./permissions.js";

export const TEMPLATES = {
  admin: {
    label: "Clinic Admin",
    scope: "ALL",
    permissions: [
      "users.read",
      "users.create",
      "users.edit",
      "users.delete",
      "users.manage",
      "patients.read",
      "appointments.read",
      "audit.read",
    ],
  },
  doctor: {
    label: "Doctor",
    scope: "ASSIGNED",
    permissions: [
      "patients.read",
      "appointments.read",
      "appointments.edit",
      "vitals.read",
      "notes.read",
      "notes.create",
      "notes.edit",
      "notes.sign",
      "prescriptions.read",
      "prescriptions.create",
      "prescriptions.edit",
      "prescriptions.delete",
      "lab_orders.read",
      "lab_orders.create",
      "lab_results.read",
      "lab_results.release",
      "ai.use",
      "break_glass",
    ],
  },
  nurse: {
    label: "Nurse",
    scope: "DEPARTMENT",
    permissions: [
      "patients.read",
      "appointments.read",
      "appointments.edit",
      "vitals.read",
      "vitals.create",
      "vitals.edit",
      "notes.read",
      "prescriptions.read",
      "lab_orders.read",
      "lab_results.read",
    ],
  },
  receptionist: {
    label: "Receptionist",
    scope: "ALL",
    permissions: [
      "patients.read",
      "patients.create",
      "patients.edit",
      "appointments.read",
      "appointments.create",
      "appointments.edit",
      "appointments.delete",
    ],
  },
  labtech: {
    label: "Lab Technician",
    scope: "ALL",
    // No patients.read: the lab queue shows only name and MRN (field-level scope).
    permissions: ["lab_orders.read", "lab_orders.edit", "lab_results.read", "lab_results.create", "lab_results.edit"],
  },
  patient: {
    label: "Patient",
    scope: "OWN",
    permissions: [
      "patients.read",
      "patients.edit",
      "appointments.read",
      "appointments.create",
      "appointments.delete",
      "vitals.read",
      "prescriptions.read",
      "lab_results.read",
      // AI-2: "Explain this" on their own released results.
      "ai.use",
    ],
  },
  blank: { label: "Blank", scope: "ASSIGNED", permissions: [] },
};

export function templatePermissions(key) {
  const t = TEMPLATES[key];
  return t ? normalizePermissions(t.permissions) : [];
}

export function templateLabel(key) {
  return TEMPLATES[key]?.label ?? "Custom";
}
