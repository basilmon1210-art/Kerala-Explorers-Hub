import type { Metadata } from "next";
import { destinationPhotos } from "@/lib/destination-photo";

export const metadata: Metadata = {
  title: "Destination photo credits",
  description: "Photographers, original images and licences for the Kerala destination guide.",
};

export default function PhotoCreditsPage() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-kerala-green-dark">
        Destinations
      </p>
      <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
        Photo credits
      </h1>
      <p className="mt-4 max-w-2xl text-sm leading-relaxed">
        These photographs come from Wikimedia Commons. Select a title to see the original.
        Each photograph retains its listed licence. We resized and compressed the files
        for the web. Framing varies with screen size.
      </p>
      <ul className="mt-8 divide-y divide-muted-border">
        {Object.entries(destinationPhotos).map(([slug, photo]) => (
          <li key={slug} id={slug} className="grid gap-2 py-5 sm:grid-cols-2 sm:gap-6">
            <div>
              <h2 className="font-display text-lg font-bold">{photo.name}</h2>
              <p className="mt-1 text-sm">{photo.caption}</p>
            </div>
            <div className="min-w-0 break-words text-sm">
              <a className="text-kerala-green-dark underline underline-offset-2" href={photo.source}>
                {photo.title}
              </a>
              <p className="mt-1">
                {photo.author} ·{" "}
                <a className="underline underline-offset-2" href={photo.licenseUrl}>
                  {photo.license}
                </a>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
