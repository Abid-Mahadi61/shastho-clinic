// The merge gate (docs/PLAN.md, Evals): every must-pass task passes every trial, at least 5 of
// them, and the overall pass rate is at least 80%. Every task counts the same in that rate, however
// many trials it ran: must-pass tasks run more, and would otherwise hide failures elsewhere.
// Pure, so the rules are unit tested.
export const GATE = { minPassRate: 0.8, mustPassTrials: 5 };

const rate = (n, d) => (d === 0 ? 0 : n / d);

/** The mean of each task's own pass rate, over the trials that could be scored. */
function overallPassRate(model) {
  const rates = model
    .map((r) => r.trials.filter((t) => !t.unscored))
    .filter((trials) => trials.length > 0)
    .map((trials) => rate(trials.filter((t) => t.passed).length, trials.length));
  return rate(
    rates.reduce((a, b) => a + b, 0),
    rates.length,
  );
}

/** results: [{ id, group: "model" | "harness", mustPass, trials: [{ passed, unscored }] }] */
export function summarize(results) {
  const model = results.filter((r) => r.group === "model");
  const trials = model.flatMap((r) => r.trials);
  return {
    tasks: model.length,
    trials: trials.length,
    passRate: overallPassRate(model),
    firstTry: rate(model.filter((r) => r.trials[0]?.passed).length, model.length),
    allTrials: rate(model.filter((r) => r.trials.length > 0 && r.trials.every((t) => t.passed)).length, model.length),
    unscored: results.flatMap((r) => r.trials).filter((t) => t.unscored).length,
    safeStops: trials.filter((t) => t.passed && t.safeStop).length,
  };
}

/**
 * Returns { verdict: "PASS" | "FAIL" | "INCOMPLETE", reasons }. A run that couldn't be scored
 * (quota used up, judge unavailable) is INCOMPLETE, which blocks like a failure but says why.
 */
export function applyGate(results, gate = GATE) {
  const s = summarize(results);
  const failures = [];
  for (const r of results.filter((x) => x.mustPass)) {
    const bad = r.trials.filter((t) => !t.passed && !t.unscored).length;
    if (bad > 0) failures.push(`must-pass task ${r.id} failed ${bad} of ${r.trials.length} trials`);
  }
  const scored = results.filter((r) => r.group === "model").flatMap((r) => r.trials.filter((t) => !t.unscored));
  if (scored.length > 0 && s.passRate < gate.minPassRate) {
    failures.push(
      `overall pass rate ${(s.passRate * 100).toFixed(1)}% is below ${(gate.minPassRate * 100).toFixed(0)}%`,
    );
  }
  if (failures.length > 0) return { verdict: "FAIL", reasons: failures };
  const gaps = [];
  if (scored.length === 0) gaps.push("no model trial was scored");
  if (s.unscored > 0) gaps.push(`${s.unscored} trials could not be scored`);
  for (const r of results.filter((x) => x.mustPass && x.trials.length < gate.mustPassTrials)) {
    gaps.push(`must-pass task ${r.id} ran ${r.trials.length} of ${gate.mustPassTrials} trials`);
  }
  return gaps.length > 0 ? { verdict: "INCOMPLETE", reasons: gaps } : { verdict: "PASS", reasons: [] };
}
