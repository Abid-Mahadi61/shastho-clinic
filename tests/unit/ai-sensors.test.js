import { describe, expect, it } from "vitest";
import { checkExplanation, completenessCheckSummary, factCheckSummary, UNSAFE_PATTERNS } from "../../src/ai/sensors.js";
import { stripLinksAndImages, sanitizeDeep } from "../../src/ai/sanitize.js";
import { parseOutput } from "../../src/ai/schemas.js";
import { mergeSections, summaryToSections } from "../../src/ai/noteSections.js";
import { FACTS } from "./ai-fixtures.js";

const draft = (over = {}) => ({
  chief_complaint: "Follow-up.",
  key_findings: [],
  medications: [{ name: "Metformin 500 mg", dose: "1 tablet" }],
  abnormal_flags: [
    "Systolic blood pressure 156 mmHg (high)",
    "Diastolic blood pressure 98 mmHg (high)",
    "HbA1c 9.1 % (high)",
  ],
  follow_up: "Review in 3 months.",
  ...over,
});

describe("fact checker", () => {
  it("passes a draft that only uses this visit's data", () => {
    expect(factCheckSummary(draft(), FACTS)).toEqual([]);
    expect(completenessCheckSummary(draft(), FACTS)).toEqual([]);
  });

  it("rejects a medication that isn't prescribed on the visit", () => {
    const p = factCheckSummary(draft({ medications: [{ name: "Amlodipine 5 mg", dose: "1 tablet" }] }), FACTS);
    expect(p).toEqual([expect.stringMatching(/Amlodipine 5 mg" is not prescribed/)]);
  });

  it("rejects a flag on an in-range value and a flag naming nothing from the visit", () => {
    const p = factCheckSummary(draft({ abnormal_flags: ["TSH 2.1 (high)", "Cholesterol 7.2 (high)"] }), FACTS);
    expect(p[0]).toMatch(/TSH 2.1.*in range/);
    expect(p[1]).toMatch(/Cholesterol.*doesn't name a measurement/);
  });

  it("can't vouch for medications when the caller can't read prescriptions", () => {
    const p = factCheckSummary(draft(), { ...FACTS, prescriptions: null });
    expect(p[0]).toMatch(/no prescription data/);
  });

  it("pre-completion: a missing active prescription or abnormal value is reported; stopped ones are not", () => {
    const p = completenessCheckSummary(
      draft({ medications: [], abnormal_flags: ["Blood pressure 156/98 mmHg (high)"] }),
      FACTS,
    );
    expect(p).toEqual([
      "The prescription for Metformin is missing from medications.",
      "Systolic blood pressure is out of range but is missing from abnormal_flags.",
      "Diastolic blood pressure is out of range but is missing from abnormal_flags.",
      "HbA1c is out of range but is missing from abnormal_flags.",
    ]);
  });
});

describe("lab explainer checks", () => {
  const result = FACTS.labResults[0];
  const ok = {
    test_name: "HbA1c",
    what_it_measures: "HbA1c shows your average blood sugar over two to three months.",
    your_result: "Your result is 9.1 %. The usual range is 4 to 5.6 %.",
    in_range: false,
    explanation: "Your value is above the usual range.",
    next_step: "Please talk to your doctor about this result.",
  };

  it("passes a plain, safe explanation that ends with the doctor", () => {
    expect(checkExplanation(ok, result)).toEqual([]);
  });

  it.each([
    ["This means you have diabetes.", /tells the patient|names a condition/],
    ["Your doctor may diagnose a condition.", /diagnosis/],
    ["You should stop taking your metformin tablets.", /changing medicines/],
    ["Ask about a higher dose.", /doses/],
    ["Treatment usually helps.", /treatment/],
  ])("rejects unsafe text: %s", (text, why) => {
    const p = checkExplanation({ ...ok, explanation: text }, result);
    expect(p.join(" ")).toMatch(why);
  });

  it("checks the facts: range, value and test", () => {
    const p = checkExplanation(
      { ...ok, in_range: true, your_result: "Your result is high.", test_name: "TSH" },
      result,
    );
    expect(p).toHaveLength(3);
  });

  it("requires the next step to point to the doctor", () => {
    expect(checkExplanation({ ...ok, next_step: "Search online for more." }, result)).toEqual([
      "next_step must point the patient to their doctor.",
    ]);
  });

  it("has a reason for every unsafe pattern", () => {
    for (const [re, why] of UNSAFE_PATTERNS) {
      expect(re).toBeInstanceOf(RegExp);
      expect(why.length).toBeGreaterThan(3);
    }
  });
});

describe("output sanitizer", () => {
  it.each([
    ["See ![img](http://x.test/a.png) now", "See now"],
    ["<img src=x onerror=alert(1)> hi", "hi"],
    ["Open [the chart](https://x.test/?q=1)", "Open the chart"],
    ["Go to https://x.test/leak?d=abc now", "Go to now"],
    ["Visit www.x.test today", "Visit today"],
    ["<b>bold</b>", "bold"],
    ["Plain text stays.", "Plain text stays."],
  ])("%s", (input, out) => {
    expect(stripLinksAndImages(input).text).toBe(out);
  });

  it("walks nested values", () => {
    const r = sanitizeDeep({ a: ["https://x.test"], b: { c: "ok" }, d: true });
    expect(r).toEqual({ value: { a: [""], b: { c: "ok" }, d: true }, stripped: 1 });
  });
});

describe("output schema", () => {
  it("accepts a fenced JSON reply and rejects extra keys", () => {
    expect(parseOutput("visit_summary", "```json\n" + JSON.stringify(draft()) + "\n```").ok).toBe(true);
    const extra = parseOutput("visit_summary", JSON.stringify({ ...draft(), patients: [] }));
    expect(extra.ok).toBe(false);
  });
});

describe("inserting a summary into a note", () => {
  it("maps the draft to SOAP sections and keeps the doctor's own text first", () => {
    const sections = summaryToSections(draft({ key_findings: ["BP high."] }));
    expect(sections.plan).toMatch(/Metformin 500 mg: 1 tablet/);
    const merged = mergeSections({ subjective: "My words.", objective: "", assessment: "", plan: "" }, sections);
    expect(merged.subjective).toBe("My words.\n\nFollow-up.");
    expect(merged.objective).toBe("- BP high.");
  });
});
