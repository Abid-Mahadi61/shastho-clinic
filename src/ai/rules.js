import { readFileSync } from "node:fs";
import path from "node:path";

const SECTIONS = { visit_summary: "Visit summary", lab_explainer: "Lab result explainer" };

/** The rules file is read at every call, so an edit applies to the next run without a restart. */
export function readRules(feature, file = path.join(process.cwd(), "src/ai/rules.md")) {
  const text = readFileSync(file, "utf8");
  const shared = section(text, "All features");
  const own = section(text, SECTIONS[feature]);
  if (!shared || !own) throw new Error(`rules.md is missing a section for ${feature}`);
  return `${shared}\n\n${own}`;
}

function section(text, heading) {
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start === -1) return null;
  const body = text.slice(start + 1);
  const next = body.indexOf("\n## ", 4);
  return (next === -1 ? body : body.slice(0, next)).trim();
}
