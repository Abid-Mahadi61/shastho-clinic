import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { templateLabel } from "@/lib/templates";
import { removeCareTeamPatient } from "@/app/actions/users";
import PageHeader from "@/components/PageHeader";
import UserForm from "@/components/UserForm";
import UserStatusForm from "@/components/UserStatusForm";
import CareTeamForm from "@/components/CareTeamForm";
import Notice from "@/components/Notice";

export const metadata = { title: "Edit user · Shastho Clinic (demo)" };

export default async function EditUserPage({ params, searchParams }) {
  const actor = await requirePermission("users", "manage");
  const { id } = await params;
  const { created } = await searchParams;
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      permissions: true,
      patient: { select: { mrn: true } },
      careTeams: {
        include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true } } },
        orderBy: { patient: { mrn: "asc" } },
        take: 50,
      },
      _count: { select: { careTeams: true } },
    },
  });
  if (!user) notFound();
  const canEdit = can(actor, "users", "edit");
  const departments = await prisma.department.findMany({ orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader
        title={user.name}
        subtitle={`${templateLabel(user.template)} · ${user.email}`}
        testId="users-edit-heading"
      />
      {created && (
        <Notice tone="ok" testId="users-created-message">
          User created. They must change the temporary password at first sign-in.
        </Notice>
      )}
      {can(actor, "users", "delete") && (
        <section className="card">
          <UserStatusForm userId={user.id} isActive={user.isActive} />
        </section>
      )}
      {canEdit ? (
        <UserForm
          key={user.id}
          mode="edit"
          departments={departments}
          initial={{
            id: user.id,
            name: user.name,
            email: user.email,
            departmentId: user.departmentId,
            template: user.template,
            scope: user.scope,
            patientMrn: user.patient?.mrn ?? "",
            permissions: user.permissions.map((p) => p.permission),
          }}
        />
      ) : (
        <Notice tone="info" testId="users-view-only">
          You can view this login but not change it. That needs Edit on Users.
        </Notice>
      )}
      {user.scope !== "OWN" && (
        <section className="card stack" data-testid="careteam-section">
          <span className="lbl">Care team</span>
          <p className="muted" style={{ margin: 0 }}>
            With the Assigned patients scope, this person sees only these patients. {user._count.careTeams} assigned
            {user._count.careTeams > 50 ? "; the first 50 are shown." : "."}
          </p>
          {canEdit && <CareTeamForm userId={user.id} />}
          <ul style={{ margin: 0, paddingLeft: 0, listStyle: "none" }} data-testid="careteam-list">
            {user.careTeams.map((c) => (
              <li
                key={c.patientId}
                className="row"
                style={{ justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--line-2)" }}
                data-testid="careteam-item"
              >
                <span>
                  {c.patient.firstName} {c.patient.lastName} <span className="muted">{c.patient.mrn}</span>
                </span>
                {canEdit && (
                  <form action={removeCareTeamPatient}>
                    <input type="hidden" name="userId" value={user.id} />
                    <input type="hidden" name="patientId" value={c.patientId} />
                    <button className="btn2 btn-sm" type="submit" data-testid="careteam-remove-button">
                      Remove
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
