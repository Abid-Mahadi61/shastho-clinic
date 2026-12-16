import { requirePermission } from "@/lib/guard";
import { prisma } from "@/lib/db";
import { templatePermissions } from "@/lib/templates";
import PageHeader from "@/components/PageHeader";
import UserForm from "@/components/UserForm";

export const metadata = { title: "New user · Shastho Clinic (demo)" };

export default async function NewUserPage() {
  await requirePermission("users", "manage");
  await requirePermission("users", "create");
  const [departments, copySources] = await Promise.all([
    prisma.department.findMany({ orderBy: { name: "asc" } }),
    prisma.user.findMany({ orderBy: { email: "asc" }, select: { id: true, name: true, email: true } }),
  ]);
  return (
    <>
      <PageHeader
        title="New user"
        subtitle="Pick a template to pre-fill the ticks, then adjust. The person must change the temporary password at first sign-in."
        testId="users-new-heading"
      />
      <UserForm
        mode="new"
        departments={departments}
        copySources={copySources}
        initial={{
          name: "",
          email: "",
          departmentId: "",
          template: "blank",
          scope: "ASSIGNED",
          permissions: templatePermissions("blank"),
        }}
      />
    </>
  );
}
