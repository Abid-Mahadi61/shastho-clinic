// Builds the public project page and the report pages: node site/build.mjs <artifacts> <output>
// No dependencies, so the Pages workflow needs no install step.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { mergeRealReports, readJson, readQa } from "./data.mjs";
import { evalsPage, homePage } from "./pages.mjs";

const [artifacts = "artifacts", out = "_site"] = process.argv.slice(2);
const here = import.meta.dirname;

const qa = readQa(path.join(artifacts, "qa"));
const nightly = readQa(path.join(artifacts, "nightly"));

/** A results folder holds one folder per model, each with a report.json. */
function evalReports(dir) {
  if (!existsSync(dir)) return [];
  const run = readJson(path.join(dir, "run.json"));
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => readJson(path.join(dir, d.name, "report.json")))
    .filter(Boolean)
    .map((report) => ({ ...report, run }));
}
const mockReports = evalReports(path.join(artifacts, "evals-mock"));
const realDir = path.join(artifacts, "evals-real");
const realRuns = existsSync(realDir) ? readdirSync(realDir).flatMap((id) => evalReports(path.join(realDir, id))) : [];

const data = {
  qa,
  nightly,
  mock: mockReports.find((r) => r.engine.model === "mock-1") ?? null,
  careless: mockReports.find((r) => r.engine.model === "careless-1") ?? null,
  real: mergeRealReports(realRuns),
};

rmSync(out, { recursive: true, force: true });
mkdirSync(path.join(out, "evals"), { recursive: true });
cpSync(path.join(here, "assets"), out, { recursive: true });
if (qa) cpSync(qa.html, path.join(out, "qa"), { recursive: true });
if (nightly) cpSync(nightly.html, path.join(out, "nightly"), { recursive: true });
const hasVideo = existsSync(path.join(here, "assets/demo.mp4"));
writeFileSync(path.join(out, "index.html"), homePage(data, { hasVideo }));
writeFileSync(path.join(out, "evals/index.html"), evalsPage(data));
cpSync(path.join(here, "style.css"), path.join(out, "style.css"));
console.log(
  `Built ${out}: QA ${qa ? qa.tests : "missing"}, nightly ${nightly ? nightly.tests : "missing"}, ` +
    `mock evals ${data.mock ? data.mock.gate.verdict : "missing"}, real-model tasks ${data.real?.tasks.length ?? 0}`,
);
// The build must not fail quietly into an empty page.
if (!readFileSync(path.join(out, "index.html"), "utf8").includes("</html>")) process.exit(1);
