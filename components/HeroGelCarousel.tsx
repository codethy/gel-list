// components/HeroGelCarousel.tsx
//
// True-loop carousel of admin-curated notable gels for the home page hero.
// Shows 5 full bubbles + a half-bubble peek on each edge (indicating more
// content), with left/right arrows. Looping: index math is mod gels.length
// (NOT mod a fixed 18 — fewer than 18 curated gels still loops correctly).
// No drag/swipe — arrow-click only, per spec.

"use client";

import { useCallback, useState } from "react";
import HeroGelBubble from "@/components/HeroGelBubble";
import type { HeroGel } from "@/lib/data/homepageGels";

// Offsets from startIndex for the 7 rendered slots: one half-peek on each
// edge (-1, +5) plus the 5 full bubbles (0..4).
const SLOT_OFFSETS = [-1, 0, 1, 2, 3, 4, 5] as const;

// Shared by every slot so the "5 full + 2 half" ratio stays in lockstep —
// a floor (5.5rem) so bubbles stay legible on narrow screens, a ceiling
// (9rem) so they don't balloon on wide desktops, scaling with viewport
// width in between.
const BUBBLE_WIDTH = "clamp(5.5rem, 18vw, 9rem)";

function mod(n: number, m: number): number {
  return ((n % m) + m) % m;
}

export default function HeroGelCarousel({ gels }: { gels: HeroGel[] }) {
  const [startIndex, setStartIndex] = useState(0);
  const count = gels.length;

  const goLeft = useCallback(() => setStartIndex((i) => mod(i - 1, count)), [count]);
  const goRight = useCallback(() => setStartIndex((i) => mod(i + 1, count)), [count]);

  if (count === 0) return null;

  // Fewer than 6 gels: skip the carousel chrome entirely — looping 5 slots
  // out of e.g. 3 unique gels would show visible duplicates mid-row, which
  // reads as a bug rather than a showcase. Just lay out what exists.
  if (count < 6) {
    return (
      <div className="flex items-center justify-center gap-3 px-2">
        {gels.map((gel) => (
          <div key={gel.id} className="shrink-0" style={{ width: BUBBLE_WIDTH }}>
            <HeroGelBubble gel={gel} />
          </div>
        ))}
      </div>
    );
  }

  return (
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
                  the clipped half-width wrapper. */}
              <div
                style={
                  isHalf
                    ? { width: BUBBLE_WIDTH, marginLeft: offset === -1 ? 0 : `calc(-1 * ${BUBBLE_WIDTH} / 2)` }
                    : { width: "100%" }
                }
              >
                <HeroGelBubble gel={gel} />
              </div>
            </div>
          );
        })}
      </div>

      <ArrowButton direction="right" onClick={goRight} />
    </div>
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
