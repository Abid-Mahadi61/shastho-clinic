// Audit checks. Rows are append-only, so a test marks the newest id before acting and
// then reads only what came after.
import { expect } from "@playwright/test";
import { one, q } from "./db.js";

export async function auditMark() {
  return (await one(`SELECT coalesce(max(id), 0)::bigint AS id FROM audit_events`)).id;
}

/** Audit rows written after the mark, matching the given column values. */
export async function auditSince(mark, match = {}) {
  const cols = Object.keys(match);
  const where = cols.map((c, i) => `${c} = $${i + 2}`).join(" AND ");
  return q(`SELECT * FROM audit_events WHERE id > $1 ${where ? `AND ${where}` : ""} ORDER BY id`, [
    mark,
    ...Object.values(match),
  ]);
}

/** Waits for at least one matching audit row, then returns the matches. */
export async function expectAudit(mark, match) {
  await expect
    .poll(async () => (await auditSince(mark, match)).length, { message: `audit row ${JSON.stringify(match)}` })
    .toBeGreaterThan(0);
  return auditSince(mark, match);
}
