import "server-only";
import { visitFactsFor, visitSummaryTools } from "./tools.js";
import { summaryCheck } from "./sensors.js";
import { summaryTask } from "./prompts.js";
import { newTraceId, runFeature } from "./run.js";

/** AI-1: drafts a summary of one visit for the doctor. The caller has already checked access. */
export async function draftVisitSummary({ user, visit, breakGlass, engine }) {
  const traceId = newTraceId();
  return runFeature({
    feature: "visit_summary",
    user,
    traceId,
    task: summaryTask(visit),
    tools: visitSummaryTools({ user, visit, breakGlass, traceId }),
    check: summaryCheck(await visitFactsFor(user, visit.id)),
    ids: { patientId: visit.patientId, visitId: visit.id },
    engine,
  });
}
