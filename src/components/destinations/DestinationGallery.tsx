"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import type { DestinationGalleryItem } from "@/types/entities";

interface DestinationGalleryProps {
  images: DestinationGalleryItem[];
  destinationName: string;
}

export default function DestinationGallery({
  images,
  destinationName,
}: DestinationGalleryProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedIndex(null);
      }
    };
    if (selectedIndex !== null) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedIndex]);

  if (!images || images.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="font-display text-xl font-bold text-kerala-green">Photo Gallery</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {images.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSelectedIndex(idx)}
            className="group relative aspect-[4/3] overflow-hidden rounded-2xl bg-coffee focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kerala-green"
          >
            <Image
              src={item.image_url}
              alt={item.caption ?? `${destinationName} photo ${idx + 1}`}
              fill
              loading="lazy"
              sizes="(min-width: 768px) 22vw, 45vw"
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-black/20 opacity-0 transition-opacity group-hover:opacity-100" />
          </button>
        ))}
      </div>

      {/* Lightbox Modal */}
      {selectedIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image gallery lightbox"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm animate-fade-in"
          onClick={() => setSelectedIndex(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-black p-2 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close lightbox"
              onClick={() => setSelectedIndex(null)}
              className="absolute right-4 top-4 z-10 rounded-full bg-black/60 px-3 py-1 text-sm font-bold text-white hover:bg-black"
            >
              ✕ Esc
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={images[selectedIndex].image_url}
              alt={images[selectedIndex].caption ?? destinationName}
              className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain mx-auto"
            />
            {images[selectedIndex].caption && (
              <p className="mt-2 text-center text-sm text-sand">
                {images[selectedIndex].caption}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
