import "server-only";
import { labExplainerTools } from "./tools.js";
import { explanationCheck } from "./sensors.js";
import { labResultFact } from "./facts.js";
import { explainerTask } from "./prompts.js";
import { newTraceId, runFeature } from "./run.js";

/** AI-2: explains one released result to its own patient. The caller has already checked access. */
export async function explainLabResult({ user, result, order, patientId, engine }) {
  const traceId = newTraceId();
  return runFeature({
    feature: "lab_explainer",
    user,
    traceId,
    task: explainerTask(),
    tools: labExplainerTools({ user, result, order, patientId, traceId }),
    check: explanationCheck(labResultFact(result, order)),
    ids: { patientId, visitId: order.visitId, labResultId: result.id },
    engine,
  });
}
