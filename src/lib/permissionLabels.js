// Display labels for the permission grid. The stored names stay the plain strings.
export const MODULE_LABELS = {
  users: "Users",
  patients: "Patients",
  appointments: "Appointments",
  vitals: "Vitals",
  notes: "Clinical notes",
  prescriptions: "Prescriptions",
  lab_orders: "Lab orders",
  lab_results: "Lab results",
  audit: "Audit log",
};

// What "Delete" means per module: the safe version of removal (health records are never deleted).
export const DELETE_LABELS = {
  users: "Deactivate",
  appointments: "Cancel",
  prescriptions: "Stop",
  lab_orders: "Cancel",
};

export const SPECIAL_LABELS = {
  "notes.sign": "Sign notes",
  "lab_results.release": "Release lab results",
  "ai.use": "Use AI assistant",
  break_glass: "Break-glass access",
  "audit.read": "View audit log",
  "users.manage": "Manage users",
};

export const SCOPE_LABELS = {
  ALL: "All patients",
  DEPARTMENT: "Own department",
  ASSIGNED: "Assigned patients only",
  OWN: "Own record only (Patient login)",
};
