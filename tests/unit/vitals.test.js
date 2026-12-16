import { describe, expect, it } from "vitest";
import { calcBmi, checkVitals, vitalsEditable } from "@/lib/vitals";

const normal = {
  systolic: 120,
  diastolic: 80,
  heartRate: 72,
  temperatureC: 36.8,
  spo2: 98,
  weightKg: 60,
  heightCm: 165,
};

describe("F5 vitals", () => {
  it("accepts normal values with no flags and calculates BMI", () => {
    const r = checkVitals(normal);
    expect(r.errors).toEqual({});
    expect(r.abnormal).toEqual([]);
    expect(r.values.bmi).toBe(22);
  });

  it("rejects physically impossible values", () => {
    const r = checkVitals({ ...normal, heartRate: 400, temperatureC: 50, spo2: 101 });
    expect(Object.keys(r.errors).sort()).toEqual(["heartRate", "spo2", "temperatureC"]);
  });

  it("rejects diastolic at or above systolic, blanks and non-numbers", () => {
    expect(checkVitals({ ...normal, diastolic: 120 }).errors.diastolic).toMatch(/lower than systolic/);
    expect(checkVitals({ ...normal, weightKg: "" }).errors.weightKg).toBeDefined();
    expect(checkVitals({ ...normal, spo2: "abc" }).errors.spo2).toBeDefined();
    expect(checkVitals({ ...normal, heartRate: 72.5 }).errors.heartRate).toMatch(/whole number/);
  });

  it("saves but flags values outside the normal range", () => {
    const r = checkVitals({ ...normal, systolic: 160, spo2: 91, weightKg: 95 });
    expect(r.errors).toEqual({});
    expect(r.abnormal).toEqual(["systolic", "spo2", "bmi"]);
  });

  it("only allows recording while the patient is in clinic", () => {
    expect(vitalsEditable("CHECKED_IN")).toBe(true);
    expect(vitalsEditable("IN_CONSULTATION")).toBe(true);
    expect(vitalsEditable("COMPLETED")).toBe(false);
    expect(vitalsEditable("BOOKED")).toBe(false);
  });

  it("rounds BMI to one decimal", () => {
    expect(calcBmi(70, 175)).toBe(22.9);
  });
});
