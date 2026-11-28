"use client";

import { useEffect } from "react";

/**
 * Counts a destination view from the browser.
 *
 * Destination pages are now cached and served without running any server
 * code per visit, so the old server-side `after(recordDestinationView)` would
 * only have fired once per cache refresh. Doing it here keeps the counter
 * accurate, and it is fire-and-forget: it never blocks rendering.
 *
 * De-duplicated per browser tab session so reloads / back-navigation don't
 * inflate the count.
 */
export default function ViewTracker({ destinationId }: { destinationId: string }) {
  useEffect(() => {
    const key = `viewed:${destinationId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage unavailable — fall through and count the view.
    }
    // Wait until the browser is idle so analytics never competes with content.
    const run = () => {
      fetch("/api/views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: destinationId }),
        keepalive: true,
      }).catch(() => {});
    };
    if ("requestIdleCallback" in window) {
      (window as any).requestIdleCallback(run, { timeout: 3000 });
    } else {
      setTimeout(run, 1500);
    }
  }, [destinationId]);

  return null;
}
