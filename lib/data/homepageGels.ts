// lib/data/homepageGels.ts
//
// Data layer for the home page hero's carousel of admin-curated notable
// logged gels, and the /admin/homepage-gels curation tool that manages it.
// Same shape as lib/data/homepage.ts's featured-sets curation, just for
// individual PortfolioCards instead of whole CardSets, and with no
// category split — one flat, ordered list.

import { unstable_cache, revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

export const MAX_FEATURED_GELS = 18;

// Same safety-net rationale as lib/data/homepage.ts's CACHE_REVALIDATE_SECONDS.
const CACHE_REVALIDATE_SECONDS   = 180;
const HOMEPAGE_FEATURED_GELS_TAG = "homepage-featured-gels";

// ─── Public carousel ────────────────────────────────────────────────────────

// Deliberately minimal — no isVerified, isInHand, loggedByName/Handle, or
// userId: the hero carousel must never show the "Verified"/"Own Gel"/
// "Someone Else's" tags or the logging user's name (explicit requirement).
export interface HeroGel {
  id:                string; // portfolioCardId — used as the React key
  cardFrontImageUrl: string | null;
  serialNumber:      number | null;
  printRun:          number | null;
  playerName:        string; // alt text only, not rendered as a label
  cardType:          string;
}

const heroGelSelect = {
  id:                true,
  cardFrontImageUrl: true,
  serialNumber:      true,
  checklistCard: {
    select: { playerName: true, cardCategory: true, printRun: true },
  },
} as const;

type HeroGelRow = Prisma.PortfolioCardGetPayload<{ select: typeof heroGelSelect }>;

function shapeHeroGel(row: HeroGelRow): HeroGel {
  return {
    id:                row.id,
    cardFrontImageUrl: row.cardFrontImageUrl,
    serialNumber:      row.serialNumber,
    printRun:          row.checklistCard.printRun,
    playerName:        row.checklistCard.playerName,
    cardType:          row.checklistCard.cardCategory,
  };
}

// Up to MAX_FEATURED_GELS gels, in the admin's chosen order — what the home
// page hero renders. Cached: read on every home page visit but only ever
// changes when an admin curates it (instant invalidation via revalidateTag
// below) or the underlying gel's own data changes (picked up within
// CACHE_REVALIDATE_SECONDS).
export const getHeroGels = unstable_cache(
  async (): Promise<HeroGel[]> => {
    const rows = await prisma.homepageFeaturedGel.findMany({
      orderBy: { order: "asc" },
      select:  { portfolioCard: { select: heroGelSelect } },
    });
    return rows.map((r) => shapeHeroGel(r.portfolioCard));
  },
  ["homepage-featured-gels"],
  { tags: [HOMEPAGE_FEATURED_GELS_TAG], revalidate: CACHE_REVALIDATE_SECONDS }
);

// ─── Admin curation (/admin/homepage-gels) ─────────────────────────────────

export interface FeaturedGelSummary {
  id:                string; // HomepageFeaturedGel row id
  portfolioCardId:   string;
  cardFrontImageUrl: string | null;
  playerName:        string;
  cardType:          string;
  serialNumber:      number | null;
  printRun:          number | null;
  setName:           string;
  loggedByUsername:  string; // admin-only context, not shown publicly
}

const adminFeaturedGelSelect = {
  id: true,
  portfolioCard: {
    select: {
      id:                true,
      cardFrontImageUrl: true,
      serialNumber:      true,
      cardSet:       { select: { name: true } },
      user:          { select: { username: true, name: true } },
      checklistCard: { select: { playerName: true, cardCategory: true, printRun: true } },
    },
  },
} as const;

type AdminFeaturedGelRow = Prisma.HomepageFeaturedGelGetPayload<{ select: typeof adminFeaturedGelSelect }>;

function shapeFeaturedGelSummary(row: AdminFeaturedGelRow): FeaturedGelSummary {
  return {
    id:                row.id,
    portfolioCardId:   row.portfolioCard.id,
    cardFrontImageUrl: row.portfolioCard.cardFrontImageUrl,
    playerName:        row.portfolioCard.checklistCard.playerName,
    cardType:          row.portfolioCard.checklistCard.cardCategory,
    serialNumber:      row.portfolioCard.serialNumber,
    printRun:          row.portfolioCard.checklistCard.printRun,
    setName:           row.portfolioCard.cardSet.name,
    loggedByUsername:  row.portfolioCard.user.username ?? row.portfolioCard.user.name ?? "user",
  };
}

export async function getFeaturedGelsForAdmin(): Promise<FeaturedGelSummary[]> {
  const rows = await prisma.homepageFeaturedGel.findMany({
    orderBy: { order: "asc" },
    select:  adminFeaturedGelSelect,
  });
  return rows.map(shapeFeaturedGelSummary);
}

export async function addFeaturedGel(portfolioCardId: string): Promise<{ error: string | null }> {
  const [count, gel] = await Promise.all([
    prisma.homepageFeaturedGel.count(),
    prisma.portfolioCard.findUnique({ where: { id: portfolioCardId }, select: { id: true } }),
  ]);

  if (!gel) return { error: "Gel not found" };
  if (count >= MAX_FEATURED_GELS) {
    return { error: `Already at the ${MAX_FEATURED_GELS}-gel limit` };
  }

  try {
    await prisma.homepageFeaturedGel.create({ data: { portfolioCardId, order: count } });
    revalidateTag(HOMEPAGE_FEATURED_GELS_TAG, { expire: 0 });
    return { error: null };
  } catch {
    return { error: "That gel is already featured" };
  }
}

export async function removeFeaturedGel(portfolioCardId: string): Promise<void> {
  await prisma.homepageFeaturedGel.deleteMany({ where: { portfolioCardId } });
  revalidateTag(HOMEPAGE_FEATURED_GELS_TAG, { expire: 0 });
}

export async function reorderFeaturedGels(orderedPortfolioCardIds: string[]): Promise<void> {
  await prisma.$transaction(
    orderedPortfolioCardIds.map((portfolioCardId, index) =>
      prisma.homepageFeaturedGel.update({
        where: { portfolioCardId },
        data:  { order: index },
      })
    )
  );
  revalidateTag(HOMEPAGE_FEATURED_GELS_TAG, { expire: 0 });
}

// ─── Admin search (finding a gel to feature) ───────────────────────────────

export interface GelSearchResult {
  portfolioCardId:   string;
  cardFrontImageUrl: string | null;
  playerName:        string;
  cardType:          string;
  serialNumber:      number | null;
  printRun:          number | null;
  setName:           string;
  loggedByUsername:  string;
}

const SEARCH_RESULT_LIMIT = 20;

// Deliberately a new, leaner query rather than a reuse of
// getReviewQueueGels (lib/data/adminGels.ts) — that function is tightly
// coupled to the Review Queue's unverified/verified tab split and its
// 11-field filter form, neither of which this single-search-box picker
// needs. Matches one free-text query across player/variation/set name,
// and only surfaces gels with a real photo that are either the owner's
// own gel or an already-verified sighting — nothing low-confidence should
// end up in a public showcase.
export async function searchGelsForFeaturing(query: string): Promise<GelSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const contains = { contains: trimmed, mode: "insensitive" as const };

  const rows = await prisma.portfolioCard.findMany({
    where: {
      cardFrontImageUrl: { not: null },
      OR: [
        { isInHand: true },
        { isInHand: false, isVerified: true },
      ],
      AND: [
        {
          OR: [
            { checklistCard: { playerName: contains } },
            { checklistCard: { variationName: contains } },
            { cardSet: { name: contains } },
          ],
        },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: SEARCH_RESULT_LIMIT,
    select: {
      id:                true,
      cardFrontImageUrl: true,
      serialNumber:      true,
      cardSet:       { select: { name: true } },
      user:          { select: { username: true, name: true } },
      checklistCard: { select: { playerName: true, cardCategory: true, printRun: true } },
    },
  });

  return rows.map((pc) => ({
    portfolioCardId:   pc.id,
    cardFrontImageUrl: pc.cardFrontImageUrl,
    playerName:        pc.checklistCard.playerName,
    cardType:          pc.checklistCard.cardCategory,
    serialNumber:      pc.serialNumber,
    printRun:          pc.checklistCard.printRun,
    setName:           pc.cardSet.name,
    loggedByUsername:  pc.user.username ?? pc.user.name ?? "user",
  }));
}
