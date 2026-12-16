// F4 rules, pure so they can be unit tested. Dhaka is UTC+6 all year (no daylight saving).
import { CLINIC_CLOSE_HOUR, CLINIC_OPEN_HOUR, PATIENT_CANCEL_HOURS, SLOT_MINUTES } from "./config.js";

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "YYYY-MM-DD" of a moment, in Dhaka time. */
export function dhakaDateString(value = new Date()) {
  return new Date(new Date(value).getTime() + DHAKA_OFFSET_MS).toISOString().slice(0, 10);
}

/** "HH:MM" of a moment, in Dhaka time. */
export function dhakaTimeString(value) {
  return new Date(new Date(value).getTime() + DHAKA_OFFSET_MS).toISOString().slice(11, 16);
}

/** The UTC moment of a Dhaka date and time, or null when either is malformed. */
export function fromDhaka(date, time = "00:00") {
  if (!DATE_RE.test(date ?? "") || !TIME_RE.test(time ?? "")) return null;
  const d = new Date(`${date}T${time}:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) return null;
  return new Date(d.getTime() - DHAKA_OFFSET_MS);
}

/** [start, end) of a Dhaka calendar day, in UTC. */
export function dhakaDayRange(date) {
  const start = fromDhaka(date);
  if (!start) return null;
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Every slot start time ("HH:MM") in a clinic day. */
export function slotTimes() {
  const out = [];
  for (let m = CLINIC_OPEN_HOUR * 60; m < CLINIC_CLOSE_HOUR * 60; m += SLOT_MINUTES) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return out;
}

export function isSlotTime(time) {
  return slotTimes().includes(time);
}

// Booked → Checked in → In consultation → Completed, or Cancelled / No-show.
export const TRANSITIONS = {
  BOOKED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: ["IN_CONSULTATION", "CANCELLED"],
  IN_CONSULTATION: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

export const STATUS_LABELS = {
  BOOKED: "Booked",
  CHECKED_IN: "Checked in",
  IN_CONSULTATION: "In consultation",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "No-show",
};

export function canTransition(from, to) {
  return (TRANSITIONS[from] ?? []).includes(to);
}

/** Patients can't cancel or reschedule online within 24 hours of the visit. */
export function patientMayChange(startsAt, now = new Date()) {
  return new Date(startsAt).getTime() - now.getTime() >= PATIENT_CANCEL_HOURS * 60 * 60 * 1000;
}
