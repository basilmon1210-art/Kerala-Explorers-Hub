interface AuthShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

/** Centered dark auth card shared by login / signup / reset pages. */
export default function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-coffee px-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl">
        <p className="text-center font-display text-sm text-sand/80">
          Kerala Explorer Hub
        </p>
        <h1 className="mt-2 text-center font-display text-2xl font-semibold text-white">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-2 text-center text-sm text-white/60">{subtitle}</p>
        )}
        <div className="mt-8">{children}</div>
      </div>
    </div>
  );
}

export const authInput =
  "w-full rounded-xl border border-white/10 bg-white/10 px-4 py-2.5 text-sm text-white outline-none placeholder:text-white/40 focus:border-sand/60";

export const authButton =
  "w-full rounded-xl bg-spice px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-spice-dark";
