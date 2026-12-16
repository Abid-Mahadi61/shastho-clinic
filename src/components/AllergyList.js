export default function AllergyList({ allergies }) {
  if (allergies.length === 0) {
    return (
      <p className="muted" style={{ margin: 0 }} data-testid="allergies-none">
        No known allergies recorded.
      </p>
    );
  }
  return (
    <ul style={{ margin: 0, paddingLeft: 18 }} data-testid="allergies-list">
      {allergies.map((a) => (
        <li key={a.id} data-testid="allergies-item">
          <strong>{a.substance}</strong> · {a.reaction} <span className="chip chip-danger">{a.severity}</span>
        </li>
      ))}
    </ul>
  );
}
