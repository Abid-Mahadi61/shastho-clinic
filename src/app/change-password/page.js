import AuthShell from "@/components/AuthShell";
import ChangePasswordForm from "@/components/ChangePasswordForm";
import Notice from "@/components/Notice";
import { requireUser } from "@/lib/guard";

export const metadata = { title: "Change password · Shastho Clinic (demo)" };

export default async function ChangePasswordPage() {
  const user = await requireUser({ allowPasswordChange: true });
  return (
    <AuthShell title="Change your password">
      {user.mustChangePassword && (
        <Notice tone="warn" testId="change-password-required">
          Your account was created with a temporary password. Choose your own before you continue.
        </Notice>
      )}
      <ChangePasswordForm />
    </AuthShell>
  );
}
