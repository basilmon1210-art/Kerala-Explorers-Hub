"use client";

import { useState } from "react";
import { submitBusinessAction } from "@/app/actions/user";

const input =
  "w-full rounded-xl border border-muted-border bg-white px-4 py-2.5 text-sm text-ink outline-none focus:border-kerala-green";

export default function SubmitBusinessForm() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  return (
    <form
      className="mt-8 space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const num = (k: string) => (String(f.get(k) ?? "").trim() === "" ? null : Number(f.get(k)));
        setBusy(true);
        setMsg(null);
        const res = await submitBusinessAction({
          kind: f.get("kind") as "hotel" | "restaurant",
          name: String(f.get("name") ?? ""),
          address: String(f.get("address") ?? ""),
          latitude: num("latitude"),
          longitude: num("longitude"),
          phone: String(f.get("phone") ?? ""),
          website: String(f.get("website") ?? ""),
          notes: String(f.get("notes") ?? ""),
        });
        setBusy(false);
        if (res.error) return setMsg({ ok: false, text: res.error });
        form.reset();
        setMsg({ ok: true, text: "Thank you! Our team will review your submission." });
      }}
    >
      {msg && (
        <p role="status" className={`rounded-xl px-4 py-2.5 text-sm ${msg.ok ? "bg-kerala-green/10 text-kerala-green" : "bg-red-50 text-red-700"}`}>
          {msg.text}
        </p>
      )}
      <select name="kind" required defaultValue="hotel" className={input} aria-label="Type">
        <option value="hotel">Hotel / resort / homestay / guesthouse</option>
        <option value="restaurant">Restaurant / café / local food</option>
      </select>
      <input name="name" required maxLength={150} placeholder="Business name" className={input} />
      <input name="address" maxLength={300} placeholder="Address" className={input} />
      <div className="grid gap-4 sm:grid-cols-2">
        <input name="latitude" type="number" step="any" placeholder="Latitude (optional)" className={input} />
        <input name="longitude" type="number" step="any" placeholder="Longitude (optional)" className={input} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <input name="phone" maxLength={40} placeholder="Phone" className={input} />
        <input name="website" maxLength={300} placeholder="Website (https://…)" className={input} />
      </div>
      <textarea name="notes" rows={3} maxLength={2000} placeholder="Anything else we should know?" className={input} />
      <button
        type="submit"
        disabled={busy}
        className="rounded-full bg-kerala-green px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60"
      >
        {busy ? "Submitting…" : "Submit for review"}
      </button>
    </form>
  );
}
