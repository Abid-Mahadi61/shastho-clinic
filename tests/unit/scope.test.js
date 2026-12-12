import { describe, expect, it } from "vitest";
import { patientScopeWhere } from "@/lib/scope";

const NOTHING = { id: { in: [] } };

describe("patientScopeWhere()", () => {
  it("ALL has no filter", () => {
    expect(patientScopeWhere({ id: "u", isActive: true, scope: "ALL" })).toEqual({});
  });
  it("DEPARTMENT filters by the user's department", () => {
    expect(patientScopeWhere({ id: "u", isActive: true, scope: "DEPARTMENT", departmentId: "dep_med" })).toEqual({
      departmentId: "dep_med",
    });
  });
  it("DEPARTMENT without a department matches nothing", () => {
    expect(patientScopeWhere({ id: "u", isActive: true, scope: "DEPARTMENT", departmentId: null })).toEqual(NOTHING);
  });
  it("ASSIGNED filters by care team", () => {
    expect(patientScopeWhere({ id: "u9", isActive: true, scope: "ASSIGNED" })).toEqual({
      careTeam: { some: { userId: "u9" } },
    });
  });
  it("OWN is the linked patient only, and nothing without a link", () => {
    expect(patientScopeWhere({ id: "u", isActive: true, scope: "OWN", patientId: "pat_1" })).toEqual({ id: "pat_1" });
    expect(patientScopeWhere({ id: "u", isActive: true, scope: "OWN", patientId: null })).toEqual(NOTHING);
  });
  it("no user, inactive user or unknown scope matches nothing", () => {
    expect(patientScopeWhere(null)).toEqual(NOTHING);
    expect(patientScopeWhere({ id: "u", isActive: false, scope: "ALL" })).toEqual(NOTHING);
    expect(patientScopeWhere({ id: "u", isActive: true, scope: "WHATEVER" })).toEqual(NOTHING);
  });
});
