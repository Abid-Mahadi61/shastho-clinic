import { prisma } from "@/lib/db";
import { formatDhakaDateTime } from "@/lib/dates";

// Shown on every page while a break-glass grant is active, so emergency access is never quiet.
export default async function BreakGlassBanner({ user }) {
  if (!user.breakGlass || user.breakGlass.size === 0) return null;
  const patients = await prisma.patient.findMany({
    where: { id: { in: [...user.breakGlass.keys()] } },
    select: { id: true, firstName: true, lastName: true, mrn: true },
  });
  return (
    <div className="banner-bg" role="status" data-testid="breakglass-banner">
      Break-glass access is active. Every action is flagged in the audit log.
      <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontWeight: 500 }}>
        {patients.map((p) => (
          <li key={p.id} data-testid="breakglass-banner-item">
            <a href={`/patients/${p.id}`}>
              {p.firstName} {p.lastName} ({p.mrn})
            </a>{" "}
            until {formatDhakaDateTime(user.breakGlass.get(p.id))}
          </li>
        ))}
      </ul>
    </div>
  );
}
