import { z } from "zod";

const text = (max) => z.string().trim().min(1).max(max);

// AI-1 output (docs/PLAN.md). Unknown keys are rejected so the draft stays exactly this shape.
export const visitSummarySchema = z
  .object({
    chief_complaint: text(300),
    key_findings: z.array(text(300)).max(12),
    medications: z.array(z.object({ name: text(120), dose: text(120) }).strict()).max(20),
    abnormal_flags: z.array(text(200)).max(20),
    follow_up: text(400),
  })
  .strict();

// AI-2 output: shown to the patient in this order; next_step always comes last.
export const labExplanationSchema = z
  .object({
    test_name: text(80),
    what_it_measures: text(500),
    your_result: text(200),
    in_range: z.boolean(),
    explanation: text(800),
    next_step: text(300),
  })
  .strict();

export const SCHEMAS = { visit_summary: visitSummarySchema, lab_explainer: labExplanationSchema };

/** The schema as JSON Schema, for the prompt. */
export function schemaForPrompt(feature) {
  return JSON.stringify(z.toJSONSchema(SCHEMAS[feature]));
}

/** Parses the model's reply: the JSON object (a ```json fence is tolerated) checked against the schema. */
export function parseOutput(feature, content) {
  const raw = String(content ?? "").trim();
  const body = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let json;
  try {
    json = JSON.parse(body);
  } catch {
    return { ok: false, problems: ["The reply was not valid JSON. Reply with one JSON object only."] };
  }
  const parsed = SCHEMAS[feature].safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      // Zod quotes unknown keys in its message. The model chose them, so they stay out of the trace.
      problems: parsed.error.issues.map((i) => {
        const message = i.code === "unrecognized_keys" ? "has a field that is not in the schema" : i.message;
        return `${i.path.join(".") || "(root)"}: ${message}`;
      }),
    };
  }
  return { ok: true, value: parsed.data };
}
