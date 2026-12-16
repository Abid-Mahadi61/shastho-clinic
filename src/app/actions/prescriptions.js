"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { guardAction, guardPatient } from "@/lib/guard";
import { guardVisit } from "@/lib/visitAccess";
import { writeAudit } from "@/lib/audit";
import { fail, fromZodError, ok } from "@/lib/result";
import { matchingAllergies } from "@/lib/allergy";

const rxSchema = z.object({
  drugId: z.string().min(1, "Pick a drug from the catalogue."),
  dose: z.string().trim().min(1, "Enter a dose.").max(60),
  frequency: z.string().trim().min(1, "Pick a frequency.").max(60),
  durationDays: z.coerce
    .number({ message: "Enter the number of days." })
    .int("Use whole days.")
    .min(1, "At least 1 day.")
    .max(365, "At most 365 days."),
  instructions: z.string().trim().max(500).default(""),
  overrideReason: z.string().trim().max(500).default(""),
});

export async function prescribe(_prev, formData) {
  const { user, denied } = await guardAction("prescriptions", "create");
  if (denied) return denied;
  const g = await guardVisit(user, formData.get("visitId"), "prescriptions");
  if (g.denied) return g.denied;
  const { visit, access } = g;
  if (["CANCELLED", "NO_SHOW", "BOOKED"].includes(visit.status))
    return fail("INVALID_STATUS", "Prescribe during or after the consultation.");
  const parsed = rxSchema.safeParse(
    Object.fromEntries(
      ["drugId", "dose", "frequency", "durationDays", "instructions", "overrideReason"].map((k) => [
        k,
        String(formData.get(k) ?? ""),
      ]),
    ),
  );
  if (!parsed.success) return fromZodError(parsed.error);
  const data = parsed.data;
  const drug = await prisma.drug.findUnique({ where: { id: data.drugId } });
  if (!drug)
    return fail("VALIDATION", "Please fix the highlighted fields.", { drugId: "Pick a drug from the catalogue." });

  // F7: a matching allergy blocks the save until the doctor gives a reason to override.
  const allergies = await prisma.allergy.findMany({ where: { patientId: visit.patientId } });
  const matches = matchingAllergies(drug, allergies);
  if (matches.length > 0 && data.overrideReason.length < 10) {
    return {
      ok: false,
      error: {
        code: "ALLERGY_WARNING",
        message: `Allergy warning: the patient has a recorded allergy to ${matches.map((m) => m.substance).join(", ")}, which matches ${drug.name}.`,
        fields: data.overrideReason ? { overrideReason: "Give a reason of at least 10 characters to override." } : {},
        allergies: matches.map((m) => ({ substance: m.substance, reaction: m.reaction, severity: m.severity })),
      },
    };
  }
  const id = `rx_${randomUUID().slice(0, 12)}`;
  await prisma.prescription.create({
    data: {
      id,
      visitId: visit.id,
      patientId: visit.patientId,
      drugId: drug.id,
      dose: data.dose,
      frequency: data.frequency,
      durationDays: data.durationDays,
      instructions: data.instructions,
      status: "ACTIVE",
      overrideReason: matches.length > 0 ? data.overrideReason : null,
      prescribedById: user.id,
    },
  });
  await writeAudit({
    user,
    action: "prescriptions.create",
    module: "prescriptions",
    patientId: visit.patientId,
    visitId: visit.id,
    breakGlass: access.breakGlass,
    detail: { prescriptionId: id, drug: drug.name, allergyOverride: matches.length > 0 ? data.overrideReason : null },
  });
  revalidatePath(`/visits/${visit.id}`);
  return ok({ id, message: `${drug.name} prescribed.` });
}

async function loadRx(user, id) {
  const rx = await prisma.prescription.findUnique({ where: { id: String(id ?? "") } });
  if (!rx) return { denied: fail("NOT_FOUND", "That prescription doesn't exist.") };
  const scope = await guardPatient(user, rx.patientId, "prescriptions");
  if (scope.denied) return scope;
  return { rx, access: scope.access };
}

const stopSchema = z.object({ reason: z.string().trim().min(3, "Enter a reason for stopping.").max(300) });

export async function stopPrescription(_prev, formData) {
  const { user, denied } = await guardAction("prescriptions", "delete");
  if (denied) return denied;
  const parsed = stopSchema.safeParse({ reason: String(formData.get("reason") ?? "") });
  if (!parsed.success) return fromZodError(parsed.error);
  const loaded = await loadRx(user, formData.get("prescriptionId"));
  if (loaded.denied) return loaded.denied;
  const { rx, access } = loaded;
  if (rx.status !== "ACTIVE") return fail("INVALID_STATUS", "Only an active prescription can be stopped.");
  await prisma.prescription.update({
    where: { id: rx.id },
    data: { status: "STOPPED", stopReason: parsed.data.reason, stoppedAt: new Date() },
  });
  await writeAudit({
    user,
    action: "prescriptions.stop",
    module: "prescriptions",
    patientId: rx.patientId,
    visitId: rx.visitId,
    breakGlass: access.breakGlass,
    detail: { prescriptionId: rx.id, reason: parsed.data.reason },
  });
  revalidatePath(`/visits/${rx.visitId}`);
  return ok({ message: "Prescription stopped." });
}

export async function completePrescription(_prev, formData) {
  const { user, denied } = await guardAction("prescriptions", "edit");
  if (denied) return denied;
  const loaded = await loadRx(user, formData.get("prescriptionId"));
  if (loaded.denied) return loaded.denied;
  const { rx, access } = loaded;
  if (rx.status !== "ACTIVE") return fail("INVALID_STATUS", "Only an active prescription can be completed.");
  await prisma.prescription.update({ where: { id: rx.id }, data: { status: "COMPLETED" } });
  await writeAudit({
    user,
    action: "prescriptions.complete",
    module: "prescriptions",
    patientId: rx.patientId,
    visitId: rx.visitId,
    breakGlass: access.breakGlass,
    detail: { prescriptionId: rx.id },
  });
  revalidatePath(`/visits/${rx.visitId}`);
  return ok({ message: "Marked completed." });
}
