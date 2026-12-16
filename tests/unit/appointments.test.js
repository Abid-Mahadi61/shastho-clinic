import { describe, expect, it } from "vitest";
import {
  canTransition,
  dhakaDateString,
  dhakaTimeString,
  fromDhaka,
  isSlotTime,
  patientMayChange,
  slotTimes,
  TRANSITIONS,
} from "@/lib/appointments";

describe("F4 slots and Dhaka time", () => {
  it("has 32 fifteen-minute slots from 09:00 to 16:45", () => {
    const s = slotTimes();
    expect(s).toHaveLength(32);
    expect(s[0]).toBe("09:00");
    expect(s.at(-1)).toBe("16:45");
    expect(isSlotTime("09:10")).toBe(false);
    expect(isSlotTime("17:00")).toBe(false);
  });

  it("converts Dhaka wall time to UTC and back", () => {
    const d = fromDhaka("2026-12-20", "09:00");
    expect(d.toISOString()).toBe("2026-12-20T03:00:00.000Z");
    expect(dhakaTimeString(d)).toBe("09:00");
    expect(dhakaDateString(new Date("2026-12-20T19:00:00Z"))).toBe("2026-12-21");
  });

  it("rejects impossible dates", () => {
    expect(fromDhaka("2026-02-30", "09:00")).toBeNull();
    expect(fromDhaka("not-a-date", "09:00")).toBeNull();
  });
});

describe("F4 status transitions", () => {
  it("follows Booked → Checked in → In consultation → Completed", () => {
    expect(canTransition("BOOKED", "CHECKED_IN")).toBe(true);
    expect(canTransition("CHECKED_IN", "IN_CONSULTATION")).toBe(true);
    expect(canTransition("IN_CONSULTATION", "COMPLETED")).toBe(true);
  });

  it("rejects skips, reversals and changes to finished visits", () => {
    expect(canTransition("BOOKED", "COMPLETED")).toBe(false);
    expect(canTransition("COMPLETED", "BOOKED")).toBe(false);
    expect(canTransition("CANCELLED", "BOOKED")).toBe(false);
    expect(canTransition("IN_CONSULTATION", "CANCELLED")).toBe(false);
    for (const end of ["COMPLETED", "CANCELLED", "NO_SHOW"]) expect(TRANSITIONS[end]).toEqual([]);
  });
});

describe("F4 24-hour rule", () => {
  const now = new Date("2026-12-16T10:00:00Z");
  it("lets a patient change a visit 24 hours or more ahead", () => {
    expect(patientMayChange(new Date("2026-12-17T10:00:00Z"), now)).toBe(true);
  });
  it("blocks a patient within 24 hours", () => {
    expect(patientMayChange(new Date("2026-12-17T09:59:00Z"), now)).toBe(false);
  });
});
