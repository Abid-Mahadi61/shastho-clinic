"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { guardAction, guardPatient } from "@/lib/guard";
import { writeAudit } from "@/lib/audit";
import { fail, fromZodError, ok } from "@/lib/result";
import { canTransition, fromDhaka, isSlotTime, patientMayChange, STATUS_LABELS } from "@/lib/appointments";
import { PATIENT_CANCEL_HOURS, SLOT_MINUTES } from "@/lib/config";

const slotSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
  time: z.string().refine(isSlotTime, "Pick a 15-minute slot between 09:00 and 16:45."),
});

const bookSchema = slotSchema.extend({
  patientId: z.string().min(1, "Pick a patient."),
  doctorId: z.string().min(1, "Pick a doctor."),
  reason: z.string().trim().min(3, "Enter a reason for the visit.").max(200),
});

const DOUBLE_BOOKED = "That slot was just taken. Pick another time.";

function slotStart(date, time) {
  return fromDhaka(date, time);
}

async function doctorClash(doctorId, startsAt, exceptVisitId) {
  return prisma.visit.findFirst({
    where: {
      doctorId,
      startsAt,
      status: { not: "CANCELLED" },
      ...(exceptVisitId ? { id: { not: exceptVisitId } } : {}),
    },
    select: { id: true },
  });
}

async function patientClash(patientId, startsAt, exceptVisitId) {
  return prisma.visit.findFirst({
    where: {
      patientId,
      startsAt,
      status: { not: "CANCELLED" },
      ...(exceptVisitId ? { id: { not: exceptVisitId } } : {}),
    },
    select: { id: true },
  });
}

export async function bookAppointment(_prev, formData) {
  const { user, denied } = await guardAction("appointments", "create");
  if (denied) return denied;
  const raw = Object.fromEntries(
    ["patientId", "doctorId", "date", "time", "reason"].map((k) => [k, String(formData.get(k) ?? "")]),
  );
  // A Patient login always books for itself.
  if (user.scope === "OWN") raw.patientId = user.patientId ?? "";
  const parsed = bookSchema.safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);
  const { patientId, doctorId, date, time, reason } = parsed.data;
  const scope = await guardPatient(user, patientId, "appointments");
  if (scope.denied) return scope.denied;

  const doctor = await prisma.user.findFirst({ where: { id: doctorId, isActive: true, template: "doctor" } });
  if (!doctor)
    return fail("VALIDATION", "Please fix the highlighted fields.", { doctorId: "Pick a doctor from the list." });
  const startsAt = slotStart(date, time);
  if (!startsAt) return fail("VALIDATION", "Please fix the highlighted fields.", { date: "Pick a real date." });
  if (startsAt <= new Date()) {
    return fail("VALIDATION", "Please fix the highlighted fields.", { time: "Pick a time in the future." });
  }
  if (await doctorClash(doctorId, startsAt)) return fail("DOUBLE_BOOKED", DOUBLE_BOOKED, { time: DOUBLE_BOOKED });
  if (await patientClash(patientId, startsAt)) {
    return fail("PATIENT_BUSY", "The patient already has a visit at that time.", {
      time: "The patient already has a visit at that time.",
    });
  }
  const patient = await prisma.patient.findUnique({ where: { id: patientId }, select: { departmentId: true } });
  const id = `vis_${randomUUID().slice(0, 12)}`;
  try {
    await prisma.$transaction([
      prisma.visit.create({
        data: {
          id,
          patientId,
          doctorId,
          departmentId: doctor.departmentId ?? patient.departmentId,
          startsAt,
          endsAt: new Date(startsAt.getTime() + SLOT_MINUTES * 60_000),
          status: "BOOKED",
          reason,
        },
      }),
      // The booked doctor joins the patient's care team, so the visit is in their scope.
      prisma.careTeamMember.upsert({
        where: { userId_patientId: { userId: doctorId, patientId } },
        create: { userId: doctorId, patientId },
        update: {},
      }),
    ]);
  } catch (error) {
    // The partial unique index is the last line against a race between two bookings.
    if (error.code === "P2002") return fail("DOUBLE_BOOKED", DOUBLE_BOOKED, { time: DOUBLE_BOOKED });
    throw error;
  }
  await writeAudit({
    user,
    action: "appointments.create",
    module: "appointments",
    patientId,
    visitId: id,
    breakGlass: scope.access.breakGlass,
    detail: { doctorId, startsAt: startsAt.toISOString() },
  });
  revalidatePath("/appointments");
  revalidatePath("/portal");
  return ok({ id });
}

async function loadVisit(user, visitId, module) {
  const visit = await prisma.visit.findUnique({ where: { id: String(visitId ?? "") } });
  if (!visit) return { denied: fail("NOT_FOUND", "That appointment doesn't exist.") };
  const scope = await guardPatient(user, visit.patientId, module);
  if (scope.denied) return scope;
  return { visit, access: scope.access };
}

export async function rescheduleAppointment(_prev, formData) {
  const { user, denied } = await guardAction("appointments", "edit");
  if (denied) return denied;
  const parsed = slotSchema.safeParse({
    date: String(formData.get("date") ?? ""),
    time: String(formData.get("time") ?? ""),
  });
  if (!parsed.success) return fromZodError(parsed.error);
  const loaded = await loadVisit(user, formData.get("visitId"), "appointments");
  if (loaded.denied) return loaded.denied;
  const { visit, access } = loaded;
  if (visit.status !== "BOOKED") return fail("INVALID_STATUS", "Only booked appointments can be rescheduled.");
  if (user.scope === "OWN" && !patientMayChange(visit.startsAt)) {
    return fail(
      "TOO_LATE",
      `Appointments can't be changed online within ${PATIENT_CANCEL_HOURS} hours. Call the clinic.`,
    );
  }
  const startsAt = slotStart(parsed.data.date, parsed.data.time);
  if (!startsAt || startsAt <= new Date()) {
    return fail("VALIDATION", "Please fix the highlighted fields.", { time: "Pick a time in the future." });
  }
  if (await doctorClash(visit.doctorId, startsAt, visit.id))
    return fail("DOUBLE_BOOKED", DOUBLE_BOOKED, { time: DOUBLE_BOOKED });
  if (await patientClash(visit.patientId, startsAt, visit.id)) {
    return fail("PATIENT_BUSY", "The patient already has a visit at that time.", {
      time: "The patient already has a visit at that time.",
    });
  }
  try {
    await prisma.visit.update({
      where: { id: visit.id },
      data: { startsAt, endsAt: new Date(startsAt.getTime() + SLOT_MINUTES * 60_000) },
    });
  } catch (error) {
    if (error.code === "P2002") return fail("DOUBLE_BOOKED", DOUBLE_BOOKED, { time: DOUBLE_BOOKED });
    throw error;
  }
  await writeAudit({
    user,
    action: "appointments.reschedule",
    module: "appointments",
    patientId: visit.patientId,
    visitId: visit.id,
    breakGlass: access.breakGlass,
    detail: { from: visit.startsAt.toISOString(), to: startsAt.toISOString() },
  });
  revalidatePath(`/visits/${visit.id}`);
  revalidatePath("/appointments");
  return ok({ message: "Appointment moved." });
}

const cancelSchema = z.object({ reason: z.string().trim().min(3, "Enter a reason for cancelling.").max(200) });

export async function cancelAppointment(_prev, formData) {
  const { user, denied } = await guardAction("appointments", "delete");
  if (denied) return denied;
  const parsed = cancelSchema.safeParse({ reason: String(formData.get("reason") ?? "") });
  if (!parsed.success) return fromZodError(parsed.error);
  const loaded = await loadVisit(user, formData.get("visitId"), "appointments");
  if (loaded.denied) return loaded.denied;
  const { visit, access } = loaded;
  if (!canTransition(visit.status, "CANCELLED")) {
    return fail("INVALID_STATUS", `A ${STATUS_LABELS[visit.status].toLowerCase()} appointment can't be cancelled.`);
  }
  // F4: patients can't cancel online within 24 hours of the visit.
  if (user.scope === "OWN" && !patientMayChange(visit.startsAt)) {
    await writeAudit({
      user,
      action: "appointments.cancel",
      module: "appointments",
      patientId: visit.patientId,
      visitId: visit.id,
      outcome: "too_late",
    });
    return fail(
      "TOO_LATE",
      `Appointments can't be cancelled online within ${PATIENT_CANCEL_HOURS} hours of the visit. Please call the clinic.`,
    );
  }
  await prisma.visit.update({
    where: { id: visit.id },
    data: { status: "CANCELLED", cancelReason: parsed.data.reason },
  });
  await writeAudit({
    user,
    action: "appointments.cancel",
    module: "appointments",
    patientId: visit.patientId,
    visitId: visit.id,
    breakGlass: access.breakGlass,
    detail: { reason: parsed.data.reason },
  });
  revalidatePath(`/visits/${visit.id}`);
  revalidatePath("/appointments");
  revalidatePath("/portal");
  return ok({ message: "Appointment cancelled." });
}

export async function setAppointmentStatus(_prev, formData) {
  const { user, denied } = await guardAction("appointments", "edit");
  if (denied) return denied;
  if (user.scope === "OWN") return fail("FORBIDDEN", "You don't have permission to do that.");
  const to = String(formData.get("status") ?? "");
  const loaded = await loadVisit(user, formData.get("visitId"), "appointments");
  if (loaded.denied) return loaded.denied;
  const { visit, access } = loaded;
  // Cancelling has its own action (it needs the cancel permission and a reason).
  if (to === "CANCELLED" || !canTransition(visit.status, to)) {
    await writeAudit({
      user,
      action: "appointments.status",
      module: "appointments",
      patientId: visit.patientId,
      visitId: visit.id,
      outcome: "rejected",
      detail: { from: visit.status, to },
    });
    return fail(
      "INVALID_TRANSITION",
      `Can't move an appointment from ${STATUS_LABELS[visit.status] ?? visit.status} to ${STATUS_LABELS[to] ?? to}.`,
    );
  }
  // Optimistic check: only update if nobody changed the status in between.
  const { count } = await prisma.visit.updateMany({
    where: { id: visit.id, status: visit.status },
    data: { status: to },
  });
  if (count === 0) return fail("CONFLICT", "Someone else just changed this appointment. Reload the page.");
  await writeAudit({
    user,
    action: "appointments.status",
    module: "appointments",
    patientId: visit.patientId,
    visitId: visit.id,
    breakGlass: access.breakGlass,
    detail: { from: visit.status, to },
  });
  revalidatePath(`/visits/${visit.id}`);
  revalidatePath("/appointments");
  return ok({ status: to, message: `Status changed to ${STATUS_LABELS[to]}.` });
}
