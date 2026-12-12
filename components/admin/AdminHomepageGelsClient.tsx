// components/admin/AdminHomepageGelsClient.tsx
//
// /admin/homepage-gels — lets the admin pick which individual logged gels
// show in the home page hero's carousel (up to MAX_FEATURED_GELS) and
// reorder them. Same select+reorder shape as AdminHomepageClient.tsx, but
// one flat list (no category tabs) and a single free-text search box
// (like the Gel Review Queue's search, simplified to one field) instead
// of a per-category set-name filter.

"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";

const MAX_FEATURED_GELS = 18;

interface FeaturedGel {
  id:                string;
  portfolioCardId:   string;
  cardFrontImageUrl: string | null;
  playerName:        string;
  cardType:          string;
  serialNumber:      number | null;
  printRun:          number | null;
  setName:           string;
  loggedByUsername:  string;
}

interface SearchResult {
  portfolioCardId:   string;
  cardFrontImageUrl: string | null;
  playerName:        string;
  cardType:          string;
  serialNumber:      number | null;
  printRun:          number | null;
  setName:           string;
  loggedByUsername:  string;
}

function Thumb({ imageUrl, label }: { imageUrl: string | null; label: string }) {
  return (
    <div className="w-10 h-14 rounded-sm bg-slate-900/60 border border-slate-700/50 overflow-hidden shrink-0 flex items-center justify-center">
      {imageUrl ? (
        <Image src={imageUrl} alt={label} width={40} height={56} className="w-full h-full object-cover" />
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-slate-600">
          <rect x="3" y="3" width="18" height="18" rx="2" />
        </svg>
      )}
    </div>
  );
}

function gelMeta(gel: { setName: string; cardType: string; serialNumber: number | null; printRun: number | null; loggedByUsername: string }) {
  const serial = gel.serialNumber != null ? ` · #${gel.serialNumber}${gel.printRun ? `/${gel.printRun}` : ""}` : "";
  return `${gel.setName} · ${gel.cardType.replace(/_/g, " ")}${serial} · logged by ${gel.loggedByUsername}`;
}

export default function AdminHomepageGelsClient() {
  const [featured, setFeatured] = useState<FeaturedGel[]>([]);
  const [loadingFeatured, setLoadingFeatured] = useState(true);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // ── Load the current featured list ────────────────────────────────────────
  const loadFeatured = useCallback(async () => {
    setLoadingFeatured(true);
    try {
      const res = await fetch("/api/admin/homepage-gels");
      const data = await res.json().catch(() => ({}));
      if (res.ok) setFeatured(data.featured);
    } finally {
      setLoadingFeatured(false);
    }
  }, []);

  useEffect(() => {
    loadFeatured();
  }, [loadFeatured]);

  // ── Search for a gel to feature ─────────────────────────────────────────────
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }

    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/admin/homepage-gels/search?q=${encodeURIComponent(trimmed)}`);
        const data = await res.json().catch(() => ({}));
        if (res.ok) setResults(data.results);
      } finally {
        setSearching(false);
      }
    }, 300);

    return () => clearTimeout(handle);
  }, [query]);

  // ── Mutations ──────────────────────────────────────────────────────────────
  async function handleAdd(portfolioCardId: string) {
    setBusyId(portfolioCardId);
    setError(null);
    try {
      const res = await fetch("/api/admin/homepage-gels", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ portfolioCardId }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setFeatured(data.featured);
      else setError(data.error ?? "Could not add this gel");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemove(portfolioCardId: string) {
    setBusyId(portfolioCardId);
    setError(null);
    try {
      const res = await fetch(`/api/admin/homepage-gels/${portfolioCardId}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setFeatured(data.featured);
    } finally {
      setBusyId(null);
    }
  }

  async function handleMove(portfolioCardId: string, direction: "up" | "down") {
    const index = featured.findIndex((f) => f.portfolioCardId === portfolioCardId);
    if (index === -1) return;
    const swapWith = direction === "up" ? index - 1 : index + 1;
    if (swapWith < 0 || swapWith >= featured.length) return;

    const reordered = [...featured];
    [reordered[index], reordered[swapWith]] = [reordered[swapWith], reordered[index]];
    setFeatured(reordered); // optimistic
    setBusyId(portfolioCardId);

    try {
      const res = await fetch("/api/admin/homepage-gels/reorder", {
        method:  "PATCH",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ orderedPortfolioCardIds: reordered.map((f) => f.portfolioCardId) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) setFeatured(data.featured);
    } finally {
      setBusyId(null);
    }
  }

  const featuredIds = new Set(featured.map((f) => f.portfolioCardId));
  const atLimit = featured.length >= MAX_FEATURED_GELS;

  return (
    <div>
      {error && <p className="text-sm text-red-400 mb-4">{error}</p>}

      {/* ── Currently featured, reorderable ────────────────────────────── */}
      <div className="mb-8">
        <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">
          Featured in Homepage Carousel — {featured.length}/{MAX_FEATURED_GELS}
        </p>
        {loadingFeatured ? (
          <p className="text-sm text-slate-500">Loading…</p>
        ) : featured.length === 0 ? (
          <p className="text-sm text-slate-500 italic">None selected yet — search below to add some.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {featured.map((gel, i) => (
              <div
                key={gel.id}
                className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-slate-800/60 border border-slate-700/50"
              >
                <Thumb imageUrl={gel.cardFrontImageUrl} label={gel.playerName} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-200 truncate">{gel.playerName}</p>
                  <p className="text-[11px] text-slate-500 truncate">{gelMeta(gel)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleMove(gel.portfolioCardId, "up")}
                  disabled={i === 0 || busyId === gel.portfolioCardId}
                  aria-label="Move up"
                  className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-slate-700/60 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 15l-6-6-6 6" /></svg>
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(gel.portfolioCardId, "down")}
                  disabled={i === featured.length - 1 || busyId === gel.portfolioCardId}
                  aria-label="Move down"
                  className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-slate-700/60 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(gel.portfolioCardId)}
                  disabled={busyId === gel.portfolioCardId}
                  aria-label="Remove from homepage carousel"
                  className="w-6 h-6 flex items-center justify-center rounded-md text-red-400/80 hover:text-red-400 hover:bg-red-950/40 disabled:opacity-30 transition-colors"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Search to add ──────────────────────────────────────────────── */}
      <div>
        <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2">Search Logged Gels</p>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by player, set, or variation name…"
          className="w-full bg-slate-900/60 border border-slate-700/50 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-slate-500 transition-colors mb-3"
        />

        {searching ? (
          <p className="text-sm text-slate-500">Searching…</p>
        ) : query.trim() && results.length === 0 ? (
          <p className="text-sm text-slate-500 italic">No matching gels found.</p>
        ) : results.length > 0 ? (
          <div className="flex flex-col gap-1.5 max-h-96 overflow-y-auto pr-1">
            {results.map((gel) => {
              const already = featuredIds.has(gel.portfolioCardId);
              return (
                <div
                  key={gel.portfolioCardId}
                  className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-slate-800/40 border border-slate-700/40"
                >
                  <Thumb imageUrl={gel.cardFrontImageUrl} label={gel.playerName} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-slate-300 truncate">{gel.playerName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{gelMeta(gel)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAdd(gel.portfolioCardId)}
                    disabled={already || atLimit || busyId === gel.portfolioCardId}
                    className="px-3 py-1 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-30 disabled:cursor-not-allowed transition-colors shrink-0"
                  >
                    {already ? "Added" : "+ Add"}
                  </button>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </div>
  );
}
