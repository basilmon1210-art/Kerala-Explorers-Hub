import library from "./destination-photos.json" with { type: "json" };

export type DestinationPhoto = {
  name: string;
  src: string;
  caption: string;
  position: string;
  title: string;
  author: string;
  source: string;
  license: string;
  licenseUrl: string;
};

// Resolve by the public slug already present in both Firestore projections.
// Never mutate an uploaded image, the cached record, or its document ID.
export function destinationPhoto(slug: string, uploaded?: string | null): DestinationPhoto | null {
  if (uploaded || !Object.hasOwn(library, slug)) return null;
  return library[slug as keyof typeof library];
}

export const destinationPhotos: Readonly<Record<string, DestinationPhoto>> = library;
