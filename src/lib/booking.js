import "server-only";
import { prisma } from "./db.js";
import { dhakaDayRange, dhakaTimeString, slotTimes } from "./appointments.js";

/** Active doctors a visit can be booked with. */
export async function bookableDoctors() {
  return prisma.user.findMany({
    where: { isActive: true, template: "doctor" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, departmentId: true, department: { select: { name: true } } },
  });
}

/** Slot times ("HH:MM", Dhaka) still free for a doctor on a Dhaka date, excluding past slots. */
export async function freeSlots(doctorId, date, now = new Date()) {
  const range = dhakaDayRange(date);
  if (!range || !doctorId) return [];
  const taken = await prisma.visit.findMany({
    where: { doctorId, startsAt: { gte: range.start, lt: range.end }, status: { not: "CANCELLED" } },
    select: { startsAt: true },
  });
  const busy = new Set(taken.map((v) => dhakaTimeString(v.startsAt)));
  return slotTimes().filter((t) => {
    if (busy.has(t)) return false;
    const [h, m] = t.split(":").map(Number);
    const startsAt = new Date(range.start.getTime() + (h * 60 + m) * 60_000);
    return startsAt > now;
  });
}
