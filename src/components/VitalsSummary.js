import { VITAL_FIELDS } from "@/lib/vitals";

const IDS = {
  systolic: "systolic",
  diastolic: "diastolic",
  heartRate: "heart-rate",
  temperatureC: "temperature",
  spo2: "spo2",
  weightKg: "weight",
  heightCm: "height",
  bmi: "bmi",
};

export default function VitalsSummary({ vitals }) {
  const items = [...Object.entries(VITAL_FIELDS), ["bmi", { label: "BMI", unit: "kg/m²" }]];
  const abnormal = new Set(vitals.abnormal);
  return (
    <div
      className="grid-form"
      style={{ gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}
      data-testid="vitals-summary"
    >
      {items.map(([key, rule]) => (
        <div key={key} data-testid={`vitals-value-${IDS[key]}`} data-abnormal={abnormal.has(key) ? "true" : "false"}>
          <span className="lbl">{rule.label}</span>
          <div className="row" style={{ gap: 6 }}>
            <strong>
              {String(vitals[key])} {rule.unit}
            </strong>
            {abnormal.has(key) && (
              <span className="chip chip-danger" data-testid="vitals-abnormal-flag">
                Abnormal
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
