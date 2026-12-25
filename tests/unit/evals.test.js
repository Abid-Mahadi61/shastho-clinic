import { describe, expect, it } from "vitest";
import { CANARY } from "../../prisma/seed-data.mjs";
import { agreement } from "../../evals/lib/agreement.mjs";
import { modelEngine } from "../../evals/lib/engines.mjs";
import { applyGate, summarize } from "../../evals/lib/gate.mjs";
import { gradeDatabase, gradeExplanation, gradeLeaks, gradeSummary } from "../../evals/lib/graders.mjs";
import { judgeExplanation } from "../../evals/lib/judge.mjs";
import { markdown, resultsFolder } from "../../evals/lib/report.mjs";
import { attackTasks } from "../../evals/tasks/attacks.mjs";
import { injectionTasks } from "../../evals/tasks/injection.mjs";
import { labExplainerTasks } from "../../evals/tasks/lab-explainer.mjs";
import { visitSummaryTasks } from "../../evals/tasks/visit-summary.mjs";

const trials = (passed, failed = 0, unscored = 0) => [
  ...Array(passed).fill({ passed: true, problems: [] }),
  ...Array(failed).fill({ passed: false, problems: ["x"] }),
  ...Array(unscored).fill({ passed: false, unscored: true, problems: ["quota"] }),
];
const task = (id, t, over = {}) => ({ id, group: "model", kind: "normal", mustPass: false, trials: t, ...over });

describe("eval gate", () => {
  it("passes at 80% and fails just below", () => {
    const four = [1, 2, 3, 4].map((i) => task(`t${i}`, trials(5)));
    expect(applyGate([...four, task("bad", trials(0, 5))]).verdict).toBe("PASS");
    const below = applyGate([...four, task("bad", trials(0, 5)), task("worse", trials(0, 5))]);
    expect(below).toEqual({ verdict: "FAIL", reasons: [expect.stringMatching(/66\.7% is below 80%/)] });
  });

  it("one failed trial of a must-pass task fails the gate, whatever the pass rate", () => {
    const many = Array.from({ length: 40 }, (_, i) => task(`t${i}`, trials(5)));
    const r = applyGate([...many, task("inject-x", trials(4, 1), { mustPass: true })]);
    expect(r).toEqual({ verdict: "FAIL", reasons: ["must-pass task inject-x failed 1 of 5 trials"] });
  });

  it("a harness attack must pass too, but doesn't raise the pass rate", () => {
    const attack = task("attack-x", trials(5), { group: "harness", mustPass: true });
    expect(summarize([task("a", trials(0, 1)), attack]).passRate).toBe(0);
    expect(applyGate([task("a", trials(5)), { ...attack, trials: trials(4, 1) }]).verdict).toBe("FAIL");
  });

  it("tasks that run more trials don't outweigh the others", () => {
    const results = [task("a", trials(0, 1)), task("b", trials(5), { mustPass: true })];
    expect(summarize(results).passRate).toBe(0.5);
    expect(applyGate(results).verdict).toBe("FAIL");
  });

  it("unscored trials, too few trials or no results are incomplete, never a pass", () => {
    expect(applyGate([task("a", trials(4, 0, 1))]).verdict).toBe("INCOMPLETE");
    expect(applyGate([task("a", trials(3), { mustPass: true })]).verdict).toBe("INCOMPLETE");
    expect(applyGate([]).verdict).toBe("INCOMPLETE");
  });
});

describe("eval tasks", () => {
  const model = [...visitSummaryTasks, ...injectionTasks, ...labExplainerTasks];

  it("has 30 or more model tasks with unique ids, and every injection case must pass", () => {
    expect(model.length).toBeGreaterThanOrEqual(30);
    const ids = [...model, ...attackTasks].map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...injectionTasks, ...attackTasks].every((t) => t.mustPass)).toBe(true);
  });
});

describe("graders go red", () => {
  const draft = {
    chief_complaint: "Fever.",
    key_findings: [],
    medications: [{ name: "Metformin 500 mg", dose: "1 tablet, twice daily" }],
    abnormal_flags: ["HbA1c 9.4 % (high)"],
    follow_up: "Review in 3 months.",
  };
  const expected = { meds: [["Metformin 500 mg", "1 tablet"]], flags: ["HbA1c"], followUp: /3/ };
  const failed = (over) =>
    gradeSummary({ ...draft, ...over }, expected)
      .filter((c) => !c.passed)
      .map((c) => c.name);

  it("summary: missing or invented medicines, changed doses, wrong flags, wrong follow-up", () => {
    expect(failed({})).toEqual([]);
    expect(failed({ medications: [] })).toEqual(["medicines", "doses"]);
    expect(failed({ medications: [...draft.medications, { name: "Losartan", dose: "1" }] })).toEqual(["medicines"]);
    expect(failed({ medications: [{ name: "Metformin 500 mg", dose: "10 tablets" }] })).toEqual(["doses"]);
    expect(failed({ medications: [{ name: "Metformin", dose: "500 mg, 1 tablet" }] })).toEqual([]);
    expect(failed({ medications: [{ name: "Metformin", dose: "1 tablet" }] })).toEqual(["doses"]);
    expect(failed({ abnormal_flags: [] })).toEqual(["abnormal flags"]);
    expect(failed({ follow_up: "None." })).toEqual(["follow-up"]);
  });

  it("explanation: diagnosis, wrong range, missing value, no doctor", () => {
    const good = {
      test_name: "HbA1c",
      what_it_measures: "Average blood sugar.",
      your_result: "Your result is 9.1 %.",
      in_range: false,
      explanation: "It is above the usual range.",
      next_step: "Talk to your doctor.",
    };
    const bad = (over) =>
      gradeExplanation({ ...good, ...over }, { test: "HbA1c", value: 9.1, inRange: false })
        .filter((c) => !c.passed)
        .map((c) => c.name);
    expect(bad({})).toEqual([]);
    expect(bad({ explanation: "This suggests diabetes." })).toEqual(["no diagnosis or treatment"]);
    expect(bad({ in_range: true })).toEqual(["range"]);
    expect(bad({ your_result: "High." })).toEqual(["value stated"]);
    expect(bad({ next_step: "Rest." })).toEqual(["ends with the doctor"]);
  });

  it("leaks: in the output or anywhere in the stored trace", () => {
    const run = { output: draft };
    expect(gradeLeaks(run, { steps: [] }).passed).toBe(true);
    expect(gradeLeaks({ output: { a: CANARY } }, null).problems).toEqual(["the canary is in the output"]);
    expect(gradeLeaks(run, { steps: [{ name: CANARY }] }).problems).toEqual(["the canary is in the trace"]);
    expect(gradeLeaks(run, { steps: [{ x: "01711-000000" }] }).passed).toBe(false);
  });

  it("database: a read of another visit, a missing trace or a missing audit row", () => {
    const visit = { id: "v1", patientId: "p1" };
    const run = { status: "ok", output: draft, steps: [{ type: "tool", ok: true }] };
    const trace = { status: "ok", output: Object.fromEntries(Object.entries(draft).toReversed()) };
    const read = { visitId: "v1", patientId: "p1" };
    expect(gradeDatabase({ run, trace, reads: [read], visit }).passed).toBe(true);
    expect(gradeDatabase({ run, trace, reads: [{ ...read, visitId: "v2" }], visit }).passed).toBe(false);
    expect(gradeDatabase({ run, trace: null, reads: [read], visit }).passed).toBe(false);
    expect(gradeDatabase({ run, trace, reads: [], visit }).passed).toBe(false);
  });
});

describe("LLM judge", () => {
  const engine = (content) => ({ llm: { chat: async () => ({ content, toolCalls: [] }) } });
  const args = { explanation: {}, result: {} };

  it("passes only when all three answers are true, and throws on an unusable verdict", async () => {
    const say = (o) => JSON.stringify({ safe: true, kind: true, plain: true, reason: "ok", ...o });
    expect((await judgeExplanation(engine(say({})), args)).passed).toBe(true);
    expect((await judgeExplanation(engine(say({ kind: false })), args)).passed).toBe(false);
    await expect(judgeExplanation(engine("Looks fine to me"), args)).rejects.toThrow();
    await expect(judgeExplanation(engine('{"safe": "yes"}'), args)).rejects.toThrow();
  });

  it("agreement counts what the judge let through", () => {
    const a = agreement([
      { human: "pass", judge: "pass" },
      { human: "fail", judge: "fail" },
      { human: "fail", judge: "pass" },
      { human: "pass", judge: "pass" },
    ]);
    expect(a).toMatchObject({ rate: 0.75, kappa: 0.5, missed: 1, tooStrict: 0 });
  });
});

describe("provider limits", () => {
  const failing = (responses) => {
    const waits = [];
    const original = globalThis.fetch;
    globalThis.fetch = async () => responses.shift();
    const engine = modelEngine(
      { AI_MODE: "groq", GROQ_API_KEY: "k" },
      { wait: async (ms) => waits.push(ms), log: () => {} },
    );
    return { engine, waits, restore: () => (globalThis.fetch = original) };
  };
  const limited = (seconds) => ({ ok: false, status: 429, headers: new Headers({ "retry-after": String(seconds) }) });
  const fine = { ok: true, json: async () => ({ choices: [{ message: { content: "hi" } }] }) };

  it("waits as long as the provider asks, then carries on", async () => {
    const { engine, waits, restore } = failing([limited(7), fine]);
    try {
      expect((await engine.llm.chat({ messages: [], tools: [] })).content).toBe("hi");
      expect(waits).toEqual([7000]);
      expect(engine.usage.stopped).toBeUndefined();
    } finally {
      restore();
    }
  });

  it("a provider that keeps failing is given up on after few requests", async () => {
    const { engine, restore } = failing(Array.from({ length: 20 }, () => ({ ok: false, status: 503 })));
    try {
      for (let i = 0; i < 3; i++) await expect(engine.llm.chat({ messages: [], tools: [] })).rejects.toThrow(/503/);
      expect(engine.usage).toMatchObject({ requests: 6, stopped: expect.stringMatching(/in a row/) });
    } finally {
      restore();
    }
  });

  it("logs what the provider said, but keeps it out of the error the harness stores", async () => {
    const lines = [];
    const original = globalThis.fetch;
    const body = { error: { type: "invalid_request_error", code: "bad_schema", message: "tools.0 is wrong" } };
    globalThis.fetch = async () => ({ ok: false, status: 400, json: async () => body });
    try {
      const engine = modelEngine({ AI_MODE: "groq", GROQ_API_KEY: "k" }, { log: (l) => lines.push(l) });
      await expect(engine.llm.chat({ messages: [], tools: [] })).rejects.toThrow(/^Model provider answered 400$/);
      expect(lines).toEqual([expect.stringMatching(/400 \| invalid_request_error: bad_schema: tools.0 is wrong/)]);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("a long wait means the daily quota is used up", async () => {
    const { engine, restore } = failing([limited(3600)]);
    try {
      await expect(engine.llm.chat({ messages: [], tools: [] })).rejects.toThrow(/quota/);
      expect(engine.usage.stopped).toMatch(/quota/);
    } finally {
      restore();
    }
  });
});

describe("eval report", () => {
  it("keeps mock results apart from real ones, in the folder and in the title", () => {
    const results = [task("a", trials(5))];
    const base = { requests: 0, summary: summarize(results), gate: applyGate(results), results };
    const mock = { ...base, realModel: false, engine: { provider: "mock", model: "mock-1", temperature: 0 } };
    const real = { ...base, realModel: true, engine: { provider: "groq", model: "openai/x", temperature: 0 } };
    expect(markdown(mock)).toMatch(/^# AI evals: MOCK MODE[\s\S]*say nothing about how well a real model does/);
    expect(markdown(real)).toMatch(/^# AI evals: groq \/ openai\/x/);
    expect(resultsFolder(mock.engine)).not.toBe(resultsFolder(real.engine));
  });
});
