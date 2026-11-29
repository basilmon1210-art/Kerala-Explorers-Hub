"use client";

import { useEffect, useMemo, useState } from "react";
import { hasSessionHint } from "@/lib/auth/hint";
import { uploadAvatar } from "@/services/imageService";

/** Shown on a profile page only to the profile's owner (the server confirms who is signed in). */
export default function OwnAvatarUpload({ profileId, current }: { profileId: string; current: string | null }) {
  const [mine, setMine] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState(current);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => {
    if (!hasSessionHint()) return;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { user: { id: string } | null }) => setMine(d.user?.id === profileId))
      .catch(() => {});
  }, [profileId]);

  async function save() {
    if (!file) return;
    setMsg(null);
    setPct(0);
    const up = await uploadAvatar(file, setPct);
    if (!up.url) {
      setPct(null);
      return setMsg({ ok: false, text: up.error ?? "Upload failed" });
    }
    const res = await fetch("/api/profile/avatar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: up.url }) });
    setPct(null);
    if (!res.ok) return setMsg({ ok: false, text: ((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Could not save your photo." });
    setSaved(up.url);
    setFile(null);
    setMsg({ ok: true, text: "Profile photo updated." });
  }

  if (!mine) return null;
  const shown = preview ?? saved;
  return (
    <div className="mt-4 flex flex-col items-center gap-2">
      {shown && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shown} alt="Your profile photo" className="h-24 w-24 rounded-full object-cover" />
      )}
      <label className="cursor-pointer rounded-full border border-muted-border px-4 py-1.5 text-sm text-ink hover:bg-sand-light/50">
        {saved || file ? "Replace photo" : "Add a profile photo"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          disabled={pct !== null}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setMsg({ ok: false, text: "Only JPEG, PNG and WebP images are allowed." });
            if (f.size > 5 * 1024 * 1024) return setMsg({ ok: false, text: "Image size must be less than 5MB." });
            setMsg(null);
            setFile(f);
          }}
        />
      </label>
      {file && (
        <div className="flex items-center gap-3">
          <button type="button" onClick={save} disabled={pct !== null} className="rounded-full bg-kerala-green px-4 py-1.5 text-sm font-medium text-white disabled:opacity-60">
            {pct !== null ? `Uploading… ${pct}%` : "Save photo"}
          </button>
          <button type="button" onClick={() => setFile(null)} disabled={pct !== null} className="text-xs text-red-600 hover:underline">Remove selection</button>
        </div>
      )}
      {msg && <p role="status" className={`text-xs ${msg.ok ? "text-kerala-green" : "text-red-600"}`}>{msg.text}</p>}
    </div>
  );
}
