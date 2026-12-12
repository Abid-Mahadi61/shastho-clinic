// Permission model shared by the app, the seed script and the test repo.
// Permission names are strings like "patients.read". Deny by default.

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

export const CRUD_ACTIONS = ["read", "create", "edit", "delete"];

// Special actions are stored by these exact names.
export const SPECIAL_PERMISSIONS = [
  "notes.sign",
  "lab_results.release",
  "ai.use",
  "break_glass",
  "audit.read",
  "users.manage",
];

export const ALL_PERMISSIONS = [
  ...MODULES.flatMap((m) => CRUD_ACTIONS.map((a) => `${m}.${a}`)),
  ...SPECIAL_PERMISSIONS,
].filter((p, i, list) => list.indexOf(p) === i);

const KNOWN = new Set(ALL_PERMISSIONS);

/** Turns (module, action) into the stored permission name, or null if it isn't a known one. */
export function permissionName(module, action) {
  if (typeof module !== "string" || module.length === 0 || module.includes(".")) return null;
  const name = action === undefined ? module : `${module}.${action}`;
  return KNOWN.has(name) ? name : null;
}

/**
 * can(user, module, action): the single permission check.
 * - No user, an inactive user, or an unknown module/action: false.
 * - Create, edit and delete imply read.
 * - Special actions: can(u, "notes", "sign"), can(u, "break_glass"), can(u, "users", "manage").
 */
export function can(user, module, action) {
  if (!user || user.isActive === false) return false;
  const name = permissionName(module, action);
  if (!name) return false;
  const granted = toSet(user.permissions);
  if (granted.has(name)) return true;
  if (action === "read") {
    return ["create", "edit", "delete"].some((a) => granted.has(`${module}.${a}`));
  }
  return false;
}

/** Adds the implied read for every create/edit/delete, drops unknown names, sorts. */
export function normalizePermissions(list) {
  const out = new Set();
  for (const name of list ?? []) {
    if (!KNOWN.has(name)) continue;
    out.add(name);
    const [module, action] = name.split(".");
    if (["create", "edit", "delete"].includes(action) && MODULES.includes(module)) {
      out.add(`${module}.read`);
    }
  }
  return [...out].sort();
}

function toSet(permissions) {
  if (permissions instanceof Set) return permissions;
  return new Set(permissions ?? []);
}
