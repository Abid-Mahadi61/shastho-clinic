import Notice from "./Notice";

// The top-of-form message for a failed server action result.
export default function FormError({ state, testId }) {
  if (!state || state.ok) return null;
  return (
    <Notice tone="danger" testId={testId}>
      {state.error.message}
    </Notice>
  );
}
