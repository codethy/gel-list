// components/profile/AllGelsGrid.tsx
//
// Grid for /profile/gels (both "All Your Gels" and, via setId, the per-set
// "Your Gels" view) — the page server-renders the first page of 18;
// "See More" loads another page from app/api/profile/gels/route.ts and
// appends, until nextCursor runs out.

"use client";

import { useState } from "react";
import Link from "next/link";
import { GelCard } from "@/components/set-detail/YourGels";
import { CardImageModal, type CardImageTarget } from "@/components/set-detail/ChecklistTable";
import type { UserGelEntry } from "@/lib/data/profile";

export default function AllGelsGrid({
  initialGels,
  initialNextCursor,
  setId,
}: {
  initialGels: UserGelEntry[];
  initialNextCursor: string | null;
  setId?: string;
}) {
  const [gels, setGels] = useState<UserGelEntry[]>(initialGels);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [imageTarget, setImageTarget] = useState<CardImageTarget | null>(null);

  async function handleSeeMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({ cursor: nextCursor, limit: "18" });
      if (setId) params.set("setId", setId);
      const res = await fetch(`/api/profile/gels?${params.toString()}`);
      if (!res.ok) return;
      const data = await res.json();
      setGels((prev) => [...prev, ...data.gels]);
      setNextCursor(data.nextCursor ?? null);
    } finally {
      setLoadingMore(false);
    }
  }

  if (gels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center gap-2 rounded-xl border border-dashed border-slate-700/60 bg-slate-900/30">
        <p className="text-sm text-slate-500">No gels logged yet.</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        {gels.map((gel, i) => (
          <div key={gel.id} className="flex flex-col gap-1.5">
            <GelCard gel={gel} index={i} onOpenImage={setImageTarget} />
            <Link
              href={`/sets/${gel.cardSetSlug}`}
              className="text-[11px] text-slate-500 hover:text-slate-300 truncate text-center transition-colors"
            >
              {gel.setName}
            </Link>
          </div>
        ))}
      </div>

      {nextCursor && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            onClick={handleSeeMore}
            disabled={loadingMore}
            className="px-5 py-2.5 rounded-xl bg-slate-700/60 hover:bg-slate-700 text-slate-200 text-sm font-medium border border-slate-600/50 hover:border-slate-500/60 transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loadingMore ? "Loading..." : "See More"}
          </button>
        </div>
      )}

      <CardImageModal target={imageTarget} onClose={() => setImageTarget(null)} />
    </>
  );
}
