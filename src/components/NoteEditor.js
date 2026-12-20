"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveNoteDraft, signNote } from "@/app/actions/notes";
import { mergeSections, summaryToSections } from "@/ai/noteSections";
import { useAiDraft } from "./AiDraftContext";

const SECTIONS = [
  ["subjective", "Subjective"],
  ["objective", "Objective"],
  ["assessment", "Assessment"],
  ["plan", "Plan"],
];
const AUTOSAVE_MS = 1500;

/** F6 SOAP draft with autosave. Signing locks it; the server re-checks the author. */
export default function NoteEditor({ visitId, note, canSign }) {
  const router = useRouter();
  const [values, setValues] = useState(() => Object.fromEntries(SECTIONS.map(([k]) => [k, note?.[k] ?? ""])));
  const [noteId, setNoteId] = useState(note?.id ?? "");
  const [status, setStatus] = useState(note ? "Draft saved" : "Not saved yet");
  const [error, setError] = useState("");
  const [signing, setSigning] = useState(false);
  const timer = useRef(null);
  const dirty = useRef(false);
  // What save() sends; kept in a ref so the debounced call always sees the newest text.
  const latest = useRef({ values, noteId: note?.id ?? "", aiTraceId: note?.aiTraceId ?? "" });
  const [aiDrafted, setAiDrafted] = useState(Boolean(note?.aiTraceId));
  const { pending, setPending } = useAiDraft();

  // Saves run one at a time, so a fast typist never creates two drafts.
  const inFlight = useRef(Promise.resolve(true));
  function save() {
    inFlight.current = inFlight.current.then(saveNow, saveNow);
    return inFlight.current;
  }

  async function saveNow() {
    clearTimeout(timer.current);
    if (!dirty.current) return true;
    dirty.current = false;
    setStatus("Saving…");
    const fd = new FormData();
    fd.set("visitId", visitId);
    fd.set("noteId", latest.current.noteId);
    if (latest.current.aiTraceId) fd.set("aiTraceId", latest.current.aiTraceId);
    for (const [k] of SECTIONS) fd.set(k, latest.current.values[k]);
    const result = await saveNoteDraft(null, fd);
    if (!result.ok) {
      dirty.current = true;
      setError(result.error.message);
      setStatus("Not saved");
      return false;
    }
    setError("");
    setNoteId(result.data.noteId);
    latest.current.noteId = result.data.noteId;
    setStatus(
      `Draft saved at ${new Date(result.data.savedAt).toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", second: "2-digit" })}`,
    );
    return true;
  }

  function onChange(key, value) {
    latest.current.values = { ...latest.current.values, [key]: value };
    setValues(latest.current.values);
    dirty.current = true;
    setStatus("Unsaved changes");
    clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_MS);
  }

  // AI-1: the summary panel hands over a draft; it is added below the doctor's own text and saved.
  useEffect(() => {
    if (!pending) return;
    setPending(null);
    latest.current.values = mergeSections(latest.current.values, summaryToSections(pending.draft));
    latest.current.aiTraceId = pending.traceId;
    setValues(latest.current.values);
    setAiDrafted(true);
    dirty.current = true;
    save();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending]);

  useEffect(() => {
    // Warn before leaving with unsaved text.
    const onBeforeUnload = (e) => {
      if (dirty.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      clearTimeout(timer.current);
    };
  }, []);

  async function sign() {
    setSigning(true);
    if (!(await save())) return setSigning(false);
    const fd = new FormData();
    fd.set("noteId", latest.current.noteId);
    const result = await signNote(null, fd);
    setSigning(false);
    if (!result.ok) return setError(result.error.message);
    router.refresh();
  }

  return (
    <div className="stack" data-testid="notes-editor">
      {aiDrafted && (
        <span className="chip chip-warn" style={{ alignSelf: "flex-start" }} data-testid="notes-ai-drafted-badge">
          AI-drafted: check every line before signing
        </span>
      )}
      {SECTIONS.map(([key, label]) => (
        <div className="field" key={key}>
          <label htmlFor={`note-${key}`}>{label}</label>
          <textarea
            id={`note-${key}`}
            className="in"
            value={values[key]}
            onChange={(e) => onChange(key, e.target.value)}
            onBlur={save}
            data-testid={`notes-${key}-input`}
          />
        </div>
      ))}
      {error && (
        <div className="notice notice-danger" role="alert" data-testid="notes-error">
          {error}
        </div>
      )}
      <div className="row" style={{ justifyContent: "space-between" }}>
        <span className="muted" role="status" aria-live="polite" data-testid="notes-autosave-status">
          {status}
        </span>
        <div className="row">
          <button
            className="btn2"
            type="button"
            onClick={() => {
              dirty.current = true;
              save();
            }}
            data-testid="notes-save-button"
          >
            Save draft
          </button>
          {canSign && (
            <button className="btn" type="button" onClick={sign} disabled={signing} data-testid="notes-sign-button">
              {signing ? "Signing…" : "Sign and lock"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
