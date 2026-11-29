"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";

interface SearchResult {
  id: string;
  name: string;
  slug: string;
  district?: string;
  category?: string;
}

export default function SearchAutocomplete() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = setTimeout(async () => {
      if (query.length >= 2) {
        setIsLoading(true);
        try {
          const controller = new AbortController();
          const response = await fetch(`/api/search/autocomplete?q=${encodeURIComponent(query)}`, {
            signal: controller.signal,
          });
          const data = await response.json();
          setResults(data.results || []);
          setIsOpen(true);
        } catch (error) {
          if (error instanceof Error && error.name !== 'AbortError') {
            console.error("Search error:", error);
          }
          setResults([]);
        } finally {
          setIsLoading(false);
        }
      } else {
        setResults([]);
        setIsOpen(false);
      }
    }, 300);

    return () => {
      clearTimeout(handler);
    };
  }, [query]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node) &&
        !inputRef.current?.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      window.location.href = `/search?q=${encodeURIComponent(query)}`;
    }
  };

  return (
    <form action="/search" onSubmit={handleSubmit} className="relative">
      <input
        ref={inputRef}
        type="search"
        name="q"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => query.length >= 2 && setIsOpen(true)}
        placeholder="Search destinations…"
        className="w-full max-w-xs rounded-full border border-ink/10 bg-white px-4 py-1.5 text-sm outline-none placeholder:text-ink-soft/60 focus:border-kerala-green"
      />
      {isOpen && (results.length > 0 || isLoading) && (
        <div
          ref={dropdownRef}
          className="absolute left-0 right-0 top-full z-50 mt-2 rounded-xl border border-ink/10 bg-white shadow-lg"
        >
          {isLoading ? (
            <div className="p-4 text-center text-sm text-ink-soft">Loading...</div>
          ) : results.length > 0 ? (
            <div className="max-h-96 overflow-y-auto">
              {results.map((result) => (
                <Link
                  key={result.id}
                  href={`/destinations/${result.slug}`}
                  onClick={() => {
                    setQuery("");
                    setIsOpen(false);
                  }}
                  className="block px-4 py-3 hover:bg-ink/5 transition-colors"
                >
                  <div className="font-medium text-ink">{result.name}</div>
                  <div className="mt-0.5 text-xs text-ink-soft">
                    {result.district && <span>{result.district}</span>}
                    {result.district && result.category && <span> · </span>}
                    {result.category && <span>{result.category}</span>}
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-4 text-center text-sm text-ink-soft">No results found</div>
          )}
        </div>
      )}
    </form>
  );
}
