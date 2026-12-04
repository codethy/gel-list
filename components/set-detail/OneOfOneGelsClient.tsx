// components/set-detail/OneOfOneGelsClient.tsx
//
// Grid for the "One of Ones Found" page (app/sets/[slug]/one-of-one/
// page.tsx) — every confirmed-real logged copy of a ONE_OF_ONE-tier card in
// this set, across every user. View-only (no edit/delete — a viewer can't
// own every gel shown here), same GelCard the set page's own "Your Gels"/
// "Recent Pulls" use. "See More" loads another page of 18 from
// app/api/sets/[id]/one-of-one/route.ts and appends, until nextCursor runs
// out.

"use client";

import { useState } from "react";
import { GelCard, type GelEntry } from "./YourGels";
import { CardImageModal, type CardImageTarget } from "./ChecklistTable";

export default function OneOfOneGelsClient({
  setId,
  initialGels,
  initialNextCursor,
}: {
  setId: string;
  initialGels: GelEntry[];
  initialNextCursor: string | null;
}) {
  const [gels, setGels] = useState<GelEntry[]>(initialGels);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [imageTarget, setImageTarget] = useState<CardImageTarget | null>(null);

  async function handleSeeMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/sets/${setId}/one-of-one?cursor=${encodeURIComponent(nextCursor)}&limit=18`
      );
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
        <p className="text-sm text-slate-500">No 1-of-1s logged yet.</p>
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        {gels.map((gel, i) => (
          <GelCard key={gel.id} gel={gel} index={i} onOpenImage={setImageTarget} />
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
