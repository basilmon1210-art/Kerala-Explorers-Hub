import type { Destination } from "@/types/entities";

export type EntryFee =
  | { kind: "free"; label: "FREE" }
  | { kind: "paid"; label: string }
  | { kind: "unconfirmed"; label: "Not confirmed" };

/**
 * Entry-fee display rules:
 *  - explicitly free            -> "FREE"
 *  - a fee with an amount       -> the actual amount
 *  - anything else / unverified -> "Not confirmed" (never invented)
 * Records created before `entry_fee_type` existed fall back to their legacy
 * free-text `entry_fee`, shown exactly as an admin entered it.
 */
export function resolveEntryFee(
  d: Pick<Destination, "entry_fee" | "entry_fee_type" | "entry_fee_amount">,
): EntryFee {
  const amount = d.entry_fee_amount?.trim();
  const legacy = d.entry_fee?.trim();
  switch (d.entry_fee_type) {
    case "free":
      return { kind: "free", label: "FREE" };
    case "paid":
      return amount ? { kind: "paid", label: amount } : { kind: "unconfirmed", label: "Not confirmed" };
    case "unconfirmed":
      return { kind: "unconfirmed", label: "Not confirmed" };
    default:
      // Legacy record (no type stored).
      if (!legacy) return { kind: "unconfirmed", label: "Not confirmed" };
      return /^(free|nil|no fee|no entry fee)\.?$/i.test(legacy)
        ? { kind: "free", label: "FREE" }
        : { kind: "paid", label: legacy };
  }
}

/** Where "Directions" should point: exact coordinates first, then admin link, then a name search. */
export function directionsUrl(d: Pick<Destination, "latitude" | "longitude" | "google_maps" | "name">): string {
  if (typeof d.latitude === "number" && typeof d.longitude === "number") {
    return `https://www.google.com/maps/dir/?api=1&destination=${d.latitude},${d.longitude}`;
  }
  return d.google_maps ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.name)}`;
}
