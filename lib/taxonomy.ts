// lib/taxonomy.ts
//
// Single source of truth for the Sports/Entertainment/TCG category taxonomy.
// `CardSet.subCategory` is a free-text column (not a real Postgres enum), so
// nothing at the database level stops it from drifting out of sync with the
// ids used by the home page's sidebar filter — that's exactly what happened
// when a set was created with subCategory "Tennis" while the filter checkbox
// expected "TENNIS". Both components/Sidebar.tsx (the filter UI) and
// app/api/sets/route.ts (the filter query) import from here, and
// prisma/create-set.ts / prisma/import-checklist.ts validate new sets
// against this same list before writing them — so this file is the only
// place a new subcategory is ever added.
//
// Every child `id` across the WHOLE taxonomy must be globally unique, not
// just unique within its own parent — SUBCATEGORY_TO_CATEGORY below is a
// single flat map keyed by subcategory id alone, and the Sidebar's filter
// state (SidebarFilters.subcategories) is a single flat Set of ids shared
// across every category's checkboxes. A repeated id (e.g. a plain "OTHER"
// under more than one category) silently collapses those categories'
// checkboxes into one shared toggle and makes resolveSubCategory() below
// permanently resolve to whichever category happened to register that id
// last — a real, previously-shipped bug, caught when an Entertainment/
// Others set first exposed it. "Others" under each category therefore
// gets a category-prefixed id (SPORTS_OTHER, etc.) — still displayed as
// "Others" via subCategoryLabel() below, never the raw id.

export const TAXONOMY = [
  {
    id:         "Sports",
    label:      "Sports",
    enumValue:  "SPORTS",
    children: [
      { id: "SOCCER",        label: "Soccer"      },
      { id: "BASKETBALL",    label: "Basketball"  },
      { id: "BASEBALL",      label: "Baseball"    },
      { id: "FOOTBALL",      label: "Football"    },
      { id: "TENNIS",        label: "Tennis"      },
      { id: "HOCKEY",        label: "Hockey"      },
      { id: "RACING",        label: "Racing"      },
      { id: "GOLF",          label: "Golf"        },
      { id: "UFC_MMA",       label: "UFC / MMA"   },
      { id: "SPORTS_OTHER",  label: "Others"      },
    ],
  },
  {
    id:         "Entertainment",
    label:      "Entertainment",
    enumValue:  "ENTERTAINMENT",
    children: [
      { id: "DISNEY",             label: "Disney"       },
      { id: "MARVEL",             label: "Marvel"       },
      { id: "STAR_WARS",          label: "Star Wars"    },
      { id: "DC",                 label: "DC"           },
      { id: "HARRY_POTTER",       label: "Harry Potter" },
      { id: "FORTNITE",           label: "Fortnite"     },
      { id: "ENTERTAINMENT_OTHER", label: "Others"      },
    ],
  },
  {
    id:         "TradingCardGames",
    label:      "Trading Card Games",
    enumValue:  "TCG",
    children: [
      { id: "POKEMON",             label: "Pokemon"              },
      { id: "ONE_PIECE",           label: "One Piece"            },
      { id: "MAGIC_THE_GATHERING", label: "Magic: The Gathering" },
      { id: "YU_GI_OH",            label: "Yu-Gi-Oh"             },
      { id: "LORCANA",             label: "Disney Lorcana"       },
      { id: "RIFTBOUND",           label: "Riftbound"            },
      { id: "TCG_OTHER",           label: "Others"               },
    ],
  },
] as const;

// Flat map of every valid subcategory id → its parent Category enum value,
// e.g. "TENNIS" → "SPORTS". Used both by the home page's filter query (to
// also narrow on the indexed `category` column) and by the import scripts
// (to validate a new set's category/subCategory pair agree with each other).
export const SUBCATEGORY_TO_CATEGORY: Record<string, string> = Object.fromEntries(
  TAXONOMY.flatMap((parent) => parent.children.map((child) => [child.id, parent.enumValue]))
);

const VALID_SUBCATEGORY_IDS = new Set(Object.keys(SUBCATEGORY_TO_CATEGORY));

// Resolves a stored (category, subCategory) pair back to its taxonomy
// label for display — e.g. ("ENTERTAINMENT", "ENTERTAINMENT_OTHER") →
// "Others" — rather than ever showing a raw id straight from the
// database. Matching is case-insensitive, same rationale as
// resolveSubCategory. Falls back to a humanized version of the raw
// subCategory string for anything not found in the taxonomy (an admin
// can still type an arbitrary value via AdminEditSetModal, since this
// column isn't a real enum) so display never breaks for those.
export function subCategoryLabel(categoryEnumValue: string, subCategoryId: string): string {
  const parent = TAXONOMY.find((t) => t.enumValue === categoryEnumValue);
  const match = parent?.children.find((c) => c.id.toLowerCase() === subCategoryId.toLowerCase());
  return match?.label ?? subCategoryId.replace(/_/g, " ").toUpperCase();
}

// Same fallback rationale as subCategoryLabel — a raw Category enum value
// if, somehow, it's not one of the three parents (it always should be).
export function categoryLabel(categoryEnumValue: string): string {
  return TAXONOMY.find((t) => t.enumValue === categoryEnumValue)?.label ?? categoryEnumValue;
}

// Validates a subcategory value (as typed by hand into a set's config)
// against the canonical ids above. Matching is case-insensitive so "tennis"
// or "Tennis" are accepted, but the returned value is always the canonical
// uppercase id ("TENNIS") — that's what actually needs to end up stored in
// CardSet.subCategory for the sidebar filter to find it.
export function resolveSubCategory(raw: string): { valid: string | null; error: string | null } {
  const match = [...VALID_SUBCATEGORY_IDS].find((id) => id.toLowerCase() === raw.trim().toLowerCase());
  if (match) return { valid: match, error: null };
  return {
    valid: null,
    error: `"${raw}" is not a recognized subCategory. Valid values are: ${[...VALID_SUBCATEGORY_IDS].join(", ")}`,
  };
}

// ─── URL SLUGS ────────────────────────────────────────────────────────────────
// Used by /categories/[category]/[subcategory] (the category/subcategory
// "See all" pages) — human-friendly, hyphenated-lowercase versions of the
// enum/id values above. Every subcategory id is globally unique (see the
// comment above TAXONOMY), but slugToSubCategory still takes the parent
// category too — a subcategory slug is only ever looked up in the context
// of the /categories/[category]/... route it came from.

export function categoryToSlug(categoryEnumValue: string): string {
  return categoryEnumValue.toLowerCase();
}

export function slugToCategory(slug: string): (typeof TAXONOMY)[number] | null {
  return TAXONOMY.find((t) => t.enumValue.toLowerCase() === slug.toLowerCase()) ?? null;
}

export function subCategoryToSlug(subCategoryId: string): string {
  return subCategoryId.toLowerCase().replace(/_/g, "-");
}

export function slugToSubCategory(
  categoryEnumValue: string,
  slug: string
): { id: string; label: string } | null {
  const parent = TAXONOMY.find((t) => t.enumValue === categoryEnumValue);
  if (!parent) return null;
  const normalized = slug.toLowerCase();
  return parent.children.find((c) => subCategoryToSlug(c.id) === normalized) ?? null;
}

// ─── CARDSET SLUGS ────────────────────────────────────────────────────────────
// Human-readable identifiers for a CardSet's public URL (/sets/[slug]) —
// see the comment on CardSet.slug in schema.prisma for why these are
// generated once at creation and never silently regenerated afterward.

export function slugifySetName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Minimal structural type (rather than importing PrismaClient) so this
// works against both the app's shared singleton (lib/prisma.ts) and the
// one-off PrismaClient instances prisma/create-set.ts and
// prisma/import-checklist.ts construct for themselves.
interface SlugLookupClient {
  cardSet: {
    findMany(args: {
      where:  { slug: { startsWith: string } };
      select: { slug: true };
    }): Promise<{ slug: string | null }[]>;
  };
}

// Appends -2, -3, ... on a collision — cheap insurance for the case where
// two sets end up with an identical display name (none currently do, but
// nothing stops a future one from colliding, e.g. a reissued product name).
export async function generateUniqueSetSlug(prisma: SlugLookupClient, name: string): Promise<string> {
  const base = slugifySetName(name) || "set";
  const existing = await prisma.cardSet.findMany({
    where:  { slug: { startsWith: base } },
    select: { slug: true },
  });
  const taken = new Set(existing.map((s) => s.slug));
  if (!taken.has(base)) return base;

  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

// Default CardSet.description for a newly created set — fed into the set
// page's meta description (app/sets/[slug]/page.tsx). Unlike slug, nothing
// stops an admin from hand-writing a different description afterward;
// this is just what every set gets at creation time so none ever end up
// with no description at all.
export function defaultSetDescription(name: string): string {
  return `The most comprehensive checklist for ${name}, tracking all the best hits, where they were pulled, and Gels still available.`;
}
