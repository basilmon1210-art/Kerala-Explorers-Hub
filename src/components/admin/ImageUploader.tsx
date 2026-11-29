"use client";

import { useState } from "react";
import { uploadSiteImage } from "@/services/imageService";

/**
 * Uploads an image to Firebase Storage (admin-only path, enforced by
 * storage.rules) and keeps the resulting URL in a hidden input, so it travels
 * with the surrounding server-action form. Also accepts a pasted https URL.
 */
export default function ImageUploader({
  name,
  folder,
  label,
  defaultValue,
}: {
  name: string;
  folder: string;
  label: string;
  defaultValue?: string | null;
}) {
  const [url, setUrl] = useState(defaultValue ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pct, setPct] = useState(0);

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium uppercase tracking-wide text-white/50">{label}</span>
      <input type="hidden" name={name} value={url} />
      {url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="h-28 w-full rounded-lg border border-white/10 object-cover sm:w-56" />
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
            const res = await uploadSiteImage(file, folder, setPct);
            setBusy(false);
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
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
