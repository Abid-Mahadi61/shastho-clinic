import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, CRUD_ACTIONS, MODULES, can, normalizePermissions, permissionName } from "@/lib/permissions";
import { TEMPLATES, templatePermissions } from "@/lib/templates";

const userWith = (permissions, extra = {}) => ({
  id: "u1",
  isActive: true,
  permissions: new Set(permissions),
  ...extra,
});

describe("can(): deny by default", () => {
  it("denies when there is no user", () => {
    expect(can(null, "patients", "read")).toBe(false);
    expect(can(undefined, "patients", "read")).toBe(false);
  });

  it("denies an inactive user even with the permission", () => {
    expect(can(userWith(["patients.read"], { isActive: false }), "patients", "read")).toBe(false);
  });

  it("denies a user with no permissions for every module and action", () => {
    const user = userWith([]);
    for (const mod of MODULES) for (const action of CRUD_ACTIONS) expect(can(user, mod, action)).toBe(false);
  });

  it("denies unknown modules and actions, even for a user with everything", () => {
    const user = userWith(ALL_PERMISSIONS);
    expect(can(user, "billing", "read")).toBe(false);
    expect(can(user, "patients", "export")).toBe(false);
    expect(can(user, "", "read")).toBe(false);
    expect(can(user, undefined, undefined)).toBe(false);
    expect(can(user, "patients.read")).toBe(false);
  });
});

describe("can(): CRUD actions", () => {
  for (const mod of MODULES) {
    for (const action of CRUD_ACTIONS) {
      it(`${mod}.${action} granted only by its own tick (plus implied read)`, () => {
        expect(can(userWith([`${mod}.${action}`]), mod, action)).toBe(true);
        const others = CRUD_ACTIONS.filter((a) => a !== action && a !== "read");
        for (const other of others) {
          expect(can(userWith([`${mod}.${other}`]), mod, action)).toBe(action === "read");
        }
      });
    }
  }

  it("create, edit and delete each imply read", () => {
    for (const action of ["create", "edit", "delete"]) {
      expect(can(userWith([`notes.${action}`]), "notes", "read")).toBe(true);
    }
  });

  it("read does not imply create, edit or delete", () => {
    const user = userWith(["notes.read"]);
    expect(can(user, "notes", "create")).toBe(false);
    expect(can(user, "notes", "edit")).toBe(false);
    expect(can(user, "notes", "delete")).toBe(false);
  });

  it("a permission on one module never grants another", () => {
    const user = userWith(["lab_results.read"]);
    expect(can(user, "notes", "read")).toBe(false);
    expect(can(user, "lab_orders", "read")).toBe(false);
  });
});

describe("can(): special actions", () => {
  const cases = [
    ["notes", "sign", "notes.sign"],
    ["lab_results", "release", "lab_results.release"],
    ["ai", "use", "ai.use"],
    ["break_glass", undefined, "break_glass"],
    ["audit", "read", "audit.read"],
    ["users", "manage", "users.manage"],
  ];
  for (const [mod, action, name] of cases) {
    it(`${name} needs its own tick`, () => {
      expect(can(userWith([name]), mod, action)).toBe(true);
      expect(can(userWith([]), mod, action)).toBe(false);
    });
  }

  it("editing notes does not allow signing them", () => {
    expect(can(userWith(["notes.create", "notes.edit"]), "notes", "sign")).toBe(false);
  });

  it("reading lab results does not allow releasing them", () => {
    expect(can(userWith(["lab_results.read", "lab_results.edit"]), "lab_results", "release")).toBe(false);
  });

  it("accepts a plain array of permissions as well as a Set", () => {
    expect(can({ isActive: true, permissions: ["ai.use"] }, "ai", "use")).toBe(true);
  });
});

describe("permissionName() and normalizePermissions()", () => {
  it("maps known names and rejects unknown ones", () => {
    expect(permissionName("patients", "read")).toBe("patients.read");
    expect(permissionName("break_glass")).toBe("break_glass");
    expect(permissionName("patients", "fly")).toBeNull();
  });

  it("adds implied reads and drops unknown names", () => {
    expect(normalizePermissions(["vitals.edit", "made.up", "ai.use"])).toEqual([
      "ai.use",
      "vitals.edit",
      "vitals.read",
    ]);
  });
});

describe("templates", () => {
  it("only contain known permission names", () => {
    for (const key of Object.keys(TEMPLATES)) {
      for (const p of templatePermissions(key)) expect(ALL_PERMISSIONS).toContain(p);
    }
  });

  it("keep separation of duties", () => {
    const admin = userWith(templatePermissions("admin"));
    for (const m of ["notes", "vitals", "prescriptions", "lab_results"]) expect(can(admin, m, "read")).toBe(false);
    const reception = userWith(templatePermissions("receptionist"));
    for (const m of ["notes", "vitals", "prescriptions", "lab_orders", "lab_results"]) {
      expect(can(reception, m, "read")).toBe(false);
    }
    const nurse = userWith(templatePermissions("nurse"));
    expect(can(nurse, "notes", "create")).toBe(false);
    expect(can(nurse, "prescriptions", "create")).toBe(false);
    expect(can(nurse, "lab_results", "release")).toBe(false);
    const lab = userWith(templatePermissions("labtech"));
    expect(can(lab, "notes", "read")).toBe(false);
    expect(can(lab, "lab_results", "release")).toBe(false);
    expect(can(userWith(templatePermissions("blank")), "patients", "read")).toBe(false);
  });
});
