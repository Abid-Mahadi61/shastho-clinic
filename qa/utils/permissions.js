// A copy of the app's permission rules, kept small on purpose: the tests decide what
// they expect from these, so they must not import the app's own code.
export const MODULES = [
  "users",
  "patients",
  "appointments",
  "vitals",
  "notes",
  "prescriptions",
  "lab_orders",
  "lab_results",
  "audit",
];
export const CRUD = ["read", "create", "edit", "delete"];
export const SPECIAL = ["notes.sign", "lab_results.release", "ai.use", "break_glass", "audit.read", "users.manage"];

/** Create, edit and delete imply read; anything else must be granted by name. */
export function grants(permissions, needed) {
  const set = new Set(permissions);
  if (set.has(needed)) return true;
  const [module, action] = needed.split(".");
  if (action === "read") return ["create", "edit", "delete"].some((a) => set.has(`${module}.${a}`));
  return false;
}

export function grantsAll(permissions, needed) {
  return needed.every((p) => grants(permissions, p));
}

/** Adds implied reads and sorts, the way the app stores a user's ticks. */
export function normalize(permissions) {
  const out = new Set(permissions);
  for (const p of permissions) {
    const [module, action] = p.split(".");
    if (MODULES.includes(module) && ["create", "edit", "delete"].includes(action)) out.add(`${module}.read`);
  }
  return [...out].sort();
}
