import { formatDhakaDateTime } from "@/lib/dates";

const SECTIONS = [
  ["subjective", "Subjective"],
  ["objective", "Objective"],
  ["assessment", "Assessment"],
  ["plan", "Plan"],
];

export default function SignedNote({ note }) {
  return (
    <div className="stack" data-testid="notes-signed">
      <span className="chip chip-ok" style={{ alignSelf: "flex-start" }} data-testid="notes-signed-badge">
        Signed by {note.author.name} · {formatDhakaDateTime(note.signedAt)}
      </span>
      {note.aiTraceId && (
        <span className="chip chip-warn" style={{ alignSelf: "flex-start" }} data-testid="notes-ai-drafted-badge">
          AI-drafted, reviewed and signed by the author
        </span>
      )}
      {SECTIONS.map(([key, label]) => (
        <div key={key}>
          <span className="lbl">{label}</span>
          <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }} data-testid={`notes-${key}-text`}>
            {note[key]}
          </p>
        </div>
      ))}
      {note.addenda.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <span className="lbl">Addenda</span>
          {note.addenda.map((a) => (
            <div
              key={a.id}
              className="card"
              style={{ padding: 12, background: "#f8faf9" }}
              data-testid="notes-addendum"
            >
              <div className="muted" data-testid="notes-addendum-meta">
                {a.author.name} · {formatDhakaDateTime(a.createdAt)}
              </div>
              <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{a.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
