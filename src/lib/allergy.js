// F7: does any recorded allergy match this drug by name or allergy group?
function norm(s) {
  return String(s ?? "")
    .trim()
    .toLowerCase();
}

export function matchingAllergies(drug, allergies) {
  const names = [drug.name, ...(drug.allergyGroups ?? [])].map(norm).filter(Boolean);
  return (allergies ?? []).filter((a) => {
    const substance = norm(a.substance);
    if (!substance) return false;
    return names.some((n) => n === substance || n.includes(substance) || substance.includes(n));
  });
}
