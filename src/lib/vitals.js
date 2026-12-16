// F5: physically possible ranges reject a value; normal ranges only flag it.
export const VITAL_FIELDS = {
  systolic: { label: "Systolic BP", unit: "mmHg", possible: [50, 300], normal: [90, 139], integer: true },
  diastolic: { label: "Diastolic BP", unit: "mmHg", possible: [20, 200], normal: [60, 89], integer: true },
  heartRate: { label: "Heart rate", unit: "bpm", possible: [20, 250], normal: [60, 100], integer: true },
  temperatureC: { label: "Temperature", unit: "°C", possible: [30, 45], normal: [36.1, 37.5] },
  spo2: { label: "SpO2", unit: "%", possible: [50, 100], normal: [95, 100], integer: true },
  weightKg: { label: "Weight", unit: "kg", possible: [0.5, 350] },
  heightCm: { label: "Height", unit: "cm", possible: [30, 250] },
};

export const BMI_NORMAL = [18.5, 24.9];

export function calcBmi(weightKg, heightCm) {
  const m = heightCm / 100;
  return Math.round((weightKg / (m * m)) * 10) / 10;
}

/** Returns { values, errors, abnormal }. errors is empty when every value is possible. */
export function checkVitals(input) {
  const values = {};
  const errors = {};
  for (const [key, rule] of Object.entries(VITAL_FIELDS)) {
    const raw = input?.[key];
    const n = typeof raw === "number" ? raw : Number(String(raw ?? "").trim());
    if (raw === undefined || raw === null || String(raw).trim() === "" || !Number.isFinite(n)) {
      errors[key] = `Enter ${rule.label.toLowerCase()}.`;
      continue;
    }
    if (rule.integer && !Number.isInteger(n)) {
      errors[key] = `${rule.label} must be a whole number.`;
      continue;
    }
    if (n < rule.possible[0] || n > rule.possible[1]) {
      errors[key] = `${rule.label} must be between ${rule.possible[0]} and ${rule.possible[1]} ${rule.unit}.`;
      continue;
    }
    values[key] = n;
  }
  if (!errors.systolic && !errors.diastolic && values.diastolic >= values.systolic) {
    errors.diastolic = "Diastolic must be lower than systolic.";
  }
  if (Object.keys(errors).length > 0) return { values, errors, abnormal: [] };
  values.bmi = calcBmi(values.weightKg, values.heightCm);
  const abnormal = [];
  for (const [key, rule] of Object.entries(VITAL_FIELDS)) {
    if (rule.normal && (values[key] < rule.normal[0] || values[key] > rule.normal[1])) abnormal.push(key);
  }
  if (values.bmi < BMI_NORMAL[0] || values.bmi > BMI_NORMAL[1]) abnormal.push("bmi");
  return { values, errors, abnormal };
}

/** Vitals are tied to a visit: they can be recorded while the patient is in clinic, never after. */
export function vitalsEditable(visitStatus) {
  return visitStatus === "CHECKED_IN" || visitStatus === "IN_CONSULTATION";
}
