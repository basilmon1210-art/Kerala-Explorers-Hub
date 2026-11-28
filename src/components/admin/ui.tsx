/** Shared admin UI primitives — Proton Mail-inspired dark theme. */

export function GlassCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-white/5 bg-[#252525] p-5 shadow-lg backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <GlassCard>
      <p className="text-xs uppercase tracking-wide text-white/40">{label}</p>
      <p className="mt-2 font-display text-3xl font-semibold text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-purple-400/70">{hint}</p>}
    </GlassCard>
  );
}

export function PageTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-semibold text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-white/40">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "green" | "orange" | "red" | "sand";
  children: React.ReactNode;
}) {
  const tones = {
    neutral: "bg-white/5 text-white/60 border border-white/10",
    green: "bg-green-500/10 text-green-400 border border-green-500/20",
    orange: "bg-orange-500/10 text-orange-400 border border-orange-500/20",
    red: "bg-red-500/10 text-red-400 border border-red-500/20",
    sand: "bg-purple-500/10 text-purple-400 border border-purple-500/20",
  } as const;
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export const tableClass = "w-full text-left text-sm";
export const thClass =
  "border-b border-white/5 px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-white/40";
export const tdClass = "border-b border-white/[0.03] px-3 py-2.5 text-white/70";
export const actionBtn =
  "rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-white/60 transition-colors hover:bg-white/5 hover:text-white";
export const dangerBtn =
  "rounded-lg border border-red-500/20 px-2.5 py-1 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/10";
export const inputClass =
  "rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white outline-none placeholder:text-white/30 focus:border-purple-500/50 focus:ring-1 focus:ring-purple-500/50";

/** Labelled form field used by the admin CRUD forms. */
export function Field({
  label,
  name,
  defaultValue,
  type = "text",
  required,
  placeholder,
  textarea,
  step,
  help,
}: {
  label: string;
  name: string;
  defaultValue?: string | number | null;
  type?: string;
  required?: boolean;
  placeholder?: string;
  textarea?: boolean;
  step?: string;
  help?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-white/50">
        {label}
        {required && " *"}
      </span>
      {textarea ? (
        <textarea name={name} rows={3} required={required} defaultValue={defaultValue ?? ""} placeholder={placeholder} className={inputClass} />
      ) : (
        <input name={name} type={type} step={step} required={required} defaultValue={defaultValue ?? ""} placeholder={placeholder} className={inputClass} />
      )}
      {help && <span className="text-xs text-white/40">{help}</span>}
    </label>
  );
}

export function ErrorBanner({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p className="mb-4 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-300">{message}</p>
  );
}

export const primaryBtn =
  "rounded-xl bg-spice px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-spice-dark";
