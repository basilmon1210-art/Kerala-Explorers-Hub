"use client";

import { useState, useRef, useEffect } from "react";

interface CommentMenuProps {
  isOwner: boolean;
  canModify: boolean; // within 24 hours
  onEdit: () => void;
  onDelete: () => void;
  onReport: () => void;
}

export default function CommentMenu({
  isOwner,
  canModify,
  onEdit,
  onDelete,
  onReport,
}: CommentMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // If owner but 24 hours expired, owner has no edit/delete menu items available.
  // If not owner, report item is available.
  const showMenuButton = isOwner ? canModify : true;

  if (!showMenuButton) return null;

  return (
    <div className="relative inline-block text-left" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="rounded-full p-1 text-ink-soft/70 hover:bg-sand-light hover:text-ink transition-colors focus:outline-none"
        aria-label="Comment actions"
      >
        <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="5" r="1.75" />
          <circle cx="12" cy="12" r="1.75" />
          <circle cx="12" cy="19" r="1.75" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute right-0 z-20 mt-1 w-36 rounded-xl bg-white p-1.5 shadow-lg border border-sand-light text-xs animate-in fade-in zoom-in-95">
          {isOwner && canModify ? (
            <>
              <button
                onClick={() => {
                  setIsOpen(false);
                  onEdit();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-ink hover:bg-sand-light transition-colors font-medium"
              >
                <svg className="h-4 w-4 text-kerala-green" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 012.828 0L20.586 7.586a2 2 0 010 2.828L11.828 19H9v-2.828l8.586-8.586z" />
                </svg>
                Edit
              </button>
              <button
                onClick={() => {
                  setIsOpen(false);
                  onDelete();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-spice hover:bg-spice/10 transition-colors font-medium"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Delete
              </button>
            </>
          ) : (
            <button
              onClick={() => {
                setIsOpen(false);
                onReport();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-spice hover:bg-spice/10 transition-colors font-medium"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9" />
              </svg>
              Report
            </button>
          )}
        </div>
      )}
    </div>
  );
}
