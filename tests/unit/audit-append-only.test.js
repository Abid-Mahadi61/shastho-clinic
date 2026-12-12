import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// P1-03: the audit table has no update or delete path in code.
function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : full.endsWith(".js") ? [full] : [];
  });
}

describe("audit_events is append-only", () => {
  it("no source file updates, upserts or deletes audit events", () => {
    const offenders = files(path.resolve(import.meta.dirname, "../../src")).filter((file) =>
      /auditEvent\s*\.\s*(update|updateMany|upsert|delete|deleteMany)\b|(UPDATE|DELETE\s+FROM)\s+"?audit_events/i.test(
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
    expect(sql).toMatch(/BEFORE UPDATE OR DELETE ON "audit_events"/);
  });
});
