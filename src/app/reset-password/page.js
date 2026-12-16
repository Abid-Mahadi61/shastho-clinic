import AuthShell from "@/components/AuthShell";
import ResetPasswordForm from "@/components/ResetPasswordForm";

export const metadata = { title: "Choose a new password · Shastho Clinic (demo)" };

export default async function ResetPasswordPage({ searchParams }) {
  const { token } = await searchParams;
  return (
    <AuthShell title="Choose a new password">
      <ResetPasswordForm token={typeof token === "string" ? token : ""} />
    </AuthShell>
  );
}
