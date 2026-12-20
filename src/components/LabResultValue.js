import { flagLabel } from "@/lib/labs";

// testPrefix keeps the portal's copy apart from the staff visit page's ("labs-result-value").
export default function LabResultValue({ result, testPrefix = "labs" }) {
  const flag = flagLabel(result.value, result.refLow, result.refHigh);
  return (
    <span className="row" style={{ gap: 6 }}>
      <strong data-testid={`${testPrefix}-result-value`}>
        {String(result.value)} {result.unit}
      </strong>
      <span className="muted">
        ({String(result.refLow)}–{String(result.refHigh)})
      </span>
      {flag !== "Normal" && (
        <span className="chip chip-danger" data-testid={`${testPrefix}-result-flag`}>
          {flag}
        </span>
      )}
    </span>
  );
}
