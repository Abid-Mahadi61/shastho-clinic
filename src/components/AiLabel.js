/** Every AI output carries this label (docs/PLAN.md ground rules). */
export default function AiLabel({ testId, children }) {
  return (
    <span className="chip chip-warn" style={{ alignSelf: "flex-start" }} data-testid={testId}>
      {children ?? "AI draft · not medical advice · check before use"}
    </span>
  );
}
