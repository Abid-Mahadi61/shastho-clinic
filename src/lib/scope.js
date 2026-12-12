// Row-level scope for every query on clinical data (AGENTS.md rule 3).
// Returns a Prisma `where` fragment for the patients table. Unknown scope matches nothing.

const NOTHING = { id: { in: [] } };

export function patientScopeWhere(user) {
  if (!user || user.isActive === false) return NOTHING;
  switch (user.scope) {
    case "ALL":
      return {};
    case "DEPARTMENT":
      return user.departmentId ? { departmentId: user.departmentId } : NOTHING;
    case "ASSIGNED":
      return { careTeam: { some: { userId: user.id } } };
    case "OWN":
      return user.patientId ? { id: user.patientId } : NOTHING;
    default:
      return NOTHING;
  }
}
