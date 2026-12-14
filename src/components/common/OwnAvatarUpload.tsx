"use client";

import { useEffect, useMemo, useState } from "react";
import { hasSessionHint } from "@/lib/auth/hint";
import { CONNECT_MSG, driveConnectUrl, uploadAvatar, validateImage } from "@/services/imageService";

/** Shown on a profile page only to the profile's owner (the server confirms who is signed in). */
export default function OwnAvatarUpload({ profileId, current }: { profileId: string; current: string | null }) {
  const [mine, setMine] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState(current);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );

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
    setPct(null);
    setSaved(up.url);
    setFile(null);
    setMsg({ ok: true, text: "Profile photo updated." });
  }

  const [closing, setClosing] = useState(false);
  async function closeAccount() {
    if (
      closing ||
      window.prompt(
        "Permanently delete your account, sent messages and uploads from KEH? Published stories may remain anonymous. Original Drive files stay yours. Type DELETE to confirm.",
      ) !== "DELETE"
    )
      return;
    setClosing(true);
    try {
      const res = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid: profileId, confirm: "DELETE" }),
      });
      const result = await res.json();
      if (!res.ok) return setMsg({ ok: false, text: result.message });
      window.alert(result.message);
      await (await import("@/components/auth/AuthForms")).signOutEverywhere();
    } catch {
      setMsg({ ok: false, text: "Could not verify deletion. Contact support before retrying." });
    } finally {
      setClosing(false);
    }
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
            const bad = validateImage(f);
            if (bad) return setMsg({ ok: false, text: bad });
            setMsg(null);
            setFile(f);
          }}
        />
      </label>
      {file && (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={pct !== null}
            className="rounded-full bg-kerala-green px-4 py-1.5 text-sm font-medium text-white disabled:opacity-60"
          >
            {pct !== null ? `Uploading… ${pct}%` : "Save photo"}
          </button>
          <button
            type="button"
            onClick={() => setFile(null)}
            disabled={pct !== null}
            className="text-xs text-red-600 hover:underline"
          >
            Remove selection
          </button>
        </div>
      )}
      {msg && (
        <p role="status" className={`text-xs ${msg.ok ? "text-kerala-green" : "text-red-600"}`}>
          {msg.text}{" "}
          {msg.text === CONNECT_MSG && (
            <a className="underline" href={driveConnectUrl(`/profile/${profileId}`)}>
              Connect Google Drive
            </a>
          )}
        </p>
      )}
      <p className="max-w-xs text-center text-[11px] text-ink-soft">
        Your photo is stored in your own Google Drive and shown publicly on your profile.
      </p>
      <button type="button" disabled={closing} className="text-xs text-red-700 underline" onClick={closeAccount}>
        Delete account
      </button>
    </div>
  );
}
