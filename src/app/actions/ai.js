"use server";

import { z } from "zod";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { guardAction } from "@/lib/guard";
import { guardVisit } from "@/lib/visitAccess";
import { writeAudit } from "@/lib/audit";
import { fail, ok } from "@/lib/result";
import { draftVisitSummary } from "@/ai/visitSummary";
import { explainLabResult } from "@/ai/labExplainer";
import { AI_HOURLY_LIMIT } from "@/ai/run";

const SUMMARY_STATUSES = ["CHECKED_IN", "IN_CONSULTATION", "COMPLETED"];
const idSchema = z.string().trim().min(1).max(64);

function outcome(run, data) {
  if (run.status === "rate_limited") {
    return fail(
      "RATE_LIMITED",
      `You've used the assistant ${AI_HOURLY_LIMIT} times in the last hour. Try again later.`,
    );
  }
  if (run.status !== "ok") return fail("AI_FAILED", run.error, { traceId: run.traceId });
  return ok(data);
}

/** AI-1: "Draft summary" on a visit. Needs ai.use and notes.create, plus row-level access. */
export async function draftSummary(_prev, formData) {
  const { user, denied } = await guardAction("ai", "use");
  if (denied) return denied;
  if (!can(user, "notes", "create")) {
    await writeAudit({
      user,
      action: "access.denied",
      module: "notes",
      outcome: "denied",
      detail: { needed: "notes.create" },
    });
    return fail("FORBIDDEN", "You don't have permission to do that.");
  }
  const visitId = idSchema.safeParse(formData.get("visitId"));
  if (!visitId.success) return fail("NOT_FOUND", "That visit doesn't exist.");
  const g = await guardVisit(user, visitId.data, "notes");
  if (g.denied) return g.denied;
  const { visit, access } = g;
  if (!SUMMARY_STATUSES.includes(visit.status)) {
    return fail("INVALID_STATUS", "A summary can be drafted once the patient is checked in.");
  }
  const run = await draftVisitSummary({ user, visit, breakGlass: access.breakGlass });
  await writeAudit({
    user,
    action: "ai.summary",
    module: "notes",
    patientId: visit.patientId,
    visitId: visit.id,
    breakGlass: access.breakGlass,
    outcome: run.status === "ok" ? "allowed" : run.status,
    detail: { traceId: run.traceId, toolCalls: run.toolCalls ?? 0, repairs: run.repairs ?? 0 },
  });
  return outcome(run, { traceId: run.traceId, draft: run.output });
}

/** AI-2: "Explain this" on a released result, for the patient it belongs to only. */
export async function explainResult(_prev, formData) {
  const { user, denied } = await guardAction("ai", "use");
  if (denied) return denied;
  if (user.scope !== "OWN" || !user.patientId || !can(user, "lab_results", "read")) {
    await writeAudit({
      user,
      action: "access.denied",
      module: "lab_results",
      outcome: "denied",
      detail: { needed: "own released result" },
    });
    return fail("FORBIDDEN", "You don't have permission to do that.");
  }
  const resultId = idSchema.safeParse(formData.get("resultId"));
  // Only released results of the caller's own record: anything else looks like it doesn't exist.
  const result = resultId.success
    ? await prisma.labResult.findFirst({
        where: { id: resultId.data, status: "RELEASED", labOrder: { visit: { patientId: user.patientId } } },
        include: { labOrder: true },
      })
    : null;
  if (!result) {
    await writeAudit({
      user,
      action: "access.denied",
      module: "lab_results",
      outcome: "denied",
      patientId: user.patientId,
      detail: { needed: "own released result", resultId: resultId.success ? resultId.data : null },
    });
    return fail("NOT_FOUND", "That result isn't available.");
  }
  const run = await explainLabResult({ user, result, order: result.labOrder, patientId: user.patientId });
  await writeAudit({
    user,
    action: "ai.explain",
    module: "lab_results",
    patientId: user.patientId,
    visitId: result.labOrder.visitId,
    outcome: run.status === "ok" ? "allowed" : run.status,
    detail: { traceId: run.traceId, resultId: result.id },
  });
  return outcome(run, { traceId: run.traceId, explanation: run.output });
}
