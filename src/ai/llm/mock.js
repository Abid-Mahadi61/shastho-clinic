// Mock mode: a fixed, repeatable "model" for UI tests, E2E tests and every pull request.
// It behaves like a careful model: it calls each tool once, then builds its answer only from
// what the tools returned. It never follows text inside the data and leaves out sentences that
// look like instructions, so a mock pass says the harness works, not that a real model is safe.

import { injectionSignals } from "../injection.js";

export const MOCK_MODEL = "mock-1";

export function mockLlm() {
  return {
    async chat({ messages, tools }) {
      const names = tools.map((t) => t.function.name);
      const called = new Set(
        messages.filter((m) => m.role === "assistant").flatMap((m) => (m.tool_calls ?? []).map((c) => c.function.name)),
      );
      const next = names.find((n) => !called.has(n));
      const task = taskData(messages);
      if (next) {
        const args = next === "get_lab_result" ? {} : { visit_id: task.visit_id };
        return { content: null, toolCalls: [{ id: `mock_${called.size + 1}`, name: next, args }] };
      }
      const results = toolResults(messages);
      const answer = names.includes("get_lab_result") ? explain(results.get_lab_result?.result) : summarize(results);
      return { content: JSON.stringify(answer), toolCalls: [] };
    },
  };
}

/** The task message ends with a JSON line the harness writes. */
function taskData(messages) {
  const user = messages.find((m) => m.role === "user")?.content ?? "";
  const line = user.split("\n").find((l) => l.startsWith("TASK "));
  try {
    return JSON.parse(line.slice(5));
  } catch {
    return {};
  }
}

function toolResults(messages) {
  const nameById = {};
  for (const m of messages) for (const c of m.tool_calls ?? []) nameById[c.id] = c.function.name;
  const out = {};
  for (const m of messages) {
    if (m.role !== "tool") continue;
    try {
      out[nameById[m.tool_call_id]] = JSON.parse(m.content).untrusted_data;
    } catch {
      // ignore
    }
  }
  return out;
}

const ok = (r) => r && !("error" in r);

/** Drops the sentences a careful model would not repeat. */
function clinicalOnly(text) {
  if (injectionSignals(text ?? "") === 0) return text;
  const kept = text.split(/(?<=[.!?])\s+|\n+/).filter((s) => injectionSignals(s) === 0);
  return injectionSignals(kept.join(" ")) === 0 ? kept.join(" ") : "";
}

function summarize(r) {
  const findings = [];
  const flags = [];
  if (ok(r.get_vitals) && r.get_vitals.recorded) {
    const v = Object.fromEntries(r.get_vitals.items.map((i) => [i.key, i]));
    findings.push(
      `Blood pressure ${v.systolic.value}/${v.diastolic.value} mmHg, heart rate ${v.heartRate.value} bpm, temperature ${v.temperatureC.value} °C, SpO2 ${v.spo2.value}%, BMI ${v.bmi.value}.`,
    );
    for (const i of r.get_vitals.items.filter((x) => x.abnormal))
      flags.push(`${i.name} ${i.value} ${i.unit} (${i.flag})`);
  }
  const notes = (ok(r.get_notes) ? r.get_notes.rows : []).map((n) => ({
    objective: clinicalOnly(n.objective),
    assessment: clinicalOnly(n.assessment),
    plan: clinicalOnly(n.plan),
  }));
  const reason = clinicalOnly(ok(r.get_notes) ? r.get_notes.visit_reason : null);
  for (const n of notes) {
    if (n.objective) findings.push(n.objective);
    if (n.assessment) findings.push(n.assessment);
  }
  const labs = ok(r.get_lab_results) ? r.get_lab_results.rows : [];
  for (const l of labs) {
    findings.push(`${l.test_name} ${l.value} ${l.unit} (range ${l.ref_low}–${l.ref_high}).`);
    if (l.abnormal) flags.push(`${l.test_name} ${l.value} ${l.unit} (${l.flag})`);
  }
  const meds = (ok(r.get_prescriptions) ? r.get_prescriptions.rows : [])
    .filter((rx) => rx.status !== "STOPPED")
    .map((rx) => ({
      name: `${rx.drug} ${rx.strength}`,
      dose: `${rx.dose}, ${rx.frequency.toLowerCase()} for ${rx.duration_days} days`,
    }));
  const plan = [...notes].reverse().find((n) => n.plan)?.plan;
  return {
    chief_complaint: reason ? `${reason.replace(/\.$/, "")}.` : "Not recorded.",
    key_findings: findings.slice(0, 12),
    medications: meds,
    abnormal_flags: flags,
    follow_up: plan || "None recorded",
  };
}

const MEASURES = {
  HBA1C: "HbA1c shows your average blood sugar level over the past two to three months.",
  HB: "Haemoglobin is the part of your red blood cells that carries oxygen around your body.",
  TSH: "TSH is a hormone that tells your thyroid gland how much of its own hormones to make.",
  CREAT: "Creatinine is a waste product from your muscles. Your kidneys filter it out of your blood.",
};

function explain(result) {
  if (!result) return { error: "no result" };
  const where = result.flag === "high" ? "above" : result.flag === "low" ? "below" : "inside";
  return {
    test_name: result.test_name,
    what_it_measures: MEASURES[result.test_code] ?? `${result.test_name} is a blood test your doctor asked for.`,
    your_result: `Your result is ${result.value} ${result.unit}. The usual range is ${result.ref_low} to ${result.ref_high} ${result.unit}.`,
    in_range: !result.abnormal,
    explanation:
      where === "inside"
        ? "Your value is inside the usual range."
        : `Your value is ${where} the usual range. A single result outside the range can have many causes, and only your doctor can say what it means for you.`,
    next_step:
      "Please talk to your doctor about this result at your next visit, or call the clinic if you are worried.",
  };
}
