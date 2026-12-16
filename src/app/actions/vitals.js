"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { guardAction } from "@/lib/guard";
import { guardVisit } from "@/lib/visitAccess";
import { writeAudit } from "@/lib/audit";
import { can } from "@/lib/permissions";
import { fail, ok } from "@/lib/result";
import { checkVitals, VITAL_FIELDS, vitalsEditable } from "@/lib/vitals";

export async function recordVitals(_prev, formData) {
  const { user, denied } = await guardAction("vitals", "read");
  if (denied) return denied;
  const g = await guardVisit(user, formData.get("visitId"), "vitals");
  if (g.denied) return g.denied;
  const { visit, access } = g;
  const existing = await prisma.vitals.findUnique({ where: { visitId: visit.id } });
  const needed = existing ? "edit" : "create";
  if (!can(user, "vitals", needed)) {
    await writeAudit({
      user,
      action: "access.denied",
      module: "vitals",
      patientId: visit.patientId,
      visitId: visit.id,
      outcome: "denied",
      detail: { needed: `vitals.${needed}` },
    });
    return fail("FORBIDDEN", "You don't have permission to do that.");
  }
  // F5: vitals belong to the visit and lock once it is completed.
  if (!vitalsEditable(visit.status)) {
    return fail(
      "LOCKED",
      visit.status === "COMPLETED"
        ? "This visit is completed, so its vitals are locked."
        : "Check the patient in before recording vitals.",
    );
  }
  const input = Object.fromEntries(Object.keys(VITAL_FIELDS).map((k) => [k, formData.get(k)]));
  const { values, errors, abnormal } = checkVitals(input);
  if (Object.keys(errors).length > 0)
    return fail("VALIDATION", "Some values aren't physically possible. Check them.", errors);
  const data = { ...values, abnormal, recordedById: user.id };
  if (existing) await prisma.vitals.update({ where: { id: existing.id }, data });
  else await prisma.vitals.create({ data: { id: `vit_${randomUUID().slice(0, 12)}`, visitId: visit.id, ...data } });
  await writeAudit({
    user,
    action: existing ? "vitals.edit" : "vitals.create",
    module: "vitals",
    patientId: visit.patientId,
    visitId: visit.id,
    breakGlass: access.breakGlass,
    detail: { abnormal },
  });
  revalidatePath(`/visits/${visit.id}`);
  return ok({
    abnormal,
    message: abnormal.length ? "Saved. Some values are outside the normal range and are flagged." : "Vitals saved.",
  });
}
