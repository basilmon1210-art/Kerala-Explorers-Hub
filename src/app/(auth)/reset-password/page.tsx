import type { Metadata } from "next";
import AuthShell from "@/components/auth/AuthShell";
import { ResetPasswordForm } from "@/components/auth/AuthForms";

export const metadata: Metadata = { title: "Set New Password" };

interface PageProps {
  searchParams: Promise<{ oobCode?: string }>;
}

export default async function ResetPasswordPage({ searchParams }: PageProps) {
  const { oobCode } = await searchParams;
  return (
    <AuthShell title="Set a new password">
      <ResetPasswordForm oobCode={oobCode} />
    </AuthShell>
  );
}
