// components/HeroGelBubble.tsx
//
// A single bubble in the home page hero's carousel — same image + serial
// badge + CardTypeBadge visual treatment as GelCard (set-detail/YourGels.tsx),
// with everything else stripped out per the feature spec: no own-gel/
// someone-else's tag, no VerificationBadge, no logged-by username. Static
// display only — no edit/delete, no click-to-enlarge.

import Image from "next/image";
import { CardTypeBadge } from "@/components/set-detail/YourGels";
import type { HeroGel } from "@/lib/data/homepageGels";

export default function HeroGelBubble({ gel }: { gel: HeroGel }) {
  return (
    <div className="flex flex-col rounded-xl bg-slate-800/60 border border-slate-700/50 overflow-hidden h-full">
      <div className="relative aspect-[5/7] bg-slate-900/60 overflow-hidden">
        {gel.cardFrontImageUrl ? (
          <Image
            src={gel.cardFrontImageUrl}
            alt={`${gel.playerName} card`}
            fill
            sizes="(max-width: 640px) 45vw, (max-width: 1024px) 22vw, 18vw"
            className="object-contain"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-600">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="M21 15l-5-5L5 21" />
            </svg>
          </div>
        )}

        {gel.serialNumber != null && (
          <div className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-xs font-bold text-white border border-white/10">
            #{gel.serialNumber}
            {gel.printRun ? ` / ${gel.printRun}` : ""}
          </div>
        )}
      </div>

      <div className="p-2.5 flex flex-col gap-1.5">
        <CardTypeBadge type={gel.cardType} />
        <p className="text-xs font-bold text-white leading-tight truncate">{gel.playerName}</p>
      </div>
    </div>
  );
}
