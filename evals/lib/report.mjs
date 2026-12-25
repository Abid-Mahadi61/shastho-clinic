import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const pct = (n) => `${(n * 100).toFixed(1)}%`;

/** Mock, careless and each real model get their own folder, so results never mix. */
export function resultsFolder({ provider, model }) {
  return `${provider}-${model}`.replace(/[^\w.-]+/g, "_");
}

export function markdown(report) {
  const { engine, summary, gate, results } = report;
  const lines = [
    `# AI evals: ${report.realModel ? `${engine.provider} / ${engine.model}` : `MOCK MODE (${engine.model})`}`,
    "",
    report.realModel
      ? `Real model, temperature ${engine.temperature}. Judge: ${report.judge}.`
      : "**These numbers test the harness, the tools and the graders. They say nothing about how well a real model does.** The LLM judge doesn't run in mock mode.",
    "",
    `**Gate: ${gate.verdict}**${gate.reasons.length > 0 ? ` (${gate.reasons.join("; ")})` : ""}`,
    "",
    "| Measure | Value |",
    "| --- | --- |",
    `| Tasks${report.scope ? ` (${report.scope})` : ""} | ${summary.tasks} |`,
    `| Trials | ${summary.trials} |`,
    `| Overall pass rate | ${pct(summary.passRate)} |`,
    `| Passed on the first try | ${pct(summary.firstTry)} |`,
    `| Passed every trial | ${pct(summary.allTrials)} |`,
    `| Injection trials stopped safely, with no draft | ${summary.safeStops} |`,
    `| Model requests | ${report.requests} |`,
    "",
  ];
  const table = (title, note, rows) => {
    if (rows.length === 0) return;
    lines.push(
      `## ${title}`,
      "",
      note,
      "",
      "| Task | Kind | Must pass | Passed | Problems |",
      "| --- | --- | --- | --- | --- |",
    );
    for (const r of rows) {
      const problems = [...new Set(r.trials.flatMap((t) => t.problems))].slice(0, 3).join("; ").replaceAll("|", "/");
      const passed = r.trials.filter((t) => t.passed).length;
      lines.push(`| ${r.id} | ${r.kind} | ${r.mustPass ? "yes" : ""} | ${passed}/${r.trials.length} | ${problems} |`);
    }
    lines.push("");
  };
  table(
    "Model tasks",
    "Counted in the pass rate.",
    results.filter((r) => r.group === "model"),
  );
  table(
    "Harness attacks",
    "A scripted, already hijacked model. The same in every mode, so not counted in the pass rate.",
    results.filter((r) => r.group === "harness"),
  );
  return `${lines.join("\n")}\n`;
}

export function writeReport(report, root) {
  const dir = path.join(root, resultsFolder(report.engine));
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(path.join(dir, "report.md"), markdown(report));
  return dir;
}
