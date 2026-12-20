"use client";

import { useState } from "react";
import { draftSummary } from "@/app/actions/ai";
import { useAiDraft } from "./AiDraftContext";
import AiLabel from "./AiLabel";

/** AI-1: drafts a visit summary for the doctor to review. Nothing is saved until they insert and save it. */
export default function AiSummaryPanel({ visitId, canInsert }) {
  const { setPending } = useAiDraft();
  const [state, setState] = useState({ busy: false, error: "", draft: null, traceId: "", inserted: false });

  async function run() {
    setState({ busy: true, error: "", draft: null, traceId: "", inserted: false });
    const fd = new FormData();
    fd.set("visitId", visitId);
    const res = await draftSummary(null, fd);
    if (!res.ok) return setState({ busy: false, error: res.error.message, draft: null, traceId: "", inserted: false });
    setState({ busy: false, error: "", draft: res.data.draft, traceId: res.data.traceId, inserted: false });
  }

  function insert() {
    setPending({ traceId: state.traceId, draft: state.draft, at: Date.now() });
    setState((s) => ({ ...s, inserted: true }));
  }

  const d = state.draft;
  return (
    <section className="card stack" data-testid="ai-summary-section">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="lbl">AI visit summary</span>
        <button className="btn2" type="button" onClick={run} disabled={state.busy} data-testid="ai-summary-button">
          {state.busy ? "Drafting…" : d ? "Draft again" : "Draft summary"}
        </button>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        The assistant reads this visit only, with your permissions. Check every line before you use it.
      </p>
      {state.error && (
        <div className="notice notice-danger" role="alert" data-testid="ai-summary-error">
          {state.error}
        </div>
      )}
      {d && (
        <div className="stack" data-testid="ai-summary-draft" data-trace-id={state.traceId}>
          <AiLabel testId="ai-summary-label" />
          <div>
            <span className="lbl">Chief complaint</span>
            <p style={{ margin: "4px 0 0" }} data-testid="ai-summary-complaint">
              {d.chief_complaint}
            </p>
          </div>
          <SummaryList label="Key findings" items={d.key_findings} testId="ai-summary-finding" />
          <SummaryList
            label="Medications"
            items={d.medications.map((m) => `${m.name}: ${m.dose}`)}
            testId="ai-summary-medication"
            empty="None on this visit."
          />
          <SummaryList label="Abnormal flags" items={d.abnormal_flags} testId="ai-summary-flag" empty="None." />
          <div>
            <span className="lbl">Follow-up</span>
            <p style={{ margin: "4px 0 0" }} data-testid="ai-summary-followup">
              {d.follow_up}
            </p>
          </div>
          {canInsert ? (
            <div className="row">
              <button className="btn" type="button" onClick={insert} data-testid="ai-summary-insert-button">
                Insert into my note
              </button>
              {state.inserted && (
                <span className="muted" role="status" data-testid="ai-summary-inserted">
                  Added to your draft note. Edit it before you sign.
                </span>
              )}
            </div>
          ) : (
            <span className="muted" data-testid="ai-summary-no-editor">
              Your note for this visit is signed. Add anything you need as an addendum.
            </span>
          )}
        </div>
      )}
    </section>
  );
}

function SummaryList({ label, items, testId, empty = "None recorded." }) {
  return (
    <div>
      <span className="lbl">{label}</span>
      {items.length === 0 ? (
        <p className="muted" style={{ margin: "4px 0 0" }}>
          {empty}
        </p>
      ) : (
        <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
          {items.map((x, i) => (
            <li key={i} data-testid={testId}>
              {x}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
