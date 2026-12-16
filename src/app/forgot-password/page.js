import AuthShell from "@/components/AuthShell";
import ForgotPasswordForm from "@/components/ForgotPasswordForm";

export const metadata = { title: "Reset password · Shastho Clinic (demo)" };

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Reset your password">
      <p style={{ margin: 0, fontSize: 14, color: "var(--ink-2)" }}>
        Enter the email you sign in with. We&apos;ll send a link to choose a new password.
      </p>
      <ForgotPasswordForm />
    </AuthShell>
  );
}
