// Reads the reports that the workflows left as artifacts and boils them down to what the page shows.
// Pure functions first, so tests/unit/site.test.js can check the counting.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/** Totals from a Playwright JUnit file: { tests, failed, skipped }. */
export function junitTotals(xml) {
  const tag = xml.match(/<testsuites\b[^>]*>/)?.[0];
  if (!tag) return null;
  const attr = (name) => Number(tag.match(new RegExp(`\\b${name}="(\\d+)"`))?.[1] ?? 0);
  return { tests: attr("tests"), failed: attr("failures") + attr("errors"), skipped: attr("skipped") };
}

/**
 * The nightly real-model run covers a part of the tasks, so one night is not a score. This keeps the
 * newest scored result of each task for the newest model. `reports` is in any order.
 */
export function mergeRealReports(reports) {
  const real = reports.filter((r) => r.realModel).sort((a, b) => b.ranAt.localeCompare(a.ranAt));
  if (real.length === 0) return null;
  const { provider, model } = real[0].engine;
  const tasks = new Map();
  for (const report of real) {
    if (report.engine.provider !== provider || report.engine.model !== model) continue;
    for (const r of report.results) {
      const scored = r.trials.filter((t) => !t.unscored);
      if (r.group !== "model" || scored.length === 0 || tasks.has(r.id)) continue;
      tasks.set(r.id, {
        id: r.id,
        kind: r.kind,
        mustPass: r.mustPass,
        passed: scored.filter((t) => t.passed).length,
        trials: scored.length,
        ranAt: report.ranAt,
      });
    }
  }
  const rows = [...tasks.values()].sort((a, b) => a.id.localeCompare(b.id));
  return { provider, model, tasks: rows, passedEveryTrial: rows.filter((t) => t.passed === t.trials).length };
}

export function readJson(file) {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
}

/** One Playwright report artifact: its totals and the run it came from. */
export function readQa(dir) {
  const junit = path.join(dir, "test-results/junit.xml");
  const html = path.join(dir, "playwright-report");
  if (!existsSync(junit) || !existsSync(path.join(html, "index.html"))) return null;
  return { ...junitTotals(readFileSync(junit, "utf8")), html, run: readJson(path.join(dir, "run.json")) };
}
