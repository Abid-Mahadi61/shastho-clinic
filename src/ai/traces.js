import "server-only";
import { prisma } from "@/lib/db";

// ai_traces is append-only (a trigger rejects UPDATE and DELETE). This module only creates rows.
export async function writeTrace(t) {
  await prisma.aiTrace.create({
    data: {
      id: t.id,
      feature: t.feature,
      userId: t.userId,
      patientId: t.patientId ?? null,
      visitId: t.visitId ?? null,
      labResultId: t.labResultId ?? null,
      provider: t.provider,
      model: t.model,
      temperature: t.temperature,
      status: t.status,
      toolCalls: t.toolCalls,
      repairs: t.repairs,
      steps: t.steps,
      output: t.output ?? undefined,
      error: t.error ?? null,
      startedAt: t.startedAt,
      durationMs: t.durationMs,
    },
  });
}

/** Runs in the last hour for this user and feature (the free-quota limit on the live demo). */
export async function runsInLastHour(userId, feature) {
  return prisma.aiTrace.count({
    where: { userId, feature, startedAt: { gte: new Date(Date.now() - 60 * 60 * 1000) } },
  });
}
