"use client";

import { useState, useEffect } from "react";

type Consent = "granted" | "denied" | null;

export default function CookieConsent() {
  const [consent, setConsent] = useState<Consent>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    // Check if user has already made a choice
    const saved = localStorage.getItem("cookie-consent") as Consent;
    if (saved) {
      setConsent(saved);
    } else {
      setShow(true);
    }
  }, []);

  const handleAccept = () => {
    setConsent("granted");
    localStorage.setItem("cookie-consent", "granted");
    setShow(false);
  };

  const handleDeny = () => {
    setConsent("denied");
    localStorage.setItem("cookie-consent", "denied");
    setShow(false);
  };

  if (!show || consent) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-deep-charcoal border-t border-muted-border p-4 shadow-elevated">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex-1">
            <p className="text-sm text-coconut-white">
              <strong className="text-kerala-green">Cookie Notice:</strong> We use essential cookies for authentication and security. 
              Optional cookies help us improve your experience. You can change your preferences anytime.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={handleDeny}
              className="rounded-lg border border-muted-border px-4 py-2 text-sm font-medium text-coconut-white transition-colors hover:bg-surface-dark focus-visible:outline-2 focus-visible:outline-kerala-green"
            >
              Essential Only
            </button>
            <button
              onClick={handleAccept}
              className="rounded-lg bg-kerala-green px-4 py-2 text-sm font-medium text-coconut-white transition-colors hover:bg-kerala-green-light focus-visible:outline-2 focus-visible:outline-kerala-green"
            >
              Accept All
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
