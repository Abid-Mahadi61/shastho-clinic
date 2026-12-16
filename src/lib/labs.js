// F8: a result is flagged when it falls outside its reference range.
export function isOutOfRange(value, refLow, refHigh) {
  const v = Number(value);
  return v < Number(refLow) || v > Number(refHigh);
}

export function flagLabel(value, refLow, refHigh) {
  const v = Number(value);
  if (v < Number(refLow)) return "Low";
  if (v > Number(refHigh)) return "High";
  return "Normal";
}
