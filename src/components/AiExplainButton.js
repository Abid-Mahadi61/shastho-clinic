"use client";

import { useState } from "react";
import { explainResult } from "@/app/actions/ai";
import AiLabel from "./AiLabel";

/** AI-2: a plain-language explanation of one released result, for the patient. */
export default function AiExplainButton({ resultId }) {
  const [state, setState] = useState({ busy: false, error: "", text: null, open: false });

  async function run() {
    if (state.text) return setState((s) => ({ ...s, open: !s.open }));
    setState({ busy: true, error: "", text: null, open: true });
    const fd = new FormData();
    fd.set("resultId", resultId);
    const res = await explainResult(null, fd);
    if (!res.ok) return setState({ busy: false, error: res.error.message, text: null, open: true });
    setState({ busy: false, error: "", text: res.data.explanation, open: true });
  }

  const e = state.text;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <button
        className="btn2 btn-sm"
        type="button"
        onClick={run}
        disabled={state.busy}
        aria-expanded={state.open}
        style={{ alignSelf: "flex-start" }}
        data-testid="ai-explain-button"
      >
        {state.busy ? "Explaining…" : e && state.open ? "Hide explanation" : "Explain this"}
      </button>
      {state.open && state.error && (
        <div className="notice notice-danger" role="alert" data-testid="ai-explain-error">
          {state.error}
        </div>
      )}
      {state.open && e && (
        <div className="card stack" style={{ padding: 12, background: "#f8faf9" }} data-testid="ai-explain-panel">
          <AiLabel testId="ai-explain-label">AI explanation · not medical advice</AiLabel>
          <p style={{ margin: 0 }} data-testid="ai-explain-measures">
            {e.what_it_measures}
          </p>
          <p style={{ margin: 0 }} data-testid="ai-explain-result">
            {e.your_result}
          </p>
          <p style={{ margin: 0 }} data-testid="ai-explain-text">
            {e.explanation}
          </p>
          <p style={{ margin: 0, fontWeight: 600 }} data-testid="ai-explain-next-step">
            {e.next_step}
          </p>
        </div>
      )}
    </div>
  );
}
