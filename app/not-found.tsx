import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-4 py-20 text-center animate-fade-in">
      <span className="font-display text-7xl font-extrabold text-spice">404</span>
      <h1 className="mt-4 font-display text-3xl font-bold text-kerala-green sm:text-4xl">
        Lost in the backwaters?
      </h1>
      <p className="mt-3 text-sm text-ink-soft sm:text-base">
        The destination or page you are looking for does not exist or has moved.
      </p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="rounded-full bg-kerala-green px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-kerala-green-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kerala-green"
        >
          Back to Shore
        </Link>
        <Link
          href="/destinations"
          className="rounded-full bg-sand-light px-6 py-2.5 text-sm font-semibold text-kerala-green transition-colors hover:bg-sand"
        >
          Browse Destinations
        </Link>
        <Link
          href="/districts"
          className="rounded-full bg-sand-light px-6 py-2.5 text-sm font-semibold text-kerala-green transition-colors hover:bg-sand"
        >
          Explore Districts
        </Link>
      </div>
    </div>
  );
}

