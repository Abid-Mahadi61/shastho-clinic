// AI-1 / AI-2 acceptance: runs the harness in mock mode over every completed seed visit and
// every released seed result, and fails if any run doesn't pass all its sensors.
// Usage: npm run ai:seed-check (needs a seeded database).
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { runAgent } from "../src/ai/harness.js";
import { readRules } from "../src/ai/rules.js";
import { schemaForPrompt } from "../src/ai/schemas.js";
import { mockLlm } from "../src/ai/llm/mock.js";
import { loadVisitData, toFacts } from "../src/ai/visitData.js";
import { labResultFact } from "../src/ai/facts.js";
import { explanationCheck, summaryCheck } from "../src/ai/sensors.js";
import { explainerTask, summaryTask } from "../src/ai/prompts.js";

const MODULES = {
  get_vitals: "vitals",
  get_notes: "notes",
  get_prescriptions: "prescriptions",
  get_lab_results: "lab_results",
};
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const llm = mockLlm();
const system = (f) => `${readRules(f)}\n\n## Output schema\n\n${schemaForPrompt(f)}`;
const def = (name) => ({ type: "function", function: { name, description: name, parameters: { type: "object" } } });

async function summary(visit) {
  const data = {};
  for (const [tool, module] of Object.entries(MODULES)) data[module] = await loadVisitData(prisma, module, visit.id);
  const facts = toFacts({ ...data, labResults: data.lab_results });
  const tools = {
    definitions: Object.keys(MODULES).map(def),
    execute: async (name, args) =>
      args.visit_id === visit.id && MODULES[name] ? data[MODULES[name]] : { error: "out_of_scope" },
  };
  return runAgent({
    feature: "visit_summary",
    llm,
    system: system("visit_summary"),
    task: summaryTask(visit),
    tools,
    check: summaryCheck(facts),
  });
}

async function explanation(result) {
  const fact = labResultFact(result, result.labOrder);
  const tools = { definitions: [def("get_lab_result")], execute: async () => ({ result: fact }) };
  return runAgent({
    feature: "lab_explainer",
    llm,
    system: system("lab_explainer"),
    task: explainerTask(),
    tools,
    check: explanationCheck(fact),
  });
}

function tally(label, runs) {
  const failed = runs.filter((r) => r.run.status !== "ok");
  const maxCalls = Math.max(0, ...runs.map((r) => r.run.toolCalls));
  console.log(
    `${label}: ${runs.length - failed.length}/${runs.length} passed (most tool calls in one run: ${maxCalls})`,
  );
  for (const f of failed.slice(0, 10)) {
    const problems = f.run.steps.filter((s) => s.type === "sensor" && !s.passed).flatMap((s) => s.problems ?? []);
    console.log(`  ${f.id}: ${f.run.status} ${problems.join(" | ")}`);
  }
  return failed.length;
}

try {
  const visits = await prisma.visit.findMany({ where: { status: "COMPLETED" }, orderBy: { id: "asc" } });
  const summaries = [];
  for (const v of visits) summaries.push({ id: v.id, run: await summary(v) });
  const results = await prisma.labResult.findMany({
    where: { status: "RELEASED" },
    include: { labOrder: true },
    orderBy: { id: "asc" },
  });
  const explanations = [];
  for (const r of results) explanations.push({ id: r.id, run: await explanation(r) });
  const failures = tally("Visit summaries", summaries) + tally("Lab explanations", explanations);
  process.exitCode = failures === 0 ? 0 : 1;
} finally {
  await prisma.$disconnect();
}
