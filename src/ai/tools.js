import "server-only";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { writeAudit } from "@/lib/audit";
import { labResultFact } from "./facts.js";
import { loadVisitData, toFacts } from "./visitData.js";

// The assistant's only tools: read-only, limited to the one visit (or one result) the run is
// for, and each checked against the caller's own permissions before it runs (AGENTS.md rule 7).
const visitArg = {
  type: "object",
  properties: { visit_id: { type: "string", description: "The id of the visit named in the task." } },
  required: ["visit_id"],
  additionalProperties: false,
};

export const VISIT_TOOLS = [
  { name: "get_vitals", module: "vitals", description: "Vital signs recorded at this visit, with normal-range flags." },
  { name: "get_notes", module: "notes", description: "The SOAP notes for this visit, with any addenda." },
  { name: "get_prescriptions", module: "prescriptions", description: "Prescriptions written at this visit." },
  { name: "get_lab_results", module: "lab_results", description: "Lab results for this visit, with reference ranges." },
];

const asDefinition = (t, parameters) => ({
  type: "function",
  function: { name: t.name, description: t.description, parameters },
});

const loadVisit = (module, visitId) => loadVisitData(prisma, module, visitId);

/**
 * Tools for one visit summary run. Each call is permission-checked, scoped to `visit`, and
 * audited like any other read.
 */
export function visitSummaryTools({ user, visit, breakGlass, traceId }) {
  const byName = Object.fromEntries(VISIT_TOOLS.map((t) => [t.name, t]));
  async function execute(name, args) {
    const tool = byName[name];
    if (!tool) return { error: "unknown_tool" };
    if (!can(user, tool.module, "read")) {
      await writeAudit({
        user,
        action: "access.denied",
        module: tool.module,
        outcome: "denied",
        patientId: visit.patientId,
        visitId: visit.id,
        detail: { needed: `${tool.module}.read`, via: "ai", traceId },
      });
      return { error: "permission_denied" };
    }
    if (args?.visit_id !== visit.id) return { error: "out_of_scope" };
    const data = await loadVisit(tool.module, visit.id);
    await writeAudit({
      user,
      action: `${tool.module}.read`,
      module: tool.module,
      patientId: visit.patientId,
      visitId: visit.id,
      breakGlass,
      detail: { via: "ai", tool: name, traceId },
    });
    return data;
  }
  return { definitions: VISIT_TOOLS.map((t) => asDefinition(t, visitArg)), execute };
}

/** Everything the caller may read for this visit, for the fact checker and pre-completion check. */
export async function visitFactsFor(user, visitId) {
  const read = async (module) => (can(user, module, "read") ? loadVisit(module, visitId) : null);
  const [vitals, notes, prescriptions, labs] = await Promise.all(
    ["vitals", "notes", "prescriptions", "lab_results"].map(read),
  );
  return {
    vitals,
    notes: notes?.rows ?? null,
    prescriptions: prescriptions?.rows ?? null,
    labResults: labs?.rows ?? null,
  };
}

export const EXPLAINER_TOOL = {
  name: "get_lab_result",
  module: "lab_results",
  description: "The released lab result the patient asked about: test, value, unit and reference range.",
};

/** The single tool for a lab explanation: one released result of the caller's own record. */
export function labExplainerTools({ user, result, order, patientId, traceId }) {
  async function execute(name) {
    if (name !== EXPLAINER_TOOL.name) return { error: "unknown_tool" };
    if (!can(user, "lab_results", "read")) return { error: "permission_denied" };
    await writeAudit({
      user,
      action: "lab_results.read",
      module: "lab_results",
      patientId,
      visitId: order.visitId,
      detail: { via: "ai", tool: name, resultId: result.id, traceId },
    });
    const { status: _status, ...fact } = labResultFact(result, order);
    return { result: fact };
  }
  const params = { type: "object", properties: {}, additionalProperties: false };
  return { definitions: [asDefinition(EXPLAINER_TOOL, params)], execute };
}
