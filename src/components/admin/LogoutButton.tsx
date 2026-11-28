"use client";

export default function LogoutButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        const { signOutEverywhere } = await import("@/components/auth/AuthForms");
        await signOutEverywhere();
      }}
    >
      Logout
    </button>
  );
}
