"use client";

import { useState } from "react";
import { uploadContentImage, uploadSiteImage } from "@/services/imageService";

/** Folders whose images are committed to GitHub; every other folder keeps using the site image store. */
const GITHUB_KIND = { categories: "category", subcategories: "subcategory", destinations: "destination", gallery: "destination" } as const;

/**
 * Uploads an image to the signed-in staff member's Google Drive (POST /api/uploads,
 * staff-only, validated server-side) and keeps the resulting URL in a hidden input, so it travels
 * with the surrounding server-action form. Also accepts a pasted https URL.
 */
export default function ImageUploader({
  name,
  folder,
  label,
  defaultValue,
  maxEdge = 1600,
}: {
  name: string;
  folder: string;
  label: string;
  defaultValue?: string | null;
  /** Longest side after browser-side compression (use ~640 for card thumbnails). */
  maxEdge?: number;
}) {
  const [url, setUrl] = useState(defaultValue ?? ""); // the SAVED address: the only value the form submits
  const [preview, setPreview] = useState<string | null>(null); // local preview of a file that is still uploading
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pct, setPct] = useState(0);

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-white/50">{label}</span>
      <input type="hidden" name={name} value={url} />
      {(preview || url) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview ?? url} alt="" className="h-28 w-full rounded-lg border border-white/10 object-cover sm:w-56" />
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          className="text-xs text-white/70 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-xs file:text-white"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setBusy(true);
            setError(null);
            setPct(0);
            const local = URL.createObjectURL(file);
            setPreview(local); // instant preview of the chosen file (never submitted: the form only ever gets the saved URL)
            const kind = (GITHUB_KIND as Record<string, "category" | "subcategory" | "destination">)[folder];
            const res = kind ? await uploadContentImage(file, kind, maxEdge, setPct) : await uploadSiteImage(file, folder, setPct);
            setBusy(false);
            setPreview(null);
            URL.revokeObjectURL(local);
            e.target.value = ""; // lets the same file be chosen again to retry
            if (res.error || !res.url) setError(res.error ?? "Upload failed");
            else setUrl(res.url);
          }}
        />
        {url && (
          <button type="button" onClick={() => setUrl("")} className="text-xs text-red-300 hover:underline">
            Remove
          </button>
        )}
        {busy && <span className="text-xs text-white/50">Uploading… {pct}%</span>}
      </div>
      {error && (
        <p className="text-xs text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
