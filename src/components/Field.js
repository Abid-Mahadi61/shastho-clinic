// Label, control and error message, wired together for screen readers and tests.
export default function Field({ label, name, error, hint, testId, as = "input", children, id, ...props }) {
  const fieldId = id ?? `f-${name}`;
  const errorId = error ? `${fieldId}-error` : undefined;
  const common = {
    id: fieldId,
    name,
    className: "in",
    "aria-invalid": error ? true : undefined,
    "aria-describedby": errorId,
    "data-testid": testId,
    ...props,
  };
  let control;
  if (as === "select") control = <select {...common}>{children}</select>;
  else if (as === "textarea") control = <textarea {...common} />;
  else control = <input {...common} />;
  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      {control}
      {hint && <span className="field-hint">{hint}</span>}
      {error && (
        <span id={errorId} className="field-error" data-testid={testId ? `${testId}-error` : undefined}>
          {error}
        </span>
      )}
    </div>
  );
}
