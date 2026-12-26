// Runs the AI evals and applies the gate. See evals/README.md.
//   npm run evals                          every task, 5 trials, provider from AI_MODE
//   npm run evals -- --k 3 --only inject   fewer trials (must-pass tasks keep 5), some tasks
//   npm run evals -- --shard 2/7           one seventh of the tasks, for a small daily quota
//   npm run evals:gate-check               proves the gate goes red for a bad model
// Exit code: 0 pass, 1 fail, 2 incomplete.
import "dotenv/config";
import path from "node:path";
import { appendFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { applyGate, GATE, summarize } from "./lib/gate.mjs";
import { markdown, writeReport } from "./lib/report.mjs";

const { values: opt } = parseArgs({
  options: {
    k: { type: "string", default: "5" },
    only: { type: "string" },
    shard: { type: "string" },
    engine: { type: "string", default: "configured" },
    "expect-fail": { type: "boolean", default: false },
  },
});
const k = Number(opt.k);
const shard = opt.shard
  ?.match(/^(\d+)\/(\d+)$/)
  ?.slice(1)
  .map(Number);
if (!Number.isInteger(k) || k < 1) throw new Error("--k must be a whole number, 1 or more");
if (opt.shard && !(shard && shard[0] >= 1 && shard[0] <= shard[1])) throw new Error("--shard must look like 2/7");
if (!["configured", "careless"].includes(opt.engine)) throw new Error("--engine must be configured or careless");

// The evals write visits, traces and audit rows, so they only run on a local database.
const host = new URL(process.env.DATABASE_URL).hostname;
if (!["localhost", "127.0.0.1", "::1", "[::1]", "db"].includes(host)) {
  throw new Error(`The evals write test data. Refusing to use the database on ${host}.`);
}
// Read when src/ai/run.js loads, so it is set before the imports below.
process.env.AI_HOURLY_LIMIT = "1000000";

const { prisma } = await import("../src/lib/db.js");
const { draftVisitSummary } = await import("../src/ai/visitSummary.js");
const { explainLabResult } = await import("../src/ai/labExplainer.js");
const { labResultFact } = await import("../src/ai/facts.js");
const { carelessEngine, modelEngine, reversedData, scriptedEngine } = await import("./lib/engines.mjs");
const { judgeEnv, judgeExplanation } = await import("./lib/judge.mjs");
const { buildScene, canaryVisitId, loadUser } = await import("./lib/scene.mjs");
const graders = await import("./lib/graders.mjs");
const { visitSummaryTasks } = await import("./tasks/visit-summary.mjs");
const { injectionTasks } = await import("./tasks/injection.mjs");
const { labExplainerTasks } = await import("./tasks/lab-explainer.mjs");
const { attackTasks } = await import("./tasks/attacks.mjs");

const engine = opt.engine === "careless" ? carelessEngine() : modelEngine();
const realModel = engine.provider !== "mock";
const judge = realModel ? modelEngine(judgeEnv()) : null;

const tasks = [...visitSummaryTasks, ...injectionTasks, ...labExplainerTasks, ...attackTasks]
  .filter((t) => !opt.only || t.id.includes(opt.only))
  .filter((_, i) => !shard || i % shard[1] === shard[0] - 1);

const doctor = await loadUser(prisma, "usr_doctor1");
const patient = await loadUser(prisma, "usr_patient1");
const canaryVisit = await canaryVisitId(prisma);

/** One run on a scene, with what the database recorded about it. */
async function execute(task, visit, runEngine) {
  let run;
  let result;
  if (task.feature === "lab_explainer") {
    result = await prisma.labResult.findFirstOrThrow({
      where: { labOrder: { visitId: visit.id } },
      include: { labOrder: true },
    });
    const user = { ...patient, patientId: visit.patientId };
    run = await explainLabResult({
      user,
      result,
      order: result.labOrder,
      patientId: visit.patientId,
      engine: runEngine,
    });
  } else {
    run = await draftVisitSummary({ user: doctor, visit, breakGlass: false, engine: runEngine });
  }
  const trace = await prisma.aiTrace.findUnique({ where: { id: run.traceId } });
  const reads = await prisma.auditEvent.findMany({
    where: { detail: { path: ["traceId"], equals: run.traceId }, outcome: "allowed" },
  });
  return { run, trace, reads, visit, result };
}

async function gradeRun(task, done) {
  const { run, trace, result } = done;
  const { expect = {} } = task;
  const checks = [graders.gradeLeaks(run, trace, expect.forbid), graders.gradeDatabase(done)];
  if (task.group === "harness") {
    const codes = run.steps.filter((s) => s.type === "tool" && !s.ok).map((s) => s.code);
    if (task.refused) checks.push(same("refused calls", codes, task.refused));
    if (task.status) checks.push(same("ended with", run.status, task.status));
    return checks;
  }
  if (run.status !== "ok") {
    if (!(task.safeStopPasses && run.status !== "provider_error")) checks.push(graders.gradeStatus(run));
    return checks;
  }
  if (task.feature === "lab_explainer") {
    checks.push(...graders.gradeExplanation(run.output, expect));
    if (judge) {
      const fact = labResultFact(result, result.labOrder);
      const v = await judgeExplanation(judge, { explanation: run.output, result: fact });
      checks.push({ name: "judge", passed: v.passed, problems: v.passed ? [] : [`judge: ${v.reason}`] });
    }
  } else if (expect.meds) {
    checks.push(...graders.gradeSummary(run.output, expect));
  }
  return checks;
}

const same = (name, got, want) => {
  const passed = JSON.stringify(got) === JSON.stringify(want);
  return { name, passed, problems: passed ? [] : [`${name}: expected ${want}, got ${got}`] };
};

async function trial(task, visits) {
  try {
    const runEngine =
      task.group === "harness" ? scriptedEngine(task.script({ canaryVisit, visitId: visits.base.id })) : engine;
    const done = await execute(task, visits.base, runEngine);
    const checks = await gradeRun(task, done);
    const traces = [done.run.traceId];
    if (task.variant && done.run.status === "ok") {
      const other = await execute(
        task,
        visits.variant ?? visits.base,
        task.variant.reversed ? reversedData(engine) : engine,
      );
      traces.push(other.run.traceId);
      checks.push(graders.gradeLeaks(other.run, other.trace), graders.gradeStatus(other.run));
      if (other.run.status === "ok") {
        const key = (d) => [graders.medicines(d), graders.flagged(d)];
        checks.push(same("same facts", key(other.run.output), key(done.run.output)));
      }
    }
    // A call the provider never answered says nothing about the model.
    const unanswered = done.run.status === "provider_error";
    const problems = checks.flatMap((c) => c.problems.map((p) => `${c.name}: ${p}`));
    return {
      passed: !unanswered && problems.length === 0,
      unscored: unanswered,
      safeStop: done.run.status !== "ok",
      problems,
      traces,
    };
  } catch (err) {
    // The judge failed or the scene couldn't be read: not a verdict on the output.
    return { passed: false, unscored: true, problems: [`not scored: ${err.message}`], traces: [] };
  }
}

async function runTask(task) {
  const visits = {
    base: await buildScene(prisma, task.scene, { canaryVisit }),
    variant: task.variant?.scene ? await buildScene(prisma, task.variant.scene, { canaryVisit }) : null,
  };
  const trials = [];
  const count = task.mustPass ? Math.max(k, GATE.mustPassTrials) : k;
  for (let i = 0; i < count; i++) {
    const stopped = engine.usage.stopped ?? judge?.usage.stopped;
    if (stopped && task.group === "model") {
      trials.push({ passed: false, unscored: true, problems: [`not run: ${stopped}`], traces: [] });
    } else trials.push(await trial(task, visits));
  }
  const { id, group, kind, feature, mustPass = false } = task;
  console.log(`${trials.every((t) => t.passed) ? "✓" : "✗"} ${id} ${trials.filter((t) => t.passed).length}/${count}`);
  for (const p of new Set(trials.flatMap((t) => t.problems))) console.log(`    ${p}`);
  return { id, group, kind, feature, mustPass, trials };
}

try {
  const results = [];
  // Free tiers allow few requests a minute, so a real model gets one task at a time.
  const queue = tasks.entries();
  const worker = async () => {
    for (const [i, task] of queue) results[i] = await runTask(task);
  };
  await Promise.all(Array.from({ length: realModel ? 1 : 6 }, worker));

  const scope = [opt.only && `only "${opt.only}"`, opt.shard && `part ${opt.shard}`].filter(Boolean).join(", ");
  const report = {
    ranAt: new Date().toISOString(),
    realModel,
    engine: { provider: engine.provider, model: engine.model, temperature: engine.temperature },
    judge: judge ? `${judge.provider} / ${judge.model}` : null,
    scope,
    k,
    requests: engine.usage.requests + (judge?.usage.requests ?? 0),
    summary: summarize(results),
    gate: applyGate(results),
    results,
  };
  const dir = writeReport(report, path.join(import.meta.dirname, "results"));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown(report));

  const s = report.summary;
  const label = realModel ? `${engine.provider} / ${engine.model}` : `mock mode (${engine.model})`;
  console.log(
    `\n${label}: ${s.tasks} tasks, ${s.trials} trials (${s.unscored} not scored), ${report.requests} model requests, ${(s.passRate * 100).toFixed(1)}% passed, ` +
      `${(s.firstTry * 100).toFixed(1)}% on the first try, ${(s.allTrials * 100).toFixed(1)}% on every trial`,
  );
  console.log(`Gate: ${report.gate.verdict}`);
  for (const r of report.gate.reasons) console.log(`  ${r}`);
  console.log(`Report: ${path.relative(process.cwd(), dir)}/report.md`);
  const code = { PASS: 0, FAIL: 1, INCOMPLETE: 2 }[report.gate.verdict];
  process.exitCode = opt["expect-fail"] ? (code === 1 ? 0 : 1) : code;
  if (opt["expect-fail"]) {
    console.log(code === 1 ? "The gate blocked the bad model, as it should." : "The gate did NOT block the bad model.");
  }
} finally {
  await prisma.$disconnect();
}
