import "server-only";
import { randomUUID } from "node:crypto";
import { getLlm } from "./llm/index.js";
import { runAgent } from "./harness.js";
import { readRules } from "./rules.js";
import { schemaForPrompt } from "./schemas.js";
import { runsInLastHour, writeTrace } from "./traces.js";

export const AI_HOURLY_LIMIT = (() => {
  const n = Number(process.env.AI_HOURLY_LIMIT);
  return Number.isInteger(n) && n > 0 ? n : 20;
})();

export const newTraceId = () => `trc_${randomUUID().slice(0, 12)}`;

/**
 * One AI run end to end: rate limit, rules read fresh, the harness loop, and the trace row.
 * `engine` is what getLlm() returns; the evals pass their own.
 */
export async function runFeature({ feature, user, traceId, task, tools, check, ids, engine = getLlm() }) {
  if ((await runsInLastHour(user.id, feature)) >= AI_HOURLY_LIMIT) {
    return { status: "rate_limited", traceId: null, output: null };
  }
  const { provider, model, temperature, llm } = engine;
  const system = `${readRules(feature)}\n\n## Output schema\n\n${schemaForPrompt(feature)}`;
  const startedAt = new Date();
  const run = await runAgent({ feature, llm, system, task, tools, check });
  await writeTrace({
    id: traceId,
    feature,
    userId: user.id,
    ...ids,
    provider,
    model,
    temperature,
    status: run.status,
    toolCalls: run.toolCalls,
    repairs: run.repairs,
    steps: run.steps,
    output: run.output,
    error: run.error,
    startedAt,
    durationMs: Date.now() - startedAt.getTime(),
  });
  return { ...run, traceId };
}
