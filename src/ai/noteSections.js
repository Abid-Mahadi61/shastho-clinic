// Turns an AI visit summary draft into text for the four SOAP sections. Client-safe.
export function summaryToSections(draft) {
  const list = (items) => items.map((x) => `- ${x}`).join("\n");
  const plan = [
    draft.medications.length > 0
      ? `Medications:\n${list(draft.medications.map((m) => `${m.name}: ${m.dose}`))}`
      : "Medications: none on this visit.",
    `Follow-up: ${draft.follow_up}`,
  ].join("\n");
  return {
    subjective: draft.chief_complaint,
    objective: draft.key_findings.length > 0 ? list(draft.key_findings) : "",
    assessment:
      draft.abnormal_flags.length > 0 ? `Abnormal results:\n${list(draft.abnormal_flags)}` : "No abnormal results.",
    plan,
  };
}

/** Adds the draft below what the doctor already wrote; never replaces their text. */
export function mergeSections(current, added) {
  const out = {};
  for (const key of ["subjective", "objective", "assessment", "plan"]) {
    const a = String(current[key] ?? "").trim();
    const b = String(added[key] ?? "").trim();
    out[key] = a && b ? `${a}\n\n${b}` : a || b;
  }
  return out;
}
