// components/set-detail/ChecklistTable.tsx
"use client";

import { useState, useEffect, useRef, useTransition, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import type { ChecklistCardOption, ClaimPrefill, CoOwnPrefill } from "./AddGelModal";
import { getProductLabel } from "@/lib/productTypes";

// Shared intrinsic size requested from the image optimizer for every
// checklist-row thumbnail (VariantSubRow's desktop/mobile rows,
// ChecklistRowItem's desktop grid row and mobile card). The actual displayed
// box size still differs per row (w-6/h-8, w-7/h-9, w-10/h-[52px] via
// object-cover) — only the width/height fed to next/image is unified, so
// the same row.imageUrl viewed across these different layouts collapses
// onto one cached transformation instead of three.
const CHECKLIST_THUMB_WIDTH = 40;
const CHECKLIST_THUMB_HEIGHT = 52;

// Display labels for a "Someone Else's Gel"'s acquisitionMethod — same
// mapping as YourGels.tsx's ACQUISITION_LABELS, kept in sync by hand since
// the two components don't share a module.
const ACQUISITION_LABELS: Record<string, string> = {
  BREAKER:      "Breaker",
  EBAY:         "eBay",
  MARKETING_PROMOTION: "Marketing Promotion",
  SOCIAL_MEDIA: "Social Media",
  INFLUENCER:   "Influencer",
  OTHER:        "Others",
};

// ─── TYPES ────────────────────────────────────────────────────────────────────

export interface CardHistoryEvent {
  id: string;
  eventType:
    | "PULLED"
    | "BOUGHT"
    // "Pulled it myself from a break I paid into" — the SELF-flow's "From a
    // Break" option. Distinct from BREAKER below (a sighting of someone
    // else's card seen from a breaker), which is why it needs its own
    // value: same underlying AcquisitionMethod enum value (BREAKER) can mean
    // either, depending on whether the logging user actually owns the card.
    | "BREAKER_OWNED"
    | "BREAKER"
    | "EBAY"
    | "MARKETING_PROMOTION"
    | "SOCIAL_MEDIA"
    | "INFLUENCER"
    | "OTHER"
    // "Acquired this myself some other way" — the SELF-flow's "Other"
    // option. Distinct from OTHER below (a sighting reported some other
    // way) for the same reason BREAKER_OWNED is distinct from BREAKER.
    | "OTHER_OWNED"
    | "TRANSFERRED_OUT"
    | "TRANSFERRED_IN"
    | "CURRENTLY_OWNS";
  username: string;
  displayName?: string | null;
  occurredAt?: string | null;
  note?: string | null;
  // Only ever populated on the "acquired" event (PULLED/BOUGHT/etc.) —
  // transfer and ownership events have no hit-context data to show.
  location?: string | null;
  product?: string | null;
  // "Where did you/they buy the product?" — see AddGelModal's
  // purchaseLocationApplies. Only ever populated alongside product, never
  // on its own.
  purchaseLocation?: string | null;
  // Only meaningful when the acquisition was via a breaker (BREAKER/
  // BREAKER_OWNED) — who the breaker was.
  breakerName?: string | null;
  // Only meaningful when the acquisition was via an influencer
  // (INFLUENCER) — their handle (YouTube channel, Instagram username, etc.).
  influencerHandle?: string | null;
}

export type CardStatus = "Available" | "Owned" | "Surfaced";

// A single physical gel logged against a checklist card, with its own full
// chain-of-custody history. A checklist card can have more than one of
// these (e.g. two different users each logging their own numbered copy).
export interface LoggedGel {
  id: string;
  serialNumber: number | null;
  loggedAt: string;
  cardFrontImageUrl: string | null;
  cardBackImageUrl: string | null;
  isVerified: boolean;
  duplicateFlag: DuplicateFlag;
  // False for a reported sighting ("Someone Else's Gel") — drives the
  // "Claim this card" button next to VerificationBadge in LoggedGelsModal.
  isInHand: boolean;
  username: string;
  displayName: string | null;
  // The logging user's @handle — links the loggedByName badge to their
  // public profile, same as Recent Pulls' loggedByHandle.
  handle: string | null;
  // Needed for the "..." menu's "Did you pull this?" gating (hidden when
  // this gel was itself PULLED) — see CardImageModal.
  acquisitionMethod: string | null;
  // The logging user's own id — drives CardImageModal's "..." menu's
  // owner-exclusion gating (hidden for the viewer's own gel).
  userId: string;
  cardHistory: CardHistoryEvent[];
  // Hit-context fields — shown in CardImageModal's info block (see
  // CardImageTarget below), same fields/labels as GelCard in YourGels.tsx.
  hitYear: number | null;
  hitMonth: number | null;
  hitCity: string | null;
  hitCountry: string | null;
  productType: string | null;
  productTypeOther: string | null;
  seller: string | null;
  purchaseLocation: string | null;
  breakerName: string | null;
  influencerHandle: string | null;
  notes: string | null;
}

export interface ChecklistRow {
  id: string;
  cardNumber: string | null;
  imageUrl?: string | null;
  cardBackImageUrl?: string | null;
  playerName: string;
  team?: string | null;
  cardType: string;
  // Only ever displayed for TCG sets (as "Rarity") — see typeColumnLabel in
  // the main ChecklistTable component.
  cardTier: string;
  parallelType?: string | null;
  // This card's own real printRun, exactly as the admin set it (or null
  // if unspecified) — never derived from how many gels are logged. Used
  // for playerSubtitle's "/N" suffix, never for the Gels column.
  printRun?: number | null;
  // The Gels column's combined denominator across every parallel/variant
  // sharing this cardNumber — see lib/data/sets.ts. Undefined for an
  // already-expanded single-variant row (the variants lazy-fetch route
  // doesn't group), in which case GelsCell falls back to this row's own
  // printRun above.
  combinedPrintRun?: number | null;
  variationName?: string | null;
  status: CardStatus;
  ownedGelId?: string | null;
  likeCount: number;
  isLikedByUser: boolean;
  gelsPulled: number;
  notes?: string | null;
  cardHistory: CardHistoryEvent[];
  loggedGels: LoggedGel[];
  // > 1 means other ChecklistCard rows share this row's cardNumber
  // (parallels/variants of the same base card — e.g. 25 different
  // refractor colors of the same player's #1) — see the grouping logic in
  // app/api/sets/[id]/checklist/route.ts. The row renders collapsed with
  // an expand affordance instead of one line per variant.
  variantCount?: number;
}

export interface ChecklistMeta {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface ChecklistTableProps {
  rows: ChecklistRow[];
  meta: ChecklistMeta;
  setId: string;
  // "SPORTS" | "ENTERTAINMENT" | "TCG" — drives the Player/Character column
  // header label.
  category: string;
  onAddGelClick: (option: ChecklistCardOption) => void;
  // "Claim this card" in the Logged Gels/Card History popup — see
  // AddGelModal's claimPrefill.
  onClaimGel?: (prefill: ClaimPrefill) => void;
  // "..." menu's "Did you buy/pull this?" in the Logged Gels/Card History
  // popup's image modal — see AddGelModal's coOwnPrefill.
  onCoOwnClaim?: (prefill: CoOwnPrefill) => void;
  onFilterChange: (filters: {
    search?: string;
    filterType?: string | null;
    filterTeam?: string | null;
    page?: number;
  }) => void;
  isLoading?: boolean;
  availableTeams: string[];
  availableCategories: string[];
  availableTiers: string[];
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────

// Turns a CardCategory enum value (e.g. "AUTO_RELIC") into a readable label
// (e.g. "Auto Relic") — used to build the Type filter from whatever
// categories actually exist in this set, instead of a hardcoded full list.
function formatCategoryLabel(value: string): string {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// Narrowed to just the fields the subtitle needs, rather than the full
// ChecklistRow, so this is reusable anywhere a card's identity is shown
// (e.g. AddGelModal's card picker) without requiring a full checklist row.
export interface PlayerSubtitleSource {
  parallelType?: string | null;
  printRun?: number | null;
  variationName?: string | null;
}

// The small line under the player's name:
//   - variation name + parallel + print run, e.g. "Graphite Relics White /10"
//   - just the parallel (+ print run) when there's no variation name, e.g. "Purple /99"
//   - variation name (+ print run) when there's no parallel, e.g. "Clay Court Masters /25",
//     or just "Mirrored" for a Case Hit with no print run
//   - just the print run when there's neither a parallel nor a variation
//     name, e.g. a numbered base card: "/99"
//   - nothing when the card has none of the three
export function playerSubtitle(row: PlayerSubtitleSource): string | null {
  const printRunSuffix = row.printRun ? ` /${row.printRun}` : "";

  if (row.variationName && row.parallelType) {
    return `${row.variationName} ${row.parallelType}${printRunSuffix}`;
  }
  if (row.parallelType) {
    return `${row.parallelType}${printRunSuffix}`;
  }
  if (row.variationName) {
    return `${row.variationName}${printRunSuffix}`;
  }
  if (row.printRun) {
    return `/${row.printRun}`;
  }
  return null;
}

const EVENT_META: Record<
  CardHistoryEvent["eventType"],
  { label: string; color: string; dotColor: string }
> = {
  PULLED:          { label: "Pulled",               color: "text-blue-300",    dotColor: "bg-blue-500"    },
  BOUGHT:          { label: "Purchased",             color: "text-violet-300",  dotColor: "bg-violet-500"  },
  BREAKER_OWNED:   { label: "Pulled from a break",    color: "text-blue-300",    dotColor: "bg-blue-500"    },
  OTHER_OWNED:     { label: "Acquired another way",    color: "text-blue-300",    dotColor: "bg-blue-500"    },
  // "Someone else's gel" sources — reported sightings, not owned copies.
  BREAKER:         { label: "Seen from a breaker",    color: "text-orange-300",  dotColor: "bg-orange-500"  },
  EBAY:            { label: "Seen on eBay",            color: "text-orange-300",  dotColor: "bg-orange-500"  },
  MARKETING_PROMOTION: { label: "Seen via a marketing promotion", color: "text-orange-300", dotColor: "bg-orange-500" },
  SOCIAL_MEDIA:    { label: "Seen on social media",    color: "text-orange-300",  dotColor: "bg-orange-500"  },
  INFLUENCER:      { label: "Seen from an influencer", color: "text-orange-300",  dotColor: "bg-orange-500"  },
  OTHER:           { label: "Seen elsewhere",          color: "text-orange-300",  dotColor: "bg-orange-500"  },
  TRANSFERRED_OUT: { label: "Transferred out",       color: "text-amber-300",   dotColor: "bg-amber-500"   },
  TRANSFERRED_IN:  { label: "Received via transfer", color: "text-teal-300",    dotColor: "bg-teal-500"    },
  CURRENTLY_OWNS:  { label: "Currently owns",        color: "text-emerald-300", dotColor: "bg-emerald-500" },
};

// ─── GELS CELL ────────────────────────────────────────────────────────────────
// Shows how many gels have been logged against a card, alongside its print
// run when it has one (e.g. "2/99"). For unlimited/unspecified-print-run
// cards, just the count — left blank entirely when nothing's been logged.
//
// Color signals how many are left, for numbered cards:
//   green  — none logged yet (all still available)
//   yellow — some logged, some still available
//   red    — logged count has reached (or passed) the print run — sold out
// A card with no print run has no "sold out" ceiling to compare against, so
// any logged count there is shown as yellow (some logged, no upper bound).

function GelsCell({ gelsPulled, printRun }: { gelsPulled: number; printRun?: number | null }) {
  const text = printRun
    ? `${gelsPulled}/${printRun}`
    : gelsPulled > 0
    ? String(gelsPulled)
    : "";

  if (!text) return null;

  const colorClasses =
    printRun && gelsPulled >= printRun
      ? "bg-red-500/20 text-red-400 border-red-500/30"
      : printRun && gelsPulled === 0
      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
      : "bg-yellow-500/20 text-yellow-300 border-yellow-500/30";

  return (
    <span className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums border ${colorClasses}`}>
      {text}
    </span>
  );
}

// ─── CARD TYPE BADGE ──────────────────────────────────────────────────────────

function CardTypeBadge({ type }: { type: string }) {
  const colorMap: Record<string, string> = {
    AUTO:       "bg-blue-500/20 text-blue-300 border-blue-500/30",
    RELIC:      "bg-amber-500/20 text-amber-300 border-amber-500/30",
    AUTO_RELIC: "bg-purple-500/20 text-purple-300 border-purple-500/30",
    PATCH:      "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    RC:         "bg-rose-500/20 text-rose-300 border-rose-500/30",
    BASE:       "bg-slate-500/20 text-slate-300 border-slate-500/30",
  };
  const classes =
    colorMap[type] ?? "bg-slate-500/20 text-slate-300 border-slate-500/30";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border ${classes}`}>
      {type.replace(/_/g, " ")}
    </span>
  );
}

// ─── VERIFICATION BADGE ───────────────────────────────────────────────────────
// Every logged gel is reviewed by the developer at /admin/gels before it's
// trusted — this reflects that review state wherever a logged gel is shown.

export type DuplicateFlag = "NONE" | "PENDING" | "VERIFIED_DUPLICATE" | "CLAIMING";

export function VerificationBadge({
  isVerified,
  duplicateFlag,
}: {
  isVerified: boolean;
  // A DuplicateGelFile is open or resolved against this gel — see
  // prisma/schema.prisma's DuplicateGelFile. "VERIFIED_DUPLICATE" and
  // "CLAIMING" replace the normal badge entirely; "PENDING" adds a
  // second tag alongside it.
  duplicateFlag?: DuplicateFlag;
}) {
  if (duplicateFlag === "VERIFIED_DUPLICATE") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border bg-red-500/15 text-red-300 border-red-500/30 whitespace-nowrap">
        Verified Duplicate
      </span>
    );
  }

  if (duplicateFlag === "CLAIMING") {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border bg-purple-500/15 text-purple-300 border-purple-500/30 whitespace-nowrap">
        Verifying
      </span>
    );
  }

  return (
    <>
      {isVerified ? (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border bg-emerald-500/15 text-emerald-300 border-emerald-500/30 whitespace-nowrap">
          Verified
        </span>
      ) : (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border bg-amber-500/15 text-amber-300 border-amber-500/30 whitespace-nowrap">
          Not Verified
        </span>
      )}
      {duplicateFlag === "PENDING" && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border bg-orange-500/15 text-orange-300 border-orange-500/30 whitespace-nowrap">
          Possible Duplicate
        </span>
      )}
    </>
  );
}

// ─── HEART BUTTON ─────────────────────────────────────────────────────────────

function HeartButton({
  liked, count, onToggle, isLoading, className = "",
}: {
  liked: boolean;
  count: number;
  onToggle: (e: React.MouseEvent) => void;
  isLoading: boolean;
  // Extra classes merged onto the button itself — lets a mobile-only call
  // site add invisible tap-padding (e.g. "p-2 -m-2") to grow the real hit
  // box without touching the icon's own visible size, since a wrapping
  // <div> can't enlarge a <button>'s hit area the way padding on the
  // button itself can.
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={isLoading}
      aria-label={liked ? "Unlike this card" : "Like this card"}
      className={`flex items-center gap-1 group/heart disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      <motion.div animate={{ scale: liked ? [1, 1.3, 1] : 1 }} transition={{ duration: 0.25 }}>
        {liked ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-red-500">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        ) : (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-slate-500 group-hover/heart:text-red-400 transition-colors duration-150">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        )}
      </motion.div>
      <span className={`text-[11px] font-semibold tabular-nums min-w-[12px] transition-colors duration-150 ${liked ? "text-red-400" : "text-slate-500 group-hover/heart:text-red-400"}`}>
        {count > 0 ? count : ""}
      </span>
    </button>
  );
}

// ─── CARD HISTORY DRAWER ──────────────────────────────────────────────────────

function CardHistoryDrawer({ history }: { history: CardHistoryEvent[] }) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="overflow-hidden"
    >
      <div className="px-4 pb-4 pt-2 bg-slate-900/60 border-t border-slate-700/30">
        <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-3">
          Card History
        </p>
        {history.length === 0 ? (
          <p className="text-xs text-slate-600 italic">No recorded history for this card yet.</p>
        ) : (
          <div className="relative pl-4">
            <div className="absolute left-[7px] top-1 bottom-1 w-px bg-slate-700/60" />
            <div className="space-y-3">
              {history.map((event) => {
                const meta = EVENT_META[event.eventType];
                const dateStr = event.occurredAt
                  ? new Date(event.occurredAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
                  : null;
                return (
                  <div key={event.id} className="flex items-start gap-3 relative">
                    <div className={`mt-[3px] w-2.5 h-2.5 rounded-full shrink-0 -ml-4 ${meta.dotColor} ring-2 ring-slate-900`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs leading-snug">
                        <span className={`font-bold ${meta.color}`}>{event.displayName ?? event.username}</span>
                        <span className="text-slate-400"> — {meta.label}</span>
                        {event.note && <span className="text-slate-500 italic"> &bull; {event.note}</span>}
                      </p>
                      {dateStr && <p className="text-[11px] text-slate-600 mt-0.5">{dateStr}</p>}
                      {event.location && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-bold text-white">Location:</span> {event.location}
                        </p>
                      )}
                      {event.product && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-bold text-white">Product:</span> {event.product}
                        </p>
                      )}
                      {event.purchaseLocation && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-bold text-white">Source:</span> {event.purchaseLocation}
                        </p>
                      )}
                      {event.breakerName && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-bold text-white">Breaker:</span> {event.breakerName}
                        </p>
                      )}
                      {event.influencerHandle && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          <span className="font-bold text-white">Influencer:</span> {event.influencerHandle}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ─── LOGGED GELS MODAL ────────────────────────────────────────────────────────
// Opened by clicking a checklist row that has at least one logged gel. Lists
// every physical copy logged against that card (not just one), sorted
// serialized-first (ascending by serial number), then unserialized ones by
// when they were logged. Clicking one reveals its own full Card History via
// the same CardHistoryDrawer used elsewhere.
//
// What each list item actually displays here is intentionally minimal for
// now — a later step will flesh that out further.

function LoggedGelsModal({
  row,
  onClose,
  onOpenImage,
  onClaim,
}: {
  row: ChecklistRow | null;
  onClose: () => void;
  onOpenImage: (target: CardImageTarget) => void;
  // "Claim this card" next to VerificationBadge, shown for a sighting
  // (!gel.isInHand) row — see AddGelModal's claimPrefill.
  onClaim?: (prefill: ClaimPrefill) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <AnimatePresence>
      {row && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            aria-hidden="true"
          />

          {/* Panel */}
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.97 }}
            transition={{ duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="fixed inset-x-4 bottom-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 z-50 sm:w-full sm:max-w-lg max-h-[80vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-slate-900 border border-slate-700/60 shadow-2xl shadow-black/60"
            role="dialog"
            aria-modal="true"
            aria-label={`Logged gels for ${row.playerName}`}
          >
            <div className="h-1 w-full bg-gradient-to-r from-blue-500 via-violet-500 to-purple-600 rounded-t-2xl" />

            <div className="p-5 space-y-4">
              {/* Header */}
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-white truncate">{row.playerName}</h2>
                  {playerSubtitle(row) && (
                    <p className="text-xs text-slate-400 mt-0.5 truncate">{playerSubtitle(row)}</p>
                  )}
                  <p className="text-xs text-slate-500 mt-1">
                    {row.loggedGels.length} logged gel{row.loggedGels.length === 1 ? "" : "s"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors duration-150"
                  aria-label="Close"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Logged gels list */}
              <div className="space-y-2">
                {row.loggedGels.length === 0 ? (
                  <p className="text-sm text-slate-500 italic">No gels logged for this card yet.</p>
                ) : (
                  row.loggedGels.map((gel) => {
                    const isExpanded = expandedId === gel.id;
                    const label =
                      gel.serialNumber != null
                        ? `#${gel.serialNumber}${row.printRun ? ` / ${row.printRun}` : ""}`
                        : `Logged ${new Date(gel.loggedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;

                    const hasGelImage = Boolean(gel.cardFrontImageUrl || gel.cardBackImageUrl);

                    return (
                      <div key={gel.id} className="rounded-xl border border-slate-700/50 overflow-hidden">
                        {/*
                          A plain div (not <button>) — the image below is its
                          own <button>, and buttons can't nest inside buttons.
                        */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => setExpandedId(isExpanded ? null : gel.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setExpandedId(isExpanded ? null : gel.id);
                            }
                          }}
                          className="w-full flex items-center gap-3 px-3 py-2.5 bg-slate-800/60 hover:bg-slate-800 transition-colors duration-150 text-left cursor-pointer"
                        >
                          {/* Image */}
                          <div className="shrink-0">
                            {hasGelImage ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenImage({
                                    title: row.playerName,
                                    subtitle: label,
                                    imageUrl: gel.cardFrontImageUrl,
                                    cardBackImageUrl: gel.cardBackImageUrl,
                                    serialNumber: gel.serialNumber,
                                    printRun: row.printRun ?? null,
                                    loggedByName: gel.displayName ?? gel.username,
                                    loggedByHandle: gel.handle,
                                    isInHand: gel.isInHand,
                                    cardTemplateId: row.id,
                                    cardType: row.cardType,
                                    cardTier: row.cardTier,
                                    parallelType: row.parallelType ?? null,
                                    variationName: row.variationName ?? null,
                                    team: row.team ?? null,
                                    gelId: gel.id,
                                    gelUserId: gel.userId,
                                    acquisitionMethod: gel.acquisitionMethod,
                                    hitYear: gel.hitYear,
                                    hitMonth: gel.hitMonth,
                                    hitCity: gel.hitCity,
                                    hitCountry: gel.hitCountry,
                                    productType: gel.productType,
                                    productTypeOther: gel.productTypeOther,
                                    seller: gel.seller,
                                    purchaseLocation: gel.purchaseLocation,
                                    breakerName: gel.breakerName,
                                    influencerHandle: gel.influencerHandle,
                                    notes: gel.notes,
                                  });
                                }}
                                aria-label={`View card image for ${label}`}
                                title="View image"
                                className="cursor-zoom-in"
                              >
                                <Image
                                  src={gel.cardFrontImageUrl ?? gel.cardBackImageUrl!}
                                  alt={`${row.playerName} card photo`}
                                  width={32}
                                  height={44}
                                  className="w-8 h-11 object-cover rounded-sm border border-slate-700/50 shadow-sm hover:opacity-80 hover:border-slate-500 transition-all duration-150"
                                />
                              </button>
                            ) : (
                              <div className="w-8 h-11 rounded-sm border border-slate-700/40 bg-slate-900/60 flex items-center justify-center">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-600">
                                  <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                                  <circle cx="8.5" cy="8.5" r="1.5" />
                                  <polyline points="21 15 16 10 5 21" />
                                </svg>
                              </div>
                            )}
                          </div>

                          {/* Label + logged-by username */}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-slate-200 truncate">{label}</p>
                            <p className="text-xs text-slate-500 truncate">{gel.displayName ?? gel.username}</p>
                          </div>

                          <VerificationBadge isVerified={gel.isVerified} duplicateFlag={gel.duplicateFlag} />

                          {!gel.isInHand && onClaim && gel.serialNumber != null && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onClaim({
                                  cardOption: {
                                    id:            row.id,
                                    cardNumber:    row.cardNumber ?? "",
                                    playerName:    row.playerName,
                                    cardType:      row.cardType,
                                    cardTier:      row.cardTier,
                                    parallelType:  row.parallelType ?? null,
                                    printRun:      row.printRun ?? null,
                                    variationName: row.variationName ?? null,
                                    team:          row.team ?? null,
                                  },
                                  serialNumber: gel.serialNumber!,
                                });
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-700/60 hover:bg-slate-700 text-slate-200 text-[10px] font-medium border border-slate-600/50 hover:border-slate-500/60 whitespace-nowrap transition-all duration-150 shrink-0"
                            >
                              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 5v14M5 12h14" />
                              </svg>
                              Claim this card
                            </button>
                          )}

                          <motion.span
                            animate={{ rotate: isExpanded ? 180 : 0 }}
                            transition={{ duration: 0.2 }}
                            className="text-slate-500 shrink-0"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M6 9l6 6 6-6" />
                            </svg>
                          </motion.span>
                        </div>
                        <AnimatePresence>
                          {isExpanded && <CardHistoryDrawer key="history" history={gel.cardHistory} />}
                        </AnimatePresence>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ─── CARD IMAGE MODAL ─────────────────────────────────────────────────────────
// Opened by clicking the checklist row's thumbnail (the first-logged gel's
// front image). Shows that same gel's front and back images at full size.

// Generic enough to show any single physical card's images — the checklist
// row's own thumbnail (the first-logged gel) or one specific logged gel from
// the popup below. `subtitle` carries whatever distinguishes the two (the
// row's parallel/print-run for the former, that gel's serial/logged-date
// label for the latter).
export interface CardImageTarget {
  title: string;
  subtitle?: string | null;
  imageUrl: string | null;
  cardBackImageUrl: string | null;
  // Only ever set when opened from the "Recent Pulls" feed — drives the
  // serial/logged-by/ownership badge row next to the close button below,
  // and the "Claim this card" button when !isInHand.
  serialNumber?: number | null;
  printRun?: number | null;
  loggedByName?: string | null;
  loggedByHandle?: string | null;
  isInHand?: boolean;
  // Card identity, for the "Claim this card" button — enough to build a
  // ChecklistCardOption/ClaimPrefill for AddGelModal. Same Recent-Pulls-only
  // scope as the fields above.
  cardTemplateId?: string;
  cardType?: string;
  cardTier?: string;
  parallelType?: string | null;
  variationName?: string | null;
  team?: string | null;
  // The specific viewed gel's own id/owner/acquisition method — drives the
  // "..." menu ("Did you buy/pull this?", see onCoOwnClaim below). Set
  // whenever the target came from a real logged gel (Recent Pulls or the
  // Logged Gels/Card History popup) — not from the checklist row's own
  // thumbnail click, which doesn't map to one definite gel.
  gelId?: string;
  gelUserId?: string;
  acquisitionMethod?: string | null;
  // Hit-context info — shown as a block under the title/subtitle, above
  // the Front/Back images, whenever the target came from a real logged
  // gel (same Recent-Pulls/Logged-Gels-popup scope as the fields above).
  // Same fields/labels as GelCard's own info block in YourGels.tsx.
  hitYear?: number | null;
  hitMonth?: number | null;
  hitCity?: string | null;
  hitCountry?: string | null;
  productType?: string | null;
  productTypeOther?: string | null;
  seller?: string | null;
  purchaseLocation?: string | null;
  breakerName?: string | null;
  influencerHandle?: string | null;
  notes?: string | null;
}

export function CardImageModal({
  target,
  onClose,
  onClaim,
  onCoOwnClaim,
}: {
  target: CardImageTarget | null;
  onClose: () => void;
  // "Recent Pulls" only (gated on loggedByName, same as the ownership
  // badge below) — opens AddGelModal pre-filled to claim this sighting
  // as the viewer's own card. Omit to hide the button entirely.
  onClaim?: (prefill: ClaimPrefill) => void;
  // "..." menu's "Did you buy/pull this?" — opens AddGelModal pre-filled
  // to co-claim this gel (see CoOwnPrefill). Omit to hide the menu
  // entirely (it's also hidden whenever gelUserId isn't set, or is the
  // viewer's own).
  onCoOwnClaim?: (prefill: CoOwnPrefill) => void;
}) {
  const hasImage = Boolean(target?.imageUrl || target?.cardBackImageUrl);

  // ── Hit-context info block — same fields/labels as GelCard's own info
  // block in YourGels.tsx, just read from `target` instead of a GelEntry.
  const hitDate =
    target?.hitYear && target?.hitMonth
      ? `${new Date(target.hitYear, target.hitMonth - 1).toLocaleString("default", { month: "short" })} ${target.hitYear}`
      : target?.hitYear
      ? String(target.hitYear)
      : null;
  const hitLocationParts = [target?.hitCity, target?.hitCountry].filter(Boolean);
  const hitLocation = hitLocationParts.length > 0 ? hitLocationParts.join(", ") : null;
  const hitProductLabel = target?.productType ? getProductLabel(target.productType, target.productTypeOther ?? null) : null;
  const isPulled = target?.acquisitionMethod === "PULLED";
  const isOwnGelTarget = target?.isInHand !== false;

  const { data: session } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [menuOpen]);

  // Reset whenever a different gel is viewed, so the menu never stays
  // open across targets — the "adjust state during render" pattern
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  // rather than an effect, since two different GelCard buttons can call
  // setImageTarget directly without this component ever unmounting.
  const [lastTargetGelId, setLastTargetGelId] = useState(target?.gelId);
  if (target?.gelId !== lastTargetGelId) {
    setLastTargetGelId(target?.gelId);
    setMenuOpen(false);
  }

  const canCoOwnClaim =
    Boolean(onCoOwnClaim) &&
    Boolean(target?.gelId) &&
    Boolean(target?.gelUserId) &&
    target?.gelUserId !== session?.user?.id;

  function handleCoOwnClick(acquisitionMethod: "PULLED" | "BOUGHT") {
    if (!onCoOwnClaim || !target?.gelId || !target.cardTemplateId) return;
    onCoOwnClaim({
      cardOption: {
        id:            target.cardTemplateId,
        cardNumber:    "",
        playerName:    target.title,
        cardType:      target.cardType ?? "",
        cardTier:      target.cardTier,
        parallelType:  target.parallelType ?? null,
        printRun:      target.printRun ?? null,
        variationName: target.variationName ?? null,
        team:          target.team ?? null,
      },
      serialNumber: target.serialNumber ?? null,
      acquisitionMethod,
      targetGelId: target.gelId,
    });
    setMenuOpen(false);
    onClose();
  }

  return (
    <AnimatePresence>
      {target && hasImage && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm"
            aria-hidden="true"
          />

          {/* Panel */}
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.97 }}
            transition={{ duration: 0.3, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="fixed inset-x-4 bottom-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 z-[60] sm:w-full sm:max-w-2xl max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-slate-900 border border-slate-700/60 shadow-2xl shadow-black/60"
            role="dialog"
            aria-modal="true"
            aria-label={`Card image for ${target.title}`}
          >
            <div className="h-1 w-full bg-gradient-to-r from-blue-500 via-violet-500 to-purple-600 rounded-t-2xl" />

            <div className="p-5 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-white truncate">{target.title}</h2>
                  {target.subtitle && (
                    <p className="text-xs text-slate-400 mt-0.5 truncate">{target.subtitle}</p>
                  )}
                </div>

                {/* "Recent Pulls" only — the same serial/logged-by/ownership
                    badges shown on the card itself, next to the close button */}
                {(target.serialNumber != null || target.loggedByName) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {target.serialNumber != null && (
                      <span className="px-2 py-0.5 rounded-md bg-black/70 text-xs font-bold text-white border border-white/10 whitespace-nowrap">
                        #{target.serialNumber}
                        {target.printRun ? ` / ${target.printRun}` : ""}
                      </span>
                    )}
                    {/* "Recent Pulls" only — who logged it and whether it's
                        their own gel or a reported sighting. Links to their
                        public profile. */}
                    {target.loggedByName && (
                      <>
                        {target.loggedByHandle ? (
                          <Link
                            href={`/u/${target.loggedByHandle}`}
                            className="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] font-semibold text-slate-200 border border-white/10 hover:bg-slate-700 hover:text-white transition-colors whitespace-nowrap"
                          >
                            {target.loggedByName}
                          </Link>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] font-semibold text-slate-200 border border-white/10 whitespace-nowrap">
                            {target.loggedByName}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold text-white whitespace-nowrap uppercase ${
                            target.isInHand ? "bg-emerald-600/90" : "bg-amber-600/90"
                          }`}
                        >
                          {target.isInHand ? "Own Gel" : "Someone Else's"}
                        </span>
                        {!target.isInHand && onClaim && target.cardTemplateId && target.serialNumber != null && (
                          <button
                            type="button"
                            onClick={() => {
                              onClaim({
                                cardOption: {
                                  id:            target.cardTemplateId!,
                                  cardNumber:    "",
                                  playerName:    target.title,
                                  cardType:      target.cardType ?? "",
                                  cardTier:      target.cardTier,
                                  parallelType:  target.parallelType ?? null,
                                  printRun:      target.printRun ?? null,
                                  variationName: target.variationName ?? null,
                                  team:          target.team ?? null,
                                },
                                serialNumber: target.serialNumber!,
                              });
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-700/60 hover:bg-slate-700 text-slate-200 text-[11px] font-medium border border-slate-600/50 hover:border-slate-500/60 whitespace-nowrap transition-all duration-150"
                          >
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 5v14M5 12h14" />
                            </svg>
                            Claim this card
                          </button>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1 shrink-0">
                  {canCoOwnClaim && (
                    <div ref={menuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setMenuOpen((prev) => !prev)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors duration-150"
                        aria-label="More options"
                        aria-haspopup="menu"
                      >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                          <circle cx="5" cy="12" r="2" />
                          <circle cx="12" cy="12" r="2" />
                          <circle cx="19" cy="12" r="2" />
                        </svg>
                      </button>
                      {menuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 mt-1 w-52 rounded-xl bg-slate-800 border border-slate-700/60 shadow-xl overflow-hidden z-10"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => handleCoOwnClick("BOUGHT")}
                            className="w-full text-left px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 transition-colors"
                          >
                            Did you buy this?
                          </button>
                          {target.acquisitionMethod !== "PULLED" && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => handleCoOwnClick("PULLED")}
                              className="w-full text-left px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 transition-colors"
                            >
                              Did you pull this?
                            </button>
                          )}
                          <Link
                            href="/contact#email"
                            role="menuitem"
                            onClick={() => setMenuOpen(false)}
                            className="block w-full text-left px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 transition-colors"
                          >
                            Report this gel
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors duration-150"
                    aria-label="Close"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              {(hitDate || hitLocation || hitProductLabel || target.purchaseLocation || target.acquisitionMethod || target.notes) && (
                <div className="space-y-1 pb-3 border-b border-slate-700/50">
                  {hitDate && (
                    <p className="text-[11px] text-slate-500">
                      <span className="font-bold text-white">Pulled:</span> {hitDate}
                    </p>
                  )}
                  {hitLocation && (
                    <p className="text-[11px] text-slate-500">
                      <span className="font-bold text-white">Location:</span> {hitLocation}
                    </p>
                  )}
                  {hitProductLabel && (
                    <p className="text-[11px] text-slate-500">
                      <span className="font-bold text-white">Product:</span> {hitProductLabel}
                    </p>
                  )}
                  {target.purchaseLocation && (
                    <p className="text-[11px] text-slate-500">
                      <span className="font-bold text-white">Source:</span> {target.purchaseLocation}
                    </p>
                  )}
                  {/* "Someone Else's Gel" — labeled "Where:" (where the
                      sighting was seen), using the readable
                      ACQUISITION_LABELS mapping instead of the raw enum
                      value — same as GelCard's own info block. */}
                  {!isOwnGelTarget && target.acquisitionMethod && (
                    <p className="text-[11px] text-slate-500">
                      <span className="font-bold text-white">Where:</span>{" "}
                      {ACQUISITION_LABELS[target.acquisitionMethod] ?? target.acquisitionMethod}
                      {target.seller ? ` from ${target.seller}` : ""}
                      {target.breakerName ? ` — ${target.breakerName}` : ""}
                      {target.influencerHandle ? ` — ${target.influencerHandle}` : ""}
                    </p>
                  )}
                  {/* Own gel — suppressed when PULLED, same as GelCard. */}
                  {isOwnGelTarget && !isPulled && target.acquisitionMethod && (
                    <p className="text-[11px] text-slate-500 capitalize">
                      {target.acquisitionMethod.toLowerCase()}
                      {target.seller ? ` from ${target.seller}` : ""}
                      {target.breakerName ? ` — ${target.breakerName}` : ""}
                    </p>
                  )}
                  {target.notes && (
                    <p className="text-[11px] text-slate-500 italic">
                      {target.notes}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {target.imageUrl && (
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Front</p>
                    {/* aspect-[5/7] — same standard trading-card proportions
                        convention as GelCard in YourGels.tsx, since a user
                        photo's real dimensions aren't known ahead of time. */}
                    <div className="relative aspect-[5/7] rounded-lg border border-slate-700/50 overflow-hidden bg-slate-950">
                      <Image src={target.imageUrl} alt={`${target.title} card front`} fill sizes="(max-width: 640px) 90vw, 400px" className="object-contain" />
                    </div>
                  </div>
                )}
                {target.cardBackImageUrl && (
                  <div>
                    <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">Back</p>
                    <div className="relative aspect-[5/7] rounded-lg border border-slate-700/50 overflow-hidden bg-slate-950">
                      <Image src={target.cardBackImageUrl} alt={`${target.title} card back`} fill sizes="(max-width: 640px) 90vw, 400px" className="object-contain" />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ─── SEARCH BAR ───────────────────────────────────────────────────────────────

function SearchBar({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative w-full sm:flex-1 sm:min-w-[180px]">
      <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8" />
        <path d="M21 21l-4.35-4.35" />
      </svg>
      <input
        type="text"
        placeholder="Search players..."
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-800/60 border border-slate-700/50 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/30 transition-all duration-150"
      />
    </div>
  );
}

// ─── FILTER SELECT ────────────────────────────────────────────────────────────

function FilterSelect({ value, onChange, options, placeholder }: {
  value: string;
  onChange: (v: string) => void;
  options: { label: string; value: string }[];
  placeholder: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-800/60 border border-slate-700/50 text-sm text-slate-200 focus:outline-none focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/30 transition-all duration-150 cursor-pointer"
      aria-label={placeholder}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value} className="bg-slate-900">{o.label}</option>
      ))}
    </select>
  );
}

// ─── PAGINATION ───────────────────────────────────────────────────────────────

function Pagination({ meta, onPageChange }: { meta: ChecklistMeta; onPageChange: (page: number) => void }) {
  if (meta.totalPages <= 1) return null;
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pt-4 border-t border-slate-700/50">
      <p className="text-xs text-slate-500 tabular-nums">
        Showing{" "}
        <span className="text-slate-300 font-medium">
          {(meta.page - 1) * meta.pageSize + 1}–{Math.min(meta.page * meta.pageSize, meta.total)}
        </span>{" "}
        of <span className="text-slate-300 font-medium">{meta.total.toLocaleString()}</span> cards
      </p>
      <div className="flex items-center gap-1.5">
        <button onClick={() => onPageChange(meta.page - 1)} disabled={meta.page <= 1} className="p-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-slate-400 hover:text-white hover:border-slate-600 disabled:opacity-30 disabled:cursor-not-allowed transition-all duration-150" aria-label="Previous page">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <span className="px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 text-xs text-slate-300 tabular-nums font-medium">{meta.page} / {meta.totalPages}</span>
        <button onClick={() => onPageChange(meta.page + 1)} disabled={meta.page >= meta.totalPages} className="p-2 rounded-lg bg-slate-800/60 border border-slate-700/50 text-slate-400 hover:text-white hover:border-slate-600 disabled:opacity-30 disabled:cursor-not-allowed transition-all duration-150" aria-label="Next page">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      </div>
    </div>
  );
}

// ─── VARIANT SUB-ROW ──────────────────────────────────────────────────────────
// One parallel/variant of a grouped checklist row, shown nested beneath it
// once expanded. A trimmed-down version of ChecklistRowItem — no image
// column (the group header's image stands in for all of them) and no
// left-padding trick, since there's no Team column to align with.

function VariantSubRow({
  row, setId, category, onAddGelClick, onOpenHistory, onOpenImage,
}: {
  row: ChecklistRow;
  setId: string;
  category: string;
  onAddGelClick: (option: ChecklistCardOption) => void;
  onOpenHistory: (row: ChecklistRow) => void;
  onOpenImage: (row: ChecklistRow) => void;
}) {
  const [liked, setLiked]             = useState(row.isLikedByUser);
  const [likeCount, setLikeCount]     = useState(row.likeCount);
  const [likeLoading, setLikeLoading] = useState(false);

  async function handleLikeToggle(e: React.MouseEvent) {
    e.stopPropagation();
    const prevLiked = liked;
    const prevCount = likeCount;
    setLiked(!prevLiked);
    setLikeCount(prevLiked ? Math.max(prevCount - 1, 0) : prevCount + 1);
    setLikeLoading(true);
    try {
      const res = await fetch(`/api/sets/${setId}/cards/${row.id}/like`, { method: "POST" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setLiked(data.liked);
      setLikeCount(data.likeCount);
    } catch {
      setLiked(prevLiked);
      setLikeCount(prevCount);
    } finally {
      setLikeLoading(false);
    }
  }

  function handleAddGelClick(e: React.MouseEvent) {
    e.stopPropagation();
    onAddGelClick({
      id:            row.id,
      cardNumber:    row.cardNumber ?? "",
      playerName:    row.playerName,
      cardType:      row.cardType,
      cardTier:      row.cardTier,
      parallelType:  row.parallelType ?? null,
      printRun:      row.printRun ?? null,
      variationName: row.variationName ?? null,
      team:          row.team ?? null,
    });
  }

  const isOwned    = row.status === "Owned";
  const isSurfaced = row.status === "Surfaced";
  const subtitle   = playerSubtitle(row);
  const hasGels    = row.gelsPulled > 0;

  return (
    <>
      {/* Desktop — unchanged from before this file's mobile pass */}
      <div
        onClick={hasGels ? () => onOpenHistory(row) : undefined}
        className={`
          hidden md:flex items-center gap-3 pl-[66px] pr-4 py-2
          border-t border-slate-800/60
          transition-colors duration-150 select-none
          ${hasGels ? "cursor-pointer" : "cursor-default"}
          ${isOwned    ? "bg-emerald-950/20 hover:bg-emerald-950/40" : ""}
          ${isSurfaced ? "bg-amber-950/10 hover:bg-amber-950/20"     : ""}
        `}
      >
        <HeartButton liked={liked} count={likeCount} onToggle={handleLikeToggle} isLoading={likeLoading} />

        {row.imageUrl ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onOpenImage(row); }}
            aria-label={`View card image for ${subtitle ?? row.playerName}`}
            title="View image"
            className="cursor-zoom-in shrink-0"
          >
            <Image src={row.imageUrl} alt={row.playerName} width={CHECKLIST_THUMB_WIDTH} height={CHECKLIST_THUMB_HEIGHT} className="w-6 h-8 object-cover rounded-sm border border-slate-700/50" />
          </button>
        ) : (
          <div className="w-6 h-8 shrink-0" />
        )}

        <div className="flex-1 min-w-0">
          <p className="text-xs text-slate-300 truncate">{subtitle ?? "—"}</p>
        </div>

        <CardTypeBadge type={category === "TCG" ? row.cardTier : row.cardType} />

        <div className="flex items-center gap-1.5 w-16 justify-start">
          <GelsCell gelsPulled={row.gelsPulled} printRun={row.combinedPrintRun ?? row.printRun} />
        </div>

        <button
          type="button"
          onClick={handleAddGelClick}
          aria-label={`Add a gel for ${subtitle ?? row.playerName}`}
          title="Log a Gel"
          className="flex items-center justify-center w-6 h-6 rounded-md bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/25 hover:border-blue-400/50 hover:text-blue-300 active:scale-95 transition-all duration-150 shrink-0"
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>

      {/* Mobile — condensed sub-card, border-left accent instead of the
          desktop pl-[66px] trick to read as nested under its parent card */}
      <div
        onClick={hasGels ? () => onOpenHistory(row) : undefined}
        className={`
          md:hidden flex items-center gap-2.5 ml-4 pl-3 pr-2 py-2 mt-1.5
          border-l-2 border-slate-700/50 rounded-r-lg
          transition-colors duration-150 select-none
          ${hasGels ? "cursor-pointer" : "cursor-default"}
          ${isOwned    ? "bg-emerald-950/20" : ""}
          ${isSurfaced ? "bg-amber-950/10"   : ""}
        `}
      >
        <HeartButton
          liked={liked}
          count={likeCount}
          onToggle={handleLikeToggle}
          isLoading={likeLoading}
          className="p-1.5 -m-1.5"
        />

        {row.imageUrl ? (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onOpenImage(row); }}
            aria-label={`View card image for ${subtitle ?? row.playerName}`}
            title="View image"
            className="cursor-zoom-in shrink-0"
          >
            <Image src={row.imageUrl} alt={row.playerName} width={CHECKLIST_THUMB_WIDTH} height={CHECKLIST_THUMB_HEIGHT} className="w-6 h-8 object-cover rounded-sm border border-slate-700/50" />
          </button>
        ) : (
          <div className="w-6 h-8 shrink-0" />
        )}

        <div className="flex-1 min-w-0">
          <p className="text-xs text-slate-300 truncate">{subtitle ?? "—"}</p>
          <div className="flex items-center gap-1.5 flex-wrap mt-1">
            <CardTypeBadge type={category === "TCG" ? row.cardTier : row.cardType} />
            <GelsCell gelsPulled={row.gelsPulled} printRun={row.combinedPrintRun ?? row.printRun} />
          </div>
        </div>

        <button
          type="button"
          onClick={handleAddGelClick}
          aria-label={`Add a gel for ${subtitle ?? row.playerName}`}
          title="Log a Gel"
          className="flex items-center justify-center w-10 h-10 rounded-md bg-blue-500/10 border border-blue-500/20 text-blue-400 active:scale-95 transition-all duration-150 shrink-0"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
      </div>
    </>
  );
}

// ─── VARIANTS DRAWER ──────────────────────────────────────────────────────────
// Lazy-fetches and shows every row sharing the parent row's cardNumber —
// reuses the same height-animation pattern as CardHistoryDrawer above
// (plain inline AnimatePresence, no fixed-position modal) since that's the
// pattern already proven to render reliably in this file.

function VariantsDrawer({
  row, setId, category, generation, onAddGelClick, onOpenHistory, onOpenImage,
}: {
  row: ChecklistRow;
  setId: string;
  category: string;
  generation: number;
  onAddGelClick: (option: ChecklistCardOption) => void;
  onOpenHistory: (row: ChecklistRow) => void;
  onOpenImage: (row: ChecklistRow) => void;
}) {
  const [variants, setVariants] = useState<ChecklistRow[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    (async () => {
      try {
        const params = new URLSearchParams({ cardNumber: row.cardNumber ?? "" });
        const res = await fetch(`/api/sets/${setId}/checklist/variants?${params.toString()}`);
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) setVariants(data.rows ?? []);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // Re-fetches whenever `generation` bumps (any checklist row changed —
    // e.g. a gel was just logged against one of these variants) so this
    // stays accurate without requiring the row to be collapsed/reopened.
  }, [row.cardNumber, setId, generation]);

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2, ease: [0.25, 0.46, 0.45, 0.94] }}
      className="overflow-hidden"
    >
      {isLoading && !variants ? (
        <div className="py-3 pl-3 md:pl-[66px] text-xs text-slate-500">Loading variants...</div>
      ) : (
        (variants ?? []).map((v) => (
          <VariantSubRow
            key={v.id}
            row={v}
            setId={setId}
            category={category}
            onAddGelClick={onAddGelClick}
            onOpenHistory={onOpenHistory}
            onOpenImage={onOpenImage}
          />
        ))
      )}
    </motion.div>
  );
}

// ─── ROW ──────────────────────────────────────────────────────────────────────

// The md+ grid template for both the header and each row — must stay
// IDENTICAL between the two (see the module-level alignment note above) and
// must switch in lockstep with whether the Team column is shown at all.
// When Team is hidden (no checklist card in this set has a team — e.g.
// Entertainment/TCG sets), its 1.3fr share folds into Player instead of
// leaving a gap.
function gridColsClass(showTeam: boolean): string {
  return showTeam
    ? "grid-cols-[30px_36px_90px_4fr_1fr_96px_40px] md:grid-cols-[30px_36px_90px_1.2fr_1.3fr_0.75fr_96px_40px_100px]"
    : "grid-cols-[30px_36px_90px_4fr_1fr_96px_40px] md:grid-cols-[30px_36px_90px_1.8fr_0.75fr_96px_40px_100px]";
}

function ChecklistRowItem({
  row, setId, index, showTeam, category, generation, onAddGelClick, onOpenHistory, onOpenImage,
}: {
  row: ChecklistRow;
  setId: string;
  index: number;
  showTeam: boolean;
  category: string; // "SPORTS" | "ENTERTAINMENT" | "TCG"
  generation: number;
  onAddGelClick: (option: ChecklistCardOption) => void;
  onOpenHistory: (row: ChecklistRow) => void;
  onOpenImage: (row: ChecklistRow) => void;
}) {
  const [liked, setLiked]             = useState(row.isLikedByUser);
  const [likeCount, setLikeCount]     = useState(row.likeCount);
  const [likeLoading, setLikeLoading] = useState(false);
  const [variantsExpanded, setVariantsExpanded] = useState(false);

  const variantCount = row.variantCount ?? 1;
  const hasVariants   = variantCount > 1;

  async function handleLikeToggle(e: React.MouseEvent) {
    e.stopPropagation();
    const prevLiked = liked;
    const prevCount = likeCount;
    setLiked(!prevLiked);
    setLikeCount(prevLiked ? Math.max(prevCount - 1, 0) : prevCount + 1);
    setLikeLoading(true);
    try {
      const res = await fetch(`/api/sets/${setId}/cards/${row.id}/like`, { method: "POST" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setLiked(data.liked);
      setLikeCount(data.likeCount);
    } catch {
      setLiked(prevLiked);
      setLikeCount(prevCount);
    } finally {
      setLikeLoading(false);
    }
  }

  function handleAddGelClick(e: React.MouseEvent) {
    e.stopPropagation();
    // A grouped row has no single "the" variant to log a gel against —
    // expand it so the specific parallel/variant can be picked from its
    // own, already-working Add a Gel button instead.
    if (hasVariants) {
      setVariantsExpanded((prev) => !prev);
      return;
    }
    onAddGelClick({
      id:            row.id,
      cardNumber:    row.cardNumber ?? "",
      playerName:    row.playerName,
      cardType:      row.cardType,
      cardTier:      row.cardTier,
      parallelType:  row.parallelType ?? null,
      printRun:      row.printRun ?? null,
      variationName: row.variationName ?? null,
      team:          row.team ?? null,
    });
  }

  const isOwned    = row.status === "Owned";
  const isSurfaced = row.status === "Surfaced";
  const subtitle   = playerSubtitle(row);
  const hasGels    = row.gelsPulled > 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, delay: index * 0.015 }}
      className={isOwned ? "bg-emerald-950/20" : isSurfaced ? "bg-amber-950/10" : ""}
    >
      {/*
        Grid layout for ChecklistRowItem — see gridColsClass() above.
        No. is 90px (not narrower) so longer card numbers like "AHP-IBL-01" display in full.
        Mobile (up to sm): Likes (30px) | Image (36px) | No. (90px) | Player (4fr) | Type (1fr) | Status (96px) | Add a Gel (40px)
        Medium+ (md+), showTeam: Likes (30px) | Image (36px) | No. (90px) | Player (1.2fr) | Team (1.3fr) | Type (0.75fr) | Status (96px) | Add a Gel (40px) | Notes (100px)
        Medium+ (md+), !showTeam: Team's track is dropped; Player (1.8fr) | Type (0.75fr) instead
      */}
      <div
        // row.gelsPulled/loggedGels are combined across every variant for a
        // grouped row (see the Gels column note below), but row.loggedGels
        // itself only ever holds this one representative row's own logged
        // gels — opening its history modal here could look emptier than
        // the shown count. Expand instead, so the actual gel is reached
        // through whichever variant sub-row it really belongs to.
        onClick={hasVariants ? () => setVariantsExpanded((prev) => !prev) : hasGels ? () => onOpenHistory(row) : undefined}
        className={`
          hidden md:grid items-center gap-x-2 px-4 py-3
          ${gridColsClass(showTeam)}
          transition-colors duration-150 select-none
          ${hasGels || hasVariants ? "cursor-pointer" : "cursor-default"}
          ${isOwned    ? "hover:bg-emerald-950/40" : ""}
          ${isSurfaced ? "hover:bg-amber-950/20"   : ""}
          ${!isOwned && !isSurfaced && (hasGels || hasVariants) ? "hover:bg-slate-800/60" : ""}
        `}
      >
        {/* Likes */}
        <div className="flex items-center">
          <HeartButton liked={liked} count={likeCount} onToggle={handleLikeToggle} isLoading={likeLoading} />
        </div>

        {/* Image */}
        <div className="flex items-center">
          {row.imageUrl ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenImage(row);
              }}
              aria-label={`View card image for ${row.playerName}`}
              title="View image"
              className="cursor-zoom-in"
            >
              <Image
                src={row.imageUrl}
                alt={row.playerName}
                width={CHECKLIST_THUMB_WIDTH}
                height={CHECKLIST_THUMB_HEIGHT}
                className="w-7 h-9 object-cover rounded-sm border border-slate-700/50 shadow-sm hover:opacity-80 hover:border-slate-500 transition-all duration-150"
              />
            </button>
          ) : (
            <div className="w-7 h-9 rounded-sm border border-slate-700/40 bg-slate-800/60 flex items-center justify-center">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-600">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </div>
          )}
        </div>

        {/* Card No. */}
        <div className="min-w-0">
          <p className="text-xs text-slate-400 tabular-nums font-mono truncate">
            {row.cardNumber ?? "—"}
          </p>
        </div>

        {/* Player + Parallel — left padding shifts this column right, independent of the Player/Type track widths */}
        <div className="min-w-0 pl-[54px] flex items-center gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-200 truncate leading-tight">
              {row.playerName}
            </p>
            {/* A grouped row's full subtitle would just be whichever
                variant happens to be the representative (e.g. its
                highest-print parallel) — misleading as a label for the
                whole group, so parallel/print-run are hidden here;
                expanding shows every variant's own. The variation name
                (e.g. "Clay Court Masters") is a property of the base card
                itself, not any one parallel, so it still shows. */}
            {hasVariants
              ? row.variationName && (
                  <p className="text-[10px] text-slate-500 italic truncate">{row.variationName}</p>
                )
              : subtitle && (
                  <p className="text-[10px] text-slate-500 italic truncate">{subtitle}</p>
                )}
          </div>
          {hasVariants && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setVariantsExpanded((prev) => !prev); }}
              aria-label={variantsExpanded ? "Hide variants" : "Show variants"}
              aria-expanded={variantsExpanded}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-slate-700/50 border border-slate-600/50 text-[11px] font-semibold text-slate-300 hover:bg-slate-700 hover:text-white transition-colors duration-150 shrink-0"
            >
              {variantCount} variants
              <motion.span animate={{ rotate: variantsExpanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </motion.span>
            </button>
          )}
        </div>

        {/* Team — hidden below md, and entirely omitted when no card in this set has one */}
        {showTeam && (
          <div className="min-w-0 hidden md:block">
            <p className="text-xs text-slate-400 truncate">{row.team ?? "—"}</p>
          </div>
        )}

        {/* Type (Sports/Entertainment) / Rarity (TCG) */}
        <div className="flex items-center justify-start">
          <CardTypeBadge type={category === "TCG" ? row.cardTier : row.cardType} />
        </div>

        {/* Gels pulled / print run + "view details" hint */}
        <div className="flex items-center justify-start gap-1.5">
          <GelsCell gelsPulled={row.gelsPulled} printRun={row.combinedPrintRun ?? row.printRun} />
          {hasGels && (
            <span className="text-slate-600 shrink-0" aria-hidden="true">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </span>
          )}
        </div>

        {/* Add a Gel button */}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={handleAddGelClick}
            aria-label={`Add a gel for ${row.playerName}`}
            title="Log a Gel"
            className="flex items-center justify-center w-6 h-6 rounded-md bg-blue-500/10 border border-blue-500/20 text-blue-400 hover:bg-blue-500/25 hover:border-blue-400/50 hover:text-blue-300 active:scale-95 transition-all duration-150"
          >
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        </div>

        {/* Notes — hidden below md; extra left padding widens the gap from Add a Gel */}
        <div className="min-w-0 hidden md:block pl-3">
          <p className="text-[10px] text-slate-500 italic truncate" title={row.notes ?? ""}>
            {row.notes ? row.notes : "—"}
          </p>
        </div>
      </div>

      {/* Mobile card — Team/Notes are no longer hidden here since vertical
          space is cheap; the actual mobile constraint was horizontal width,
          not information density. Same tap-to-expand/open-history logic as
          the desktop grid row above, just laid out as a stacked card. */}
      <div
        onClick={hasVariants ? () => setVariantsExpanded((prev) => !prev) : hasGels ? () => onOpenHistory(row) : undefined}
        className={`
          md:hidden rounded-xl border border-slate-700/50 px-3 py-3
          transition-colors duration-150 select-none
          ${hasGels || hasVariants ? "cursor-pointer active:bg-slate-800/60" : "cursor-default"}
          ${isOwned    ? "bg-emerald-950/20" : ""}
          ${isSurfaced ? "bg-amber-950/10"   : ""}
        `}
      >
        <div className="flex items-start gap-3">
          {row.imageUrl ? (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onOpenImage(row); }}
              aria-label={`View card image for ${row.playerName}`}
              title="View image"
              className="cursor-zoom-in shrink-0"
            >
              <Image src={row.imageUrl} alt={row.playerName} width={CHECKLIST_THUMB_WIDTH} height={CHECKLIST_THUMB_HEIGHT} className="w-10 h-[52px] object-cover rounded-sm border border-slate-700/50 shadow-sm" />
            </button>
          ) : (
            <div className="w-10 h-[52px] shrink-0 rounded-sm border border-slate-700/40 bg-slate-800/60 flex items-center justify-center">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-slate-600">
                <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-slate-400 tabular-nums font-mono">{row.cardNumber ?? "—"}</p>
                <p className="text-sm font-semibold text-slate-200 truncate leading-tight">{row.playerName}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <HeartButton liked={liked} count={likeCount} onToggle={handleLikeToggle} isLoading={likeLoading} className="p-2 -m-2" />
                <button
                  type="button"
                  onClick={handleAddGelClick}
                  aria-label={`Add a gel for ${row.playerName}`}
                  title="Log a Gel"
                  className="flex items-center justify-center w-10 h-10 rounded-md bg-blue-500/10 border border-blue-500/20 text-blue-400 active:scale-95 transition-all duration-150 shrink-0"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>
              </div>
            </div>

            {(hasVariants ? row.variationName : subtitle) || (showTeam && row.team) ? (
              <p className="text-[11px] text-slate-500 italic truncate mt-0.5">
                {[hasVariants ? row.variationName : subtitle, showTeam ? row.team : null].filter(Boolean).join(" · ")}
              </p>
            ) : null}

            <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
              <CardTypeBadge type={category === "TCG" ? row.cardTier : row.cardType} />
              <GelsCell gelsPulled={row.gelsPulled} printRun={row.combinedPrintRun ?? row.printRun} />
              {hasVariants ? (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setVariantsExpanded((prev) => !prev); }}
                  aria-label={variantsExpanded ? "Hide variants" : "Show variants"}
                  aria-expanded={variantsExpanded}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-slate-700/50 border border-slate-600/50 text-[11px] font-semibold text-slate-300 active:bg-slate-700 transition-colors duration-150"
                >
                  {variantCount} variants
                  <motion.span animate={{ rotate: variantsExpanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </motion.span>
                </button>
              ) : hasGels ? (
                // No hover state on touch — a static chevron is the only
                // cue this card opens its logged-gels history when tapped.
                <span className="text-slate-500" aria-hidden="true">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </span>
              ) : null}
            </div>

            {row.notes && (
              <p className="text-[10px] text-slate-500 italic truncate mt-1.5" title={row.notes}>
                {row.notes}
              </p>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {hasVariants && variantsExpanded && (
          <VariantsDrawer
            key="variants"
            row={row}
            setId={setId}
            category={category}
            generation={generation}
            onAddGelClick={onAddGelClick}
            onOpenHistory={onOpenHistory}
            onOpenImage={onOpenImage}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ─── MAIN COMPONENT ───────────────────────────────────────────────────────────

export default function ChecklistTable({
  rows, meta, setId, category, onAddGelClick, onClaimGel, onCoOwnClaim, onFilterChange, isLoading = false, availableTeams, availableCategories, availableTiers,
}: ChecklistTableProps) {
  const [search, setSearch]             = useState("");
  const [filterType, setFilterType]     = useState("");
  const [filterTeam, setFilterTeam]     = useState("");
  const [historyRow, setHistoryRow]     = useState<ChecklistRow | null>(null);
  const [imageTarget, setImageTarget]   = useState<CardImageTarget | null>(null);
  const [, startTransition]             = useTransition();

  // Bumped every time `rows` changes identity — a filter/page change, or a
  // gel successfully logged against any card in this set (SetDetailClient
  // patches `rows` by id on success, which always produces a new array
  // reference). An expanded row's VariantsDrawer depends on this to
  // silently refetch its variants, so a newly-logged gel against one of
  // them shows up without needing to collapse/re-expand the row.
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    setGeneration((g) => g + 1);
  }, [rows]);

  // No checklist card in this set has a team at all (Entertainment/TCG sets
  // typically don't import one) — hide the whole column rather than show a
  // column of nothing but "—".
  const showTeam = availableTeams.length > 0;

  // Sports sets feature athletes ("Player"); Entertainment and TCG sets
  // feature characters ("Character") — e.g. Harry Potter, Pokémon.
  const playerColumnLabel =
    category === "SPORTS" ? "Player" : category === "TCG" ? "Card Name" : "Character";
  // TCG cards are collected by rarity tier (Common/Rare/Secret Rare/etc. —
  // ChecklistCard.cardTier), not by print finish (Holo/Full Art/etc. —
  // cardCategory, what "Type" shows for Sports/Entertainment) — so this
  // column shows a different underlying field for TCG, not just a relabel.
  const typeColumnLabel = category === "TCG" ? "Rarity" : "Type";

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    startTransition(() => {
      onFilterChange({ search: value, filterType: filterType || null, filterTeam: filterTeam || null, page: 1 });
    });
  }, [filterType, filterTeam, onFilterChange]);

  const handleTypeChange = useCallback((value: string) => {
    setFilterType(value);
    startTransition(() => {
      onFilterChange({ search, filterType: value || null, filterTeam: filterTeam || null, page: 1 });
    });
  }, [search, filterTeam, onFilterChange]);

  const handleTeamChange = useCallback((value: string) => {
    setFilterTeam(value);
    startTransition(() => {
      onFilterChange({ search, filterType: filterType || null, filterTeam: value || null, page: 1 });
    });
  }, [search, filterType, onFilterChange]);

  const handlePageChange = useCallback((page: number) => {
    startTransition(() => {
      onFilterChange({ search, filterType: filterType || null, filterTeam: filterTeam || null, page });
    });
  }, [search, filterType, filterTeam, onFilterChange]);

  const teamOptions = [
    { label: "All Teams", value: "" },
    ...availableTeams.map((t) => ({ label: t, value: t })),
  ];

  // TCG filters this dropdown by rarity (cardTier) instead of type
  // (cardCategory) — matches typeColumnLabel's display-side decision.
  const typeOptions = category === "TCG"
    ? [
        { label: "All Rarities", value: "" },
        ...availableTiers.map((t) => ({ label: formatCategoryLabel(t), value: t })),
      ]
    : [
        { label: "All Types", value: "" },
        ...availableCategories.map((c) => ({ label: formatCategoryLabel(c), value: c })),
      ];

  return (
    <section className="space-y-4">
      {/* Section Header */}
      <div className="flex items-center gap-3">
        <h2 className="text-lg font-bold text-white">Full Checklist</h2>
        <span className="px-2 py-0.5 rounded-full bg-slate-700/60 text-slate-300 text-xs font-bold border border-slate-600/50">
          {meta.total.toLocaleString()} cards
        </span>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
        <SearchBar value={search} onChange={handleSearchChange} />
        <div className="flex gap-2 min-w-0">
          <FilterSelect value={filterType} onChange={handleTypeChange} options={typeOptions} placeholder={category === "TCG" ? "Filter by rarity" : "Filter by type"} />
          {availableTeams.length > 0 && (
            <FilterSelect value={filterTeam} onChange={handleTeamChange} options={teamOptions} placeholder="Filter by team" />
          )}
        </div>
      </div>

      {/* Table — overflow-x-auto allows horizontal scroll on narrow screens
          (desktop only now; below md this renders as a bare stack of
          individually-bordered cards instead, matching GelCard's gallery
          convention, so there's no enclosing box to draw here). */}
      <div className="relative md:rounded-xl md:border md:border-slate-700/50 overflow-hidden">
        <AnimatePresence>
          {isLoading && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm z-10 flex items-center justify-center">
              <div className="w-6 h-6 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Horizontal scroll wrapper — ensures all columns are visible on desktop */}
        <div className="overflow-x-auto">
          {/*
            Table header — must use IDENTICAL grid template as ChecklistRowItem
            min-w-[1000px] ensures it doesn't collapse on wider screens, forcing scroll on narrow ones.
          */}
          <div className={`
            hidden md:grid items-center gap-x-2 px-4 py-2.5
            bg-slate-800/80 border-b border-slate-700/50
            md:min-w-[1000px]
            ${gridColsClass(showTeam)}
          `}>
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Likes</div> {/* Changed from "Like" to "Likes" */}
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider"></div> {/* Blank heading for Image */}
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">No.</div>
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider pl-[54px]">{playerColumnLabel}</div>
            {/* Team header — hidden below md, matching the row; omitted entirely when no card has a team */}
            {showTeam && (
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider hidden md:block">Team</div>
            )}
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">{typeColumnLabel}</div>
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Gels</div>
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider text-center">Add a Gel</div> {/* Changed from "Gel" to "Add a Gel" */}
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider hidden md:block pl-3">Notes</div> {/* Reintroduced Notes heading */}
          </div>

          {/* Rows — mobile: gap-separated individually-bordered cards, no
              divider line; desktop (md:): unchanged divide-y table rows. */}
          <div className="space-y-2 md:space-y-0 md:divide-y md:divide-slate-700/30 md:min-w-[1000px]">
            {rows.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-sm">No cards match your filters.</div>
            ) : (
              rows.map((row, i) => (
                <ChecklistRowItem
                  key={row.id}
                  row={row}
                  setId={setId}
                  index={i}
                  showTeam={showTeam}
                  category={category}
                  generation={generation}
                  onAddGelClick={onAddGelClick}
                  onOpenHistory={setHistoryRow}
                  onOpenImage={(row) => setImageTarget({
                    title: row.playerName,
                    subtitle: playerSubtitle(row),
                    imageUrl: row.imageUrl ?? null,
                    cardBackImageUrl: row.cardBackImageUrl ?? null,
                  })}
                />
              ))
            )}
          </div>
        </div>
      </div>

      <Pagination meta={meta} onPageChange={handlePageChange} />

      <LoggedGelsModal
        row={historyRow}
        onClose={() => setHistoryRow(null)}
        onOpenImage={setImageTarget}
        onClaim={onClaimGel}
      />

      <CardImageModal
        target={imageTarget}
        onClose={() => setImageTarget(null)}
        onCoOwnClaim={onCoOwnClaim}
      />
    </section>
  );
}
