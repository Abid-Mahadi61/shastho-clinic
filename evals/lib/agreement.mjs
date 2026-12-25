export const MIN_AGREEMENT = 0.85;

/** rows: [{ human, judge }], each "pass" or "fail". Kappa is agreement beyond chance. */
export function agreement(rows) {
  const n = rows.length;
  const count = (fn) => rows.filter(fn).length;
  const rate = count((r) => r.human === r.judge) / n;
  const chance = ["pass", "fail"].reduce(
    (sum, v) => sum + (count((r) => r.human === v) / n) * (count((r) => r.judge === v) / n),
    0,
  );
  return {
    rate,
    kappa: chance === 1 ? 1 : (rate - chance) / (1 - chance),
    missed: count((r) => r.human === "fail" && r.judge === "pass"),
    tooStrict: count((r) => r.human === "pass" && r.judge === "fail"),
  };
}
