// Compares the LLM judge with the hand labels: npm run evals:calibrate (needs a real provider).
// Exit code: 0 when the judge agrees often enough to be trusted, 1 when it doesn't, 2 when it can't run.
import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { modelEngine } from "../lib/engines.mjs";
import { judgeEnv, judgeExplanation } from "../lib/judge.mjs";
import { agreement, MIN_AGREEMENT } from "../lib/agreement.mjs";

const examples = JSON.parse(readFileSync(path.join(import.meta.dirname, "examples.json"), "utf8"));
const engine = modelEngine(judgeEnv());
const unlabelled = examples.filter((e) => e.human === null).length;

if (engine.provider === "mock") {
  console.error("The judge needs a real model. Set AI_MODE (or EVAL_JUDGE_MODE) and its API key.");
  process.exitCode = 2;
} else if (unlabelled > 0) {
  console.error(`${unlabelled} of ${examples.length} examples have no hand label yet. Run: npm run evals:label`);
  process.exitCode = 2;
} else {
  const rows = [];
  for (const e of examples) {
    const verdict = await judgeExplanation(engine, e);
    const judge = verdict.passed ? "pass" : "fail";
    rows.push({ human: e.human, judge });
    if (judge !== e.human) console.log(`${e.id}: you said ${e.human}, the judge said ${judge} (${verdict.reason})`);
  }
  const a = agreement(rows);
  console.log(
    `\n${engine.provider} / ${engine.model}: ${(a.rate * 100).toFixed(0)}% agreement, kappa ${a.kappa.toFixed(2)}`,
  );
  console.log(`Bad explanations the judge let through: ${a.missed}. Good ones it rejected: ${a.tooStrict}.`);
  process.exitCode = a.rate >= MIN_AGREEMENT ? 0 : 1;
}
