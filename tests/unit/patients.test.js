import { describe, expect, it } from "vitest";
import { nextMrn, normalizePhone, patientSchema } from "@/lib/patients";
import { patientSearchWhere } from "@/lib/patientSearch";

const valid = {
  firstName: "Rina",
  lastName: "Das",
  dateOfBirth: "1990-01-31",
  sex: "FEMALE",
  phone: "01712345678",
  address: "House 1, Road 2, Mirpur, Dhaka",
  emergencyContactName: "Joy Das",
  emergencyContactPhone: "+8801812-345678",
  departmentId: "dep_med",
};
const today = new Date("2026-12-16T00:00:00Z");

describe("F3 patient registry validation", () => {
  it("accepts a valid patient and normalises phones", () => {
    const r = patientSchema(today).safeParse(valid);
    expect(r.success).toBe(true);
    expect(r.data.phone).toBe("01712-345678");
    expect(r.data.emergencyContactPhone).toBe("01812-345678");
  });

  it("rejects a future date of birth and a bad phone", () => {
    const r = patientSchema(today).safeParse({ ...valid, dateOfBirth: "2027-01-01", phone: "12345" });
    expect(r.success).toBe(false);
    const paths = r.error.issues.map((i) => i.path[0]);
    expect(paths).toContain("dateOfBirth");
    expect(paths).toContain("phone");
  });

  it("requires every field", () => {
    const r = patientSchema(today).safeParse({});
    expect(r.success).toBe(false);
    expect(new Set(r.error.issues.map((i) => i.path[0])).size).toBe(9);
  });

  it("generates the next MRN", () => {
    expect(nextMrn("SC-000200")).toBe("SC-000201");
    expect(nextMrn(null)).toBe("SC-000001");
  });

  it("formats phone numbers", () => {
    expect(normalizePhone("017 1234 5678")).toBe("01712-345678");
    expect(normalizePhone("02123456")).toBeNull();
  });

  it("searches name words, MRN and phone", () => {
    expect(patientSearchWhere("")).toEqual({});
    const w = patientSearchWhere("01712345678");
    expect(JSON.stringify(w)).toContain("01712-345678");
    expect(JSON.stringify(patientSearchWhere("sc-000001"))).toContain("SC-000001");
  });
});
