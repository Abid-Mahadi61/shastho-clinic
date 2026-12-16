import { describe, expect, it } from "vitest";
import { checkUserChange } from "@/lib/userRules";

const admin = {
  id: "a1",
  permissions: ["users.manage", "users.read"],
  isActive: true,
  template: "admin",
  scope: "ALL",
};

describe("F2 guard rules", () => {
  it("stops an admin removing their own Manage users", () => {
    const r = checkUserChange({
      actor: admin,
      before: admin,
      after: { ...admin, permissions: ["users.read"] },
      activeAdminIds: ["a1", "a2"],
    });
    expect(r.code).toBe("GUARD_SELF_MANAGE");
  });

  it("stops an admin deactivating themselves", () => {
    const r = checkUserChange({
      actor: admin,
      before: admin,
      after: { ...admin, isActive: false },
      activeAdminIds: ["a1", "a2"],
    });
    expect(r.code).toBe("GUARD_SELF_DEACTIVATE");
  });

  it("keeps at least one active admin", () => {
    const other = { ...admin, id: "a2" };
    const r = checkUserChange({
      actor: admin,
      before: other,
      after: { ...other, isActive: false },
      activeAdminIds: ["a2"],
    });
    expect(r.code).toBe("GUARD_LAST_ADMIN");
    const ok = checkUserChange({
      actor: admin,
      before: other,
      after: { ...other, isActive: false },
      activeAdminIds: ["a1", "a2"],
    });
    expect(ok).toBeNull();
  });

  it("limits a Patient login to its own record", () => {
    const base = { template: "patient", scope: "OWN", patientId: "p1", isActive: true, permissions: ["patients.read"] };
    expect(checkUserChange({ actor: admin, before: null, after: base, activeAdminIds: ["a1"] })).toBeNull();
    expect(
      checkUserChange({ actor: admin, before: null, after: { ...base, scope: "ALL" }, activeAdminIds: ["a1"] }).code,
    ).toBe("GUARD_PATIENT_SCOPE");
    expect(
      checkUserChange({ actor: admin, before: null, after: { ...base, patientId: null }, activeAdminIds: ["a1"] }).code,
    ).toBe("GUARD_PATIENT_LINK");
    expect(
      checkUserChange({
        actor: admin,
        before: null,
        after: { ...base, permissions: ["notes.read"] },
        activeAdminIds: ["a1"],
      }).code,
    ).toBe("GUARD_PATIENT_PERMISSIONS");
  });
});
