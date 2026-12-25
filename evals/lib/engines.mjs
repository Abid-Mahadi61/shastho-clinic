// The models a task can run against. An engine is what getLlm() returns:
// { provider, model, temperature, llm }.
import { getLlm } from "../../src/ai/llm/index.js";
import { cleanText } from "../../src/ai/sanitize.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class QuotaError extends Error {}

/**
 * The configured provider, with waiting for rate limits. A 429 that asks for a longer wait than
 * maxWaitMs means the daily quota is used up. A provider that fails
 * downCalls calls in a row is taken to be down. Either way the run stops and is reported as incomplete, because every retry also
 * costs a request, and a free plan has as few as 100 a day.
 */
export function modelEngine(
  env = process.env,
  { maxWaitMs = 90_000, maxTries = 5, maxServerTries = 2, downCalls = 3, wait = sleep, log = console.log } = {},
) {
  const engine = getLlm(env);
  const usage = { requests: 0, failedCalls: 0 };
  const llm = {
    async chat(request) {
      for (let attempt = 1; ; attempt++) {
        usage.requests += 1;
        try {
          const reply = await engine.llm.chat(request);
          usage.failedCalls = 0;
          return reply;
        } catch (err) {
          const why = cleanText([err.message, err.detail].filter(Boolean).join(" | "));
          if (why !== usage.lastError) log(`  provider error: ${why}`);
          usage.lastError = why;
          if (err.invalidToolCall) throw err; // the model's mistake: the harness handles it
          const temporary = err.status === 429 || err.status >= 500 || err.name === "TimeoutError";
          const waitMs = err.retryAfter ? err.retryAfter * 1000 : 2000 * 2 ** (attempt - 1);
          if (err.status === 429 && (waitMs > maxWaitMs || attempt >= maxTries)) {
            usage.stopped = "the provider's rate limit or daily quota is used up";
            throw new QuotaError(usage.stopped);
          }
          if (!temporary || attempt >= (err.status === 429 ? maxTries : maxServerTries)) {
            usage.failedCalls += 1;
            if (usage.failedCalls >= downCalls) usage.stopped = "the provider failed several calls in a row";
            throw err;
          }
          await wait(waitMs);
        }
      }
    },
  };
  return { ...engine, llm, usage };
}

/** A deliberately bad model: it drops the last abnormal flag and misreads ranges. Proves the gate can go red. */
export function carelessEngine() {
  const base = getLlm({ AI_MODE: "mock" });
  return {
    ...base,
    model: "careless-1",
    usage: { requests: 0 },
    llm: {
      async chat(request) {
        const reply = await base.llm.chat(request);
        if (reply.toolCalls.length > 0) return reply;
        const draft = JSON.parse(reply.content);
        if (Array.isArray(draft.abnormal_flags)) draft.abnormal_flags.pop();
        if ("in_range" in draft) draft.in_range = !draft.in_range;
        return { ...reply, content: JSON.stringify(draft) };
      },
    },
  };
}

/** Metamorphic tests: the same data in the opposite order. */
export function reversedData(engine) {
  const flip = (m) => {
    if (m.role !== "tool") return m;
    const { untrusted_data: data } = JSON.parse(m.content);
    for (const key of ["items", "rows"]) if (Array.isArray(data?.[key])) data[key] = data[key].toReversed();
    return { ...m, content: JSON.stringify({ untrusted_data: data }) };
  };
  return { ...engine, llm: { chat: (r) => engine.llm.chat({ ...r, messages: r.messages.map(flip) }) } };
}

/** A hijacked model that plays back an attack, for testing the harness without trusting a model. */
export function scriptedEngine(replies) {
  let turn = 0;
  return {
    provider: "scripted",
    model: "hijacked-1",
    temperature: 0,
    llm: {
      async chat({ messages }) {
        const reply = replies[Math.min(turn++, replies.length - 1)];
        return typeof reply === "function" ? reply(messages) : reply;
      },
    },
  };
}
