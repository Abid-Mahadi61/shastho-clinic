import { describe, expect, test } from "vitest";
import { junitTotals, mergeRealReports } from "../../site/data.mjs";
import { evalsPage, homePage } from "../../site/pages.mjs";

const trial = (passed, unscored = false) => ({ passed, unscored, problems: [] });
const report = (ranAt, results, over = {}) => ({
  ranAt,
  realModel: true,
  engine: { provider: "groq", model: "openai/gpt-oss-120b" },
  results: results.map((r) => ({ group: "model", kind: "edge", mustPass: false, ...r })),
  ...over,
});

describe("project page numbers", () => {
  test("JUnit totals count errors as failures", () => {
    expect(junitTotals('<testsuites id="" tests="19" failures="1" skipped="2" errors="1" time="2">')).toEqual({
      tests: 19,
      failed: 2,
      skipped: 2,
    });
    expect(junitTotals("not xml")).toBeNull();
  });

  test("the newest scored result of each task wins, failures included", () => {
    const merged = mergeRealReports([
      report("2026-12-26T00:00:00Z", [{ id: "a", trials: [trial(true)] }]),
      report("2026-12-28T00:00:00Z", [
        { id: "a", trials: [trial(false), trial(true)] },
        { id: "b", trials: [trial(false, true)] },
      ]),
      report("2026-12-27T00:00:00Z", [{ id: "b", trials: [trial(true), trial(false, true)] }]),
    ]);
    expect(merged.tasks.map((t) => [t.id, t.passed, t.trials])).toEqual([
      ["a", 1, 2],
      ["b", 1, 1],
    ]);
    expect(merged.passedEveryTrial).toBe(1);
  });

  test("mock runs, older models, attacks and unscored tasks never count as real results", () => {
    const merged = mergeRealReports([
      report("2026-12-28T00:00:00Z", [
        { id: "a", trials: [trial(true)] },
        { id: "attack", group: "harness", trials: [trial(true)] },
        { id: "quota", trials: [trial(false, true)] },
      ]),
      report("2026-12-27T00:00:00Z", [{ id: "old", trials: [trial(true)] }], {
        engine: { provider: "groq", model: "older-model" },
      }),
      report("2026-12-29T00:00:00Z", [{ id: "mock", trials: [trial(true)] }], { realModel: false }),
    ]);
    expect(merged.tasks.map((t) => t.id)).toEqual(["a"]);
    expect(mergeRealReports([])).toBeNull();
  });

  test("text from a report is escaped, and missing reports are said to be missing", () => {
    const real = mergeRealReports([
      report("2026-12-28T00:00:00Z", [{ id: "<script>x</script>", trials: [trial(true)] }]),
    ]);
    const none = { qa: null, nightly: null, mock: null, careless: null, real: null };
    expect(evalsPage({ ...none, real })).not.toContain("<script>");
    expect(homePage(none, { hasVideo: false }).match(/No recent run/g)).toHaveLength(2);
  });
});
