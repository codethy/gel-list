// components/HeroGelCarousel.tsx
//
// True-loop carousel of admin-curated notable gels for the home page hero.
// Shows 5 full bubbles + a half-bubble peek on each edge (indicating more
// content), with left/right arrows. Looping: index math is mod gels.length
// (NOT mod a fixed 18 — fewer than 18 curated gels still loops correctly).
// No drag/swipe — arrow-click only, per spec. Bubbles are the exact same
// GelCard used by "Recent Pulls" (same size, same click-to-enlarge popup
// via CardImageModal) — see HeroGel's doc comment in lib/data/homepageGels.ts
// for how the own-gel/someone-else's tag, logged-by username, and "Claim
// this card" button all get suppressed for free rather than via any
// GelCard/CardImageModal changes.

"use client";

import { useCallback, useState } from "react";
import { GelCard } from "@/components/set-detail/YourGels";
import { CardImageModal, type CardImageTarget } from "@/components/set-detail/ChecklistTable";
import type { HeroGel } from "@/lib/data/homepageGels";

// Offsets from startIndex for the 7 rendered slots: one half-peek on each
// edge (-1, +5) plus the 5 full bubbles (0..4).
const SLOT_OFFSETS = [-1, 0, 1, 2, 3, 4, 5] as const;

// Shared by every slot so the "5 full + 2 half" ratio stays in lockstep —
// sized to match a "Recent Pulls" grid card at typical viewport widths
// (that grid has no single fixed width of its own — it's CSS Grid columns
// inside a max-w-7xl page container — so this is the equivalent fixed
// width for a row-based layout). Floor keeps bubbles legible on narrow
// screens; ceiling keeps the whole carousel inside its max-w-7xl wrapper
// (see HomePageClient.tsx) without overflowing at desktop widths.
const BUBBLE_WIDTH = "clamp(7.5rem, 16vw, 11.5rem)";

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export default function HeroGelCarousel({ gels }: { gels: HeroGel[] }) {
  const [startIndex, setStartIndex] = useState(0);
  const [imageTarget, setImageTarget] = useState<CardImageTarget | null>(null);
  const count = gels.length;

  const goLeft = useCallback(() => setStartIndex((i) => mod(i - 1, count)), [count]);
  const goRight = useCallback(() => setStartIndex((i) => mod(i + 1, count)), [count]);

  if (count === 0) return null;

  // Fewer than 6 gels: skip the carousel chrome entirely — looping 5 slots
  // out of e.g. 3 unique gels would show visible duplicates mid-row, which
  // reads as a bug rather than a showcase. Just lay out what exists.
  if (count < 6) {
    return (
      <>
        <div className="flex items-stretch justify-center flex-wrap gap-3 px-2">
          {gels.map((gel, i) => (
            <div key={gel.id} className="shrink-0" style={{ width: BUBBLE_WIDTH }}>
              <GelCard gel={gel} index={i} onOpenImage={setImageTarget} />
            </div>
          ))}
        </div>
        <CardImageModal target={imageTarget} onClose={() => setImageTarget(null)} />
      </>
    );
  }

  return (
    <>
      <div className="flex items-center gap-2 sm:gap-3 px-1">
        <ArrowButton direction="left" onClick={goLeft} />

        <div className="flex-1 flex items-stretch justify-center overflow-hidden">
          {SLOT_OFFSETS.map((offset, slotIdx) => {
            const gel = gels[mod(startIndex + offset, count)];
            const isHalf = offset === -1 || offset === 5;
            // Mobile: hide the outer two of the five full slots (offsets 0
            // and 4) rather than removing them from the data window — keeps
            // the loop math identical across breakpoints while avoiding 7
            // bubble-widths being crammed into a phone screen.
            const hiddenOnMobile = offset === 0 || offset === 4;

            return (
              <div
                key={`${gel.id}-slot-${slotIdx}`}
                className={`shrink-0 px-1 ${isHalf ? "overflow-hidden" : ""} ${hiddenOnMobile ? "hidden sm:block" : ""}`}
                style={{ width: isHalf ? `calc(${BUBBLE_WIDTH} / 2)` : BUBBLE_WIDTH }}
              >
                {/* Half slots: shift the bubble so only its inward half
                    (the half closer to the visible window) is shown within
                    the clipped half-width wrapper. The card itself still
                    renders at its full natural width — same text wrapping
                    as the 5 full slots — only the wrapper clips it. */}
                <div
                  style={
                    isHalf
                      ? { width: BUBBLE_WIDTH, marginLeft: offset === -1 ? 0 : `calc(-1 * ${BUBBLE_WIDTH} / 2)` }
                      : { width: "100%" }
                  }
                >
                  <GelCard gel={gel} index={slotIdx} onOpenImage={setImageTarget} />
                </div>
              </div>
            );
          })}
        </div>

        <ArrowButton direction="right" onClick={goRight} />
      </div>

      <CardImageModal target={imageTarget} onClose={() => setImageTarget(null)} />
    </>
  );
}

function ArrowButton({ direction, onClick }: { direction: "left" | "right"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={direction === "left" ? "Previous gel" : "Next gel"}
      className="shrink-0 w-9 h-9 flex items-center justify-center rounded-full bg-slate-800/80 border border-slate-700/50 text-slate-300 hover:text-white hover:bg-slate-700/80 transition-colors"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        {direction === "left" ? <path d="M15 18l-6-6 6-6" /> : <path d="M9 18l6-6-6-6" />}
      </svg>
    </button>
  );
}
