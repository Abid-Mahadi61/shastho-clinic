// Turns database rows into the plain facts the AI tools return and the sensors check against.
// Pure: no database access here, so the sensors and the mock can be unit tested.
import { VITAL_FIELDS, BMI_NORMAL } from "../lib/vitals.js";
import { flagLabel } from "../lib/labs.js";

const VITAL_NAMES = {
  systolic: "Systolic blood pressure",
  diastolic: "Diastolic blood pressure",
  heartRate: "Heart rate",
  temperatureC: "Temperature",
  spo2: "Oxygen saturation (SpO2)",
  weightKg: "Weight",
  heightCm: "Height",
};

const num = (v) => Number(String(v));

export function vitalsFacts(row) {
  if (!row) return { recorded: false, items: [] };
  const items = Object.entries(VITAL_FIELDS).map(([key, rule]) => {
    const value = num(row[key]);
    const flag = rule.normal ? (value < rule.normal[0] ? "low" : value > rule.normal[1] ? "high" : "normal") : null;
    return { key, name: VITAL_NAMES[key], value, unit: rule.unit, abnormal: row.abnormal.includes(key), flag };
  });
  const bmi = num(row.bmi);
  items.push({
    key: "bmi",
    name: "BMI",
    value: bmi,
    unit: "kg/m²",
    abnormal: row.abnormal.includes("bmi"),
    flag: bmi < BMI_NORMAL[0] ? "low" : bmi > BMI_NORMAL[1] ? "high" : "normal",
  });
  return { recorded: true, items };
}

export function notesFacts(rows) {
  return rows.map((n) => ({
    status: n.status.toLowerCase(),
    subjective: n.subjective,
    objective: n.objective,
    assessment: n.assessment,
    plan: n.plan,
    addenda: (n.addenda ?? []).map((a) => a.text),
  }));
}

export function prescriptionFacts(rows) {
  return rows.map((rx) => ({
    drug: rx.drug.name,
    strength: rx.drug.strength,
    dose: rx.dose,
    frequency: rx.frequency,
    duration_days: rx.durationDays,
    instructions: rx.instructions,
    status: rx.status,
  }));
}

/** Lab orders with results. Cancelled and waiting orders carry no value. */
export function labFacts(orders) {
  return orders.filter((o) => o.result).map((o) => labResultFact(o.result, o));
}

export function labResultFact(result, order) {
  const flag = flagLabel(result.value, result.refLow, result.refHigh).toLowerCase();
  return {
    test_code: order.testCode,
    test_name: order.testName,
    value: num(result.value),
    unit: result.unit,
    ref_low: num(result.refLow),
    ref_high: num(result.refHigh),
    abnormal: flag !== "normal",
    flag,
    status: result.status.toLowerCase(),
  };
}
