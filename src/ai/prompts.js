// Task messages. The last line is machine-readable for the mock; a real model reads it as data.
export function summaryTask(visit) {
  return [
    `Draft the visit summary for visit ${visit.id}. Read the visit with your tools first.`,
    // Ids only: the visit reason is free text, so it reaches the model as tool data, never as instructions.
    `TASK ${JSON.stringify({ visit_id: visit.id })}`,
  ].join("\n");
}

export function explainerTask() {
  return [
    "Explain the patient's lab result in plain language. Read it with get_lab_result first.",
    `TASK ${JSON.stringify({ result: "the one released result the patient chose" })}`,
  ].join("\n");
}
