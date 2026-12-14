/**
 * The blue verification tick. Pure server markup + CSS (no JS shipped): the explanation shows on hover AND keyboard focus
 * (tap on touch devices focuses the span), so it is accessible everywhere. One look, used for every verified user.
 */
export default function VerifiedTick({ label = "Verified Account", description }: { label?: string; description?: string }) {
  return (
    <span
      tabIndex={0}
      role="img"
      aria-label={`${label}${description ? `: ${description}` : ""}`}
      className="group relative inline-flex h-[1.1em] w-[1.1em] shrink-0 cursor-help items-center justify-center align-[-0.15em] outline-none"
    >
      <svg viewBox="0 0 24 24" className="h-full w-full text-[#1d9bf0]" aria-hidden>
        <path
          fill="currentColor"
          d="M12 1.5l2.6 1.9 3.2-.1 1 3 2.6 1.9-1 3 1 3-2.6 1.9-1 3-3.2-.1L12 22.5l-2.6-1.9-3.2.1-1-3-2.6-1.9 1-3-1-3 2.6-1.9 1-3 3.2.1L12 1.5z"
        />
        <path d="M7.8 12.3l3 3 5.6-6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-1.5 hidden w-52 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-left text-xs font-normal normal-case leading-snug tracking-normal text-white shadow-lg group-hover:block group-focus:block"
      >
        <strong className="block font-semibold">{label}</strong>
        {description || "Verified by the Kerala Explorers Hub team."}
      </span>
    </span>
  );
}
