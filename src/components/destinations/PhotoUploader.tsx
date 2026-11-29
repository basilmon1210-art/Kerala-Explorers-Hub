"use client";

import { useEffect, useRef, useState } from "react";
import { hasSessionHint } from "@/lib/auth/hint";

type Status = {
  signedIn: boolean;
  configured?: boolean;
  restricted?: string | null;
  connected?: boolean;
  revoked?: boolean;
  googleEmail?: string | null;
};

const MAX = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const btn = "rounded-full bg-kerala-green px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-kerala-green/90 disabled:opacity-60";
const note = "rounded-2xl bg-sand-light/60 p-5 text-sm leading-relaxed text-ink-soft";

const FLASH: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Google Drive connected. Choose a photo to upload." },
  denied: { ok: false, text: "Google Drive access was not granted, so nothing was connected." },
  scope: { ok: false, text: "Drive access wasn’t granted on the consent screen — please tick the Drive permission and try again." },
  error: { ok: false, text: "We couldn’t connect Google Drive. Please try again." },
  unconfigured: { ok: false, text: "Photo uploads aren’t available yet." },
};

/** Upload Your Photo: sign-in → connect Google Drive → choose photo → preview → submit for review. */
export default function PhotoUploader({ slug }: { slug: string }) {
  const here = `/destinations/${slug}#photos`;
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Returning from Google (?drive=connected|denied|…): show the result and open the panel.
  useEffect(() => {
    const flag = new URLSearchParams(location.search).get("drive");
    if (flag && FLASH[flag]) {
      setMsg(FLASH[flag]);
      setOpen(true);
      history.replaceState(null, "", location.pathname + location.hash);
    }
  }, []);

  useEffect(() => {
    if (!open || !hasSessionHint()) return;
    fetch("/api/drive/status", { cache: "no-store" }).then((r) => r.json()).then(setStatus).catch(() => setStatus({ signedIn: false }));
  }, [open]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function pick(f: File | undefined) {
    setMsg(null);
    if (!f) return;
    if (!TYPES.includes(f.type)) return setMsg({ ok: false, text: "Please choose a JPEG, PNG or WebP photo." });
    if (f.size > MAX) return setMsg({ ok: false, text: "Photos must be 5 MB or smaller." });
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function submit() {
    if (!file) return;
    setBusy(true);
    setMsg(null);
    const fd = new FormData();
    fd.set("file", file);
    fd.set("caption", caption);
    fd.set("destination", slug);
    const res = await fetch("/api/destination-photos", { method: "POST", body: fd });
    const data = (await res.json().catch(() => ({}))) as { error?: string; needsConnect?: boolean };
    setBusy(false);
    if (!res.ok) {
      if (data.needsConnect) setStatus((s) => (s ? { ...s, connected: false } : s));
      return setMsg({ ok: false, text: data.error ?? "Upload failed. Please try again." });
    }
    setFile(null); setPreview(null); setCaption("");
    if (input.current) input.current.value = "";
    setMsg({ ok: true, text: "Thank you! Your photo is in your Google Drive and has been submitted for review." });
  }

  async function disconnect() {
    if (!confirm("Disconnect Google Drive? Your photos will be removed from this site. Your files stay in your Drive.")) return;
    await fetch("/api/drive/disconnect", { method: "POST" });
    setStatus((s) => (s ? { ...s, connected: false } : s));
    setMsg({ ok: true, text: "Google Drive disconnected. Your photos were removed from the site; your files are untouched." });
  }

  function onUploadClick() {
    // Signed-out visitors go straight to sign-in and come back to this tab afterwards.
    if (!hasSessionHint()) return location.assign(`/login?next=${encodeURIComponent(here)}`);
    setOpen((o) => !o);
  }

  return (
    <div className="rounded-2xl border border-muted-border bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-kerala-green">Share your photo</h3>
          <p className="text-sm text-ink-soft">Your photo stays in your own Google Drive — you stay in control.</p>
        </div>
        <button type="button" className={btn} onClick={onUploadClick} aria-expanded={open}>
          Upload Your Photo
        </button>
      </div>

      {msg && (
        <p role="status" className={`mt-4 rounded-xl px-4 py-2.5 text-sm ${msg.ok ? "bg-kerala-green/10 text-kerala-green" : "bg-red-50 text-red-700"}`}>
          {msg.text}
        </p>
      )}

      {open && (
        <div className="mt-5">
          {!status && <div className="h-20 animate-pulse rounded-2xl bg-sand-light/50" aria-hidden />}

          {status && !status.signedIn && (
            <p className={note}>Please <a className="font-semibold text-spice" href={`/login?next=${encodeURIComponent(here)}`}>sign in</a> to upload a photo.</p>
          )}
          {status?.signedIn && status.restricted && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{status.restricted}</p>}
          {status?.signedIn && !status.restricted && status.configured === false && <p className={note}>Photo uploads aren’t available yet — please check back soon.</p>}

          {status?.signedIn && !status.restricted && status.configured && !status.connected && (
            <div className={note}>
              <p className="font-semibold text-ink">Connect your Google Drive</p>
              <p className="mt-2">
                We save your photo in <strong>your own Google Drive</strong>, in a folder called “Kerala Explorers Hub”, so you
                keep ownership. We never store a copy of your image.
              </p>
              <ul className="mt-3 list-disc space-y-1 pl-5">
                <li>Permission requested: <em>only files this site creates in your Drive</em> — we can’t see your other files.</li>
                <li>When a moderator approves a photo, it becomes viewable via its Drive link so visitors can see it.</li>
                <li>Delete it from your Drive, or disconnect here, and it disappears from the site.</li>
              </ul>
              {status.revoked && <p className="mt-3 font-medium text-red-700">Your previous connection was removed — please reconnect.</p>}
              <a href={`/api/drive/connect?next=${encodeURIComponent(here)}`} className={`${btn} mt-4 inline-block`}>Connect Google Drive</a>
            </div>
          )}

          {status?.signedIn && !status.restricted && status.configured && status.connected && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[minmax(0,14rem)_1fr]">
                <div className="flex h-44 items-center justify-center overflow-hidden rounded-2xl bg-sand-light/60">
                  {preview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={preview} alt="Preview of your photo" className="h-full w-full object-cover" />
                  ) : (
                    <span className="px-4 text-center text-xs text-ink-soft">Photo preview appears here</span>
                  )}
                </div>
                <div className="space-y-3">
                  <input
                    ref={input}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => pick(e.target.files?.[0])}
                    className="block w-full text-sm text-ink-soft file:mr-3 file:rounded-full file:border-0 file:bg-sand-light file:px-4 file:py-2 file:text-sm file:font-semibold file:text-kerala-green"
                  />
                  <input
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    maxLength={200}
                    placeholder="Caption (optional)"
                    className="w-full rounded-xl border border-muted-border px-4 py-2.5 text-sm outline-none focus:border-kerala-green"
                  />
                  <p className="text-xs text-ink-soft">JPEG, PNG or WebP · up to 5 MB · reviewed by our team before it appears.</p>
                  <button type="button" disabled={!file || busy} onClick={submit} className={btn}>
                    {busy ? "Uploading to your Drive…" : "Submit for review"}
                  </button>
                </div>
              </div>
              <p className="text-xs text-ink-soft">
                Connected{status.googleEmail ? ` as ${status.googleEmail}` : ""}.{" "}
                <button type="button" onClick={disconnect} className="font-semibold text-spice underline">Disconnect Google Drive</button>
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
