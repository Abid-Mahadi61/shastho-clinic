"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { guardAction } from "@/lib/guard";
import { writeAudit } from "@/lib/audit";
import { fromZodError, fail } from "@/lib/result";
import { BREAK_GLASS_MINUTES } from "@/lib/config";

const schema = z.object({
  patientId: z.string().min(1),
  reason: z.string().trim().min(10, "Explain the emergency in at least 10 characters.").max(500),
  returnTo: z
    .string()
    .regex(/^\/(patients|visits)\/[A-Za-z0-9_-]+$/)
    .catch(""),
});

/** BG: emergency access to one patient outside the user's scope, for 60 minutes, with a reason. */
export async function requestBreakGlass(_prev, formData) {
  const { user, denied } = await guardAction("break_glass");
  if (denied) return denied;
  if (user.scope === "OWN") return fail("FORBIDDEN", "You don't have permission to do that.");
  const parsed = schema.safeParse({
    patientId: String(formData.get("patientId") ?? ""),
    reason: String(formData.get("reason") ?? ""),
    returnTo: String(formData.get("returnTo") ?? ""),
  });
  if (!parsed.success) return fromZodError(parsed.error);
  const { patientId, reason, returnTo } = parsed.data;
  const patient = await prisma.patient.findUnique({ where: { id: patientId }, select: { id: true } });
  if (!patient) return fail("NOT_FOUND", "That patient doesn't exist.");
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + BREAK_GLASS_MINUTES * 60_000);
  await prisma.breakGlassGrant.create({
    data: { id: `bg_${randomUUID().slice(0, 12)}`, userId: user.id, patientId, reason, createdAt, expiresAt },
  });
  await writeAudit({
    user,
    action: "break_glass.grant",
    module: "patients",
    patientId,
    breakGlass: true,
    detail: { reason, expiresAt: expiresAt.toISOString() },
  });
  redirect(returnTo || `/patients/${patientId}`);
}
