"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { guardAction, guardPatient } from "@/lib/guard";
import { guardVisit } from "@/lib/visitAccess";
import { writeAudit } from "@/lib/audit";
import { can } from "@/lib/permissions";
import { fail, fromZodError, ok } from "@/lib/result";
import { isOutOfRange } from "@/lib/labs";

export async function orderLab(_prev, formData) {
  const { user, denied } = await guardAction("lab_orders", "create");
  if (denied) return denied;
  const g = await guardVisit(user, formData.get("visitId"), "lab_orders");
  if (g.denied) return g.denied;
  const { visit, access } = g;
  if (["CANCELLED", "NO_SHOW", "BOOKED"].includes(visit.status))
    return fail("INVALID_STATUS", "Order tests during or after the consultation.");
  const test = await prisma.labTest.findUnique({ where: { code: String(formData.get("testCode") ?? "") } });
  if (!test)
    return fail("VALIDATION", "Please fix the highlighted fields.", { testCode: "Pick a test from the catalogue." });
  const id = `lab_${randomUUID().slice(0, 12)}`;
  await prisma.labOrder.create({
    data: {
      id,
      visitId: visit.id,
      testCode: test.code,
      testName: test.name,
      status: "ORDERED",
      orderedAt: new Date(),
      orderedById: user.id,
    },
  });
  await writeAudit({
    user,
    action: "lab_orders.create",
    module: "lab_orders",
    patientId: visit.patientId,
    visitId: visit.id,
    breakGlass: access.breakGlass,
    detail: { orderId: id, test: test.code },
  });
  revalidatePath(`/visits/${visit.id}`);
  revalidatePath("/lab");
  return ok({ message: `${test.name} ordered.` });
}

async function loadOrder(user, orderId, module) {
  const order = await prisma.labOrder.findUnique({
    where: { id: String(orderId ?? "") },
    include: { visit: true, result: true },
  });
  if (!order) return { denied: fail("NOT_FOUND", "That lab order doesn't exist.") };
  const scope = await guardPatient(user, order.visit.patientId, module);
  if (scope.denied) return scope;
  return { order, access: scope.access };
}

const cancelSchema = z.object({ reason: z.string().trim().min(3, "Enter a reason for cancelling.").max(300) });

export async function cancelLabOrder(_prev, formData) {
  const { user, denied } = await guardAction("lab_orders", "delete");
  if (denied) return denied;
  const parsed = cancelSchema.safeParse({ reason: String(formData.get("reason") ?? "") });
  if (!parsed.success) return fromZodError(parsed.error);
  const loaded = await loadOrder(user, formData.get("orderId"), "lab_orders");
  if (loaded.denied) return loaded.denied;
  const { order, access } = loaded;
  if (order.status !== "ORDERED") return fail("INVALID_STATUS", "Only an order without a result can be cancelled.");
  await prisma.labOrder.update({
    where: { id: order.id },
    data: { status: "CANCELLED", cancelReason: parsed.data.reason },
  });
  await writeAudit({
    user,
    action: "lab_orders.cancel",
    module: "lab_orders",
    patientId: order.visit.patientId,
    visitId: order.visitId,
    breakGlass: access.breakGlass,
    detail: { orderId: order.id },
  });
  revalidatePath(`/visits/${order.visitId}`);
  revalidatePath("/lab");
  return ok({ message: "Order cancelled." });
}

const num = (label) =>
  z.coerce
    .number({ message: `Enter ${label}.` })
    .refine(Number.isFinite, `Enter ${label}.`)
    .refine((n) => Math.abs(n) < 1e8, "That number is too large.");
const resultSchema = z
  .object({
    value: num("the result"),
    unit: z.string().trim().min(1, "Enter the unit.").max(20),
    refLow: num("the low end of the range"),
    refHigh: num("the high end of the range"),
  })
  .refine((v) => v.refLow < v.refHigh, { path: ["refHigh"], message: "The high end must be above the low end." });

export async function enterLabResult(_prev, formData) {
  const { user, denied } = await guardAction("lab_results", "read");
  if (denied) return denied;
  const raw = Object.fromEntries(
    ["value", "unit", "refLow", "refHigh"].map((k) => [k, String(formData.get(k) ?? "").trim()]),
  );
  for (const k of ["value", "refLow", "refHigh"]) if (raw[k] === "") raw[k] = undefined;
  const parsed = resultSchema.safeParse(raw);
  if (!parsed.success) return fromZodError(parsed.error);
  const loaded = await loadOrder(user, formData.get("orderId"), "lab_results");
  if (loaded.denied) return loaded.denied;
  const { order, access } = loaded;
  const existing = order.result;
  const needed = existing ? "edit" : "create";
  if (!can(user, "lab_results", needed)) return fail("FORBIDDEN", "You don't have permission to do that.");
  if (order.status === "CANCELLED") return fail("INVALID_STATUS", "This order was cancelled.");
  // F8: a released result can't be edited (a database trigger enforces it too).
  if (existing?.status === "RELEASED") return fail("RELEASED", "This result is released and locked.");
  const { value, unit, refLow, refHigh } = parsed.data;
  const isAbnormal = isOutOfRange(value, refLow, refHigh);
  const data = { value, unit, refLow, refHigh, isAbnormal, enteredAt: new Date(), enteredById: user.id };
  await prisma.$transaction([
    existing
      ? prisma.labResult.update({ where: { id: existing.id }, data })
      : prisma.labResult.create({
          data: { id: `res_${randomUUID().slice(0, 12)}`, labOrderId: order.id, status: "ENTERED", ...data },
        }),
    prisma.labOrder.update({ where: { id: order.id }, data: { status: "RESULTED" } }),
  ]);
  await writeAudit({
    user,
    action: existing ? "lab_results.edit" : "lab_results.create",
    module: "lab_results",
    patientId: order.visit.patientId,
    visitId: order.visitId,
    breakGlass: access.breakGlass,
    detail: { orderId: order.id, isAbnormal },
  });
  revalidatePath("/lab");
  revalidatePath(`/visits/${order.visitId}`);
  return ok({ isAbnormal, message: isAbnormal ? "Saved. The value is out of range and flagged." : "Result saved." });
}

export async function releaseLabResult(_prev, formData) {
  const { user, denied } = await guardAction("lab_results", "release");
  if (denied) return denied;
  const loaded = await loadOrder(user, formData.get("orderId"), "lab_results");
  if (loaded.denied) return loaded.denied;
  const { order, access } = loaded;
  if (!order.result) return fail("NO_RESULT", "There is no result to release yet.");
  if (order.result.status === "RELEASED") return fail("RELEASED", "This result is already released.");
  await prisma.labResult.update({
    where: { id: order.result.id },
    data: { status: "RELEASED", releasedAt: new Date(), releasedById: user.id },
  });
  await writeAudit({
    user,
    action: "lab_results.release",
    module: "lab_results",
    patientId: order.visit.patientId,
    visitId: order.visitId,
    breakGlass: access.breakGlass,
    detail: { orderId: order.id },
  });
  revalidatePath(`/visits/${order.visitId}`);
  revalidatePath("/lab");
  return ok({ message: "Result released to the patient." });
}
