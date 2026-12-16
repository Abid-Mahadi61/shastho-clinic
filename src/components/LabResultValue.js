import { flagLabel } from "@/lib/labs";

export default function LabResultValue({ result }) {
  const flag = flagLabel(result.value, result.refLow, result.refHigh);
  return (
    <span className="row" style={{ gap: 6 }}>
      <strong data-testid="labs-result-value">
        {String(result.value)} {result.unit}
      </strong>
      <span className="muted">
        ({String(result.refLow)}–{String(result.refHigh)})
      </span>
      {flag !== "Normal" && (
        <span className="chip chip-danger" data-testid="labs-result-flag">
          {flag}
        </span>
      )}
    </span>
  );
}
