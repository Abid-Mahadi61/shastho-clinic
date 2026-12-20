import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// AI-1 "trace stored": ai_traces rows are kept for review, like audit rows.
function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : full.endsWith(".js") ? [full] : [];
  });
}

describe("ai_traces is append-only", () => {
  it("no source file updates, upserts or deletes traces", () => {
    const offenders = files(path.resolve(import.meta.dirname, "../../src")).filter((file) =>
      /aiTrace\s*\.\s*(update|updateMany|upsert|delete|deleteMany)\b|(UPDATE|DELETE\s+FROM)\s+"?ai_traces/i.test(
        readFileSync(file, "utf8"),
      ),
    );
    expect(offenders).toEqual([]);
  });

  it("the migration installs the trigger that blocks UPDATE and DELETE", () => {
    const dir = path.resolve(import.meta.dirname, "../../prisma/migrations");
    const sql = readdirSync(dir)
      .filter((d) => statSync(path.join(dir, d)).isDirectory())
      .map((d) => readFileSync(path.join(dir, d, "migration.sql"), "utf8"))
      .join("\n");
    expect(sql).toMatch(/BEFORE UPDATE OR DELETE ON "ai_traces"/);
  });

  it("the AI service makes no network call except through the LLM adapter", () => {
    const dir = path.resolve(import.meta.dirname, "../../src/ai");
    const callers = files(dir).filter((f) =>
      /\bfetch\s*\(|fetchImpl\s*\(|node:https?|axios/.test(readFileSync(f, "utf8")),
    );
    expect(callers.map((f) => path.relative(dir, f))).toEqual(["llm/openaiCompatible.js"]);
  });
});
