"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Sidebar, { TAXONOMY, SidebarFilters } from "@/components/Sidebar";
import { SetCard, SkeletonCard, type SetItem } from "@/components/SetCard";
import SeeAllLink from "@/components/SeeAllLink";
import HeroGelCarousel from "@/components/HeroGelCarousel";
import { categoryToSlug } from "@/lib/taxonomy";
import type { HeroGel } from "@/lib/data/homepageGels";

// ─── Category display config ─────────────────────────────────────────────────
const CATEGORY_ORDER = ["SPORTS", "ENTERTAINMENT", "TCG"] as const;

const CATEGORY_LABELS: Record<string, string> = {
  SPORTS:        "Sports",
  ENTERTAINMENT: "Entertainment",
  TCG:           "Trading Card Games",
};

// ─── Hero ─────────────────────────────────────────────────────────────────────
// Full-width pitch above the sidebar+grid layout (not constrained by any
// max-width wrapper — there isn't one between this and <body>, see
// app/layout.tsx). "Start Tracking" smooth-scrolls to the "Browse Sets"
// heading below rather than navigating anywhere — scroll-mt-20 on that
// heading (see HomeContent) keeps it clear of the sticky Navbar (h-16 ==
// 4rem, plus a little breathing room) once scrolled to. Kept deliberately
// short (compact padding, no sub-copy) so a normal laptop viewport still
// shows part of the first row of set cards below without scrolling.
function HomeHero({ heroGels }: { heroGels: HeroGel[] }) {
  function handleStartTracking() {
    document.getElementById("browse-sets")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section className="w-full border-b border-[#1e1e1e] bg-gradient-to-b from-[#121212] to-[#0a0a0a] px-4 py-8 sm:py-10">
      <div className="max-w-2xl mx-auto text-center">
        <h1 className="text-2xl sm:text-3xl md:text-4xl font-black text-white tracking-tight leading-tight">
          Every Chase. Every Pull.
        </h1>
      </div>

      {/* Admin-curated showcase of notable logged gels (see
          /admin/homepage-gels) — gets its own wider wrapper, independent of
          the max-w-2xl text column above/below. Bubbles are full "Recent
          Pulls"-sized GelCards, so this needs as much room as that
          feature's own container (SetDetailClient.tsx's max-w-7xl). */}
      {heroGels.length > 0 && (
        <div className="max-w-7xl mx-auto mt-6">
          <HeroGelCarousel gels={heroGels} />
        </div>
      )}

      <div className="max-w-2xl mx-auto text-center">
        {/* Same "label + small chevron" format as the "See full breakdown"
            button below (SetHeader.tsx) — arrow points down here (toward
            the Browse Sets section it scrolls to) instead of right. Kept
            as a solid, padded, shadowed button rather than that one's
            plain text-link style, so it still reads clearly as the page's
            one primary action rather than a secondary link. */}
        <button
          type="button"
          onClick={handleStartTracking}
          className="mt-6 inline-flex items-center gap-1.5 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-base font-semibold transition-colors duration-150 shadow-lg shadow-blue-900/30"
        >
          Start Tracking
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </div>
    </section>
  );
}

// ─── Category Section ────────────────────────────────────────────────────────
function CategorySection({
  label,
  sets,
  seeAllHref,
  // Only the very first section rendered on the page has its first row
  // actually above the fold on load — later sections (Entertainment, TCG,
  // ...) are scrolled past, so they never get `priority`, regardless of
  // their own position within this function.
  isFirstSection = false,
}: {
  label:      string;
  sets:       SetItem[];
  seeAllHref?: string;
  isFirstSection?: boolean;
}) {
  if (sets.length === 0) return null;
  return (
    <section className="mb-10">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold text-white tracking-tight">
          {label}
        </h2>
        {seeAllHref && <SeeAllLink href={seeAllHref} />}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
        {sets.map((set, i) => (
          // 5 matches this grid's widest breakpoint (xl:grid-cols-5) — the
          // most cards that could ever be in the first visible row.
          <SetCard key={set.id} set={set} priority={isFirstSection && i < 5} />
        ))}
      </div>
    </section>
  );
}

// ─── Initial Skeleton Layout ─────────────────────────────────────────────────
function SkeletonLayout() {
  return (
    <div className="flex flex-col gap-10">
      {["Sports", "Entertainment", "Trading Card Games"].map((label) => (
        <section key={label}>
          <div className="h-5 w-40 bg-[#1e1e1e] rounded animate-pulse mb-4" />
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
            {Array.from({ length: 12 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// ─── Build API URL ────────────────────────────────────────────────────────────
function buildApiUrl(
  filters: SidebarFilters,
  cursor?: string,
  search?: string,
): string {
  const params = new URLSearchParams();

  if (filters.subcategories.size > 0) {
    params.set("subcategories", [...filters.subcategories].join(","));
  }
  if (filters.years.size > 0) {
    params.set("years", [...filters.years].join(","));
  }
  if (cursor) {
    params.set("cursor", cursor);
  }
  if (search?.trim()) {
    params.set("search", search.trim());
  }

  return `/api/sets?${params.toString()}`;
}

// ─── Group sets by category ───────────────────────────────────────────────────
function groupByCategory(sets: SetItem[]): Record<string, SetItem[]> {
  return sets.reduce<Record<string, SetItem[]>>((acc, set) => {
    const key = set.category ?? "OTHER";
    if (!acc[key]) acc[key] = [];
    acc[key].push(set);
    return acc;
  }, {});
}

// ─── Page ─────────────────────────────────────────────────────────────────────
function HomeContent({ initialFeaturedSets }: { initialFeaturedSets: Record<string, SetItem[]> }) {
  const searchParams = useSearchParams();
  // Set via the Navbar's search bar (pressing Enter navigates to
  // /?search=...) — reusing the same filterable grid "Filter" already uses,
  // rather than a separate search-results view.
  const searchQuery = searchParams.get("search") ?? "";

  const [filters, setFilters] = useState<SidebarFilters>({
    subcategories: new Set<string>(),
    years:         new Set<number>(),
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // No filter/search active — the default landing view, showing each
  // category's admin-curated "featured" sets (see /admin/homepage) instead
  // of browsing every set. Filtering or searching falls back to the full,
  // infinite-scrolling browse experience below.
  const isCurated = filters.subcategories.size === 0 && filters.years.size === 0 && !searchQuery;

  // `filters` always starts empty, so whether the very first render is the
  // curated view depends only on whether the URL already has ?search= on
  // it (a search-engine crawler, or anyone else landing on "/" directly,
  // never does) — in that common case, app/page.tsx already fetched the
  // real featured sets server-side (see initialFeaturedSets), so the first
  // paint can show them immediately instead of an empty loading skeleton.
  const [sets, setSets] = useState<SetItem[]>(() =>
    searchQuery ? [] : CATEGORY_ORDER.flatMap((catId) => initialFeaturedSets[catId] ?? [])
  );
  const [cursor,      setCursor]      = useState<string | null>(null);
  const [loading,     setLoading]     = useState(() => Boolean(searchQuery));
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore,     setHasMore]     = useState(() => Boolean(searchQuery));

  // Guards the mount effect below from re-fetching the featured sets a
  // second time client-side when they've already been seeded from props —
  // still lets every later filter/search change trigger a real fetch.
  const hasMountedRef = useRef(false);

  const sentinelRef = useRef<HTMLDivElement>(null);

  // ── Curated fetch (default landing view) ─────────────────────────────────
  const fetchFeatured = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sets/featured");
      if (!res.ok) throw new Error(`API error: ${res.status}`);
      const data = await res.json() as { grouped: Record<string, SetItem[]> };
      setSets(CATEGORY_ORDER.flatMap((catId) => data.grouped[catId] ?? []));
      setHasMore(false);
    } catch (err) {
      console.error("[HomePage] Failed to load featured sets:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Core fetch function (filtered/search browse) ─────────────────────────
  const fetchSets = useCallback(async (
    currentFilters: SidebarFilters,
    currentCursor:  string | null,
    isReset:        boolean,
  ) => {
    if (isReset) {
      setLoading(true);
      setSets([]);
      setCursor(null);
      setHasMore(true);
    } else {
      setLoadingMore(true);
    }

    try {
      const url  = buildApiUrl(currentFilters, currentCursor ?? undefined, searchQuery);
      const res  = await fetch(url);

      if (!res.ok) throw new Error(`API error: ${res.status}`);

      const data = await res.json() as {
        sets:       SetItem[];
        nextCursor: string | null;
      };

      setSets((prev) => isReset ? data.sets : [...prev, ...data.sets]);
      setCursor(data.nextCursor);
      setHasMore(data.nextCursor !== null);

    } catch (err) {
      console.error("[HomePage] Failed to load sets:", err);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [searchQuery]);

  // ── Re-fetch whenever filters or the search query change ────────────────
  useEffect(() => {
    // First run, curated view: the real data's already in `sets` from
    // app/page.tsx's server-side fetch — nothing to do.
    if (!hasMountedRef.current && isCurated) {
      hasMountedRef.current = true;
      return;
    }
    hasMountedRef.current = true;

    if (isCurated) {
      fetchFeatured();
    } else {
      fetchSets(filters, null, true);
    }
  }, [filters, searchQuery, isCurated]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── IntersectionObserver (filtered/search browse only — the curated view
  //    has nothing more to load) ────────────────────────────────────────────
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || isCurated) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && hasMore && !loading && !loadingMore) {
          fetchSets(filters, cursor, false);
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, cursor, filters, fetchSets, isCurated]);

  const visibleCategories =
    filters.subcategories.size > 0
      ? CATEGORY_ORDER.filter((catId) => {
          const parent = TAXONOMY.find((t) => t.enumValue === catId);
          return parent?.children.some((c) => filters.subcategories.has(c.id));
        })
      : [...CATEGORY_ORDER];

  const grouped = groupByCategory(sets);
  const isEmpty = !loading && sets.length === 0;

  const hasActiveFilters = filters.subcategories.size > 0 || filters.years.size > 0;

  return (
    <div className="flex min-h-[calc(100vh-4rem)]">

      {/* ── Sidebar ── */}
      <Sidebar
        filters={filters}
        onChange={setFilters}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* ── Main Content ── */}
      <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8 overflow-y-auto">

        <div className="mb-8 flex items-start justify-between gap-4">
          <div>
            {/* scroll-mt-20 clears the sticky Navbar (h-16) plus some
                breathing room once HomeHero's "Start Tracking" button
                scrolls this into view. h2, not h1 — HomeHero's headline is
                this page's one true h1. */}
            <h2 id="browse-sets" className="scroll-mt-20 text-3xl font-black text-white tracking-tight">
              Browse Sets
            </h2>
            {searchQuery ? (
              <p className="text-zinc-500 text-sm mt-1">
                Results for &quot;{searchQuery}&quot;
                {!loading && ` — ${sets.length}${hasMore ? "+" : ""} found`}
                {" · "}
                <Link href="/" className="text-zinc-400 hover:text-white underline underline-offset-2">
                  Clear
                </Link>
              </p>
            ) : (
              !loading && !isEmpty && !isCurated && (
                <p className="text-zinc-500 text-sm mt-1">
                  {sets.length} set{sets.length !== 1 ? "s" : ""}
                  {hasMore ? "+" : ""} loaded
                </p>
              )
            )}
          </div>

          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open filters"
            className="lg:hidden relative flex items-center gap-2 px-3 py-2 rounded-lg border border-[#1e1e1e] bg-[#161616] text-sm font-semibold text-white hover:border-zinc-600 transition-colors shrink-0"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            Filters
            {hasActiveFilters && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-blue-500" />}
          </button>
        </div>

        {loading && sets.length === 0 && <SkeletonLayout />}

        {isEmpty && (
          <div className="flex flex-col items-center justify-center py-32 gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#1a1a1a] flex items-center justify-center">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="text-zinc-600"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.35-4.35" />
              </svg>
            </div>
            <p className="text-zinc-500 text-sm">
              No sets found — try adjusting your filters
            </p>
          </div>
        )}

        {!loading && sets.length > 0 && (
          <div className="flex flex-col">
            {(() => {
              // The first category with any sets at all is the one whose
              // first row actually renders above the fold — a category
              // ahead of it in the list but with zero sets renders
              // nothing (see CategorySection's early return), so index
              // alone can't tell us which section is really first.
              const firstNonEmptyCatId = visibleCategories.find((catId) => (grouped[catId] ?? []).length > 0);
              return visibleCategories.map((catId) => (
                <CategorySection
                  key={catId}
                  label={CATEGORY_LABELS[catId] ?? catId}
                  sets={grouped[catId] ?? []}
                  seeAllHref={isCurated ? `/categories/${categoryToSlug(catId)}` : undefined}
                  isFirstSection={catId === firstNonEmptyCatId}
                />
              ));
            })()}

            {Object.entries(grouped)
              .filter(([catId]) => !(CATEGORY_ORDER as readonly string[]).includes(catId))
              .map(([catId, catSets]) => (
                <CategorySection
                  key={catId}
                  label={CATEGORY_LABELS[catId] ?? catId}
                  sets={catSets}
                />
              ))}
          </div>
        )}

        {loadingMore && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 mt-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={`more-skel-${i}`} />
            ))}
          </div>
        )}

        <div ref={sentinelRef} className="h-4" />

      </main>
    </div>
  );
}

export default function HomePageClient({
  initialFeaturedSets,
  heroGels,
}: {
  initialFeaturedSets: Record<string, SetItem[]>;
  heroGels: HeroGel[];
}) {
  return (
    <>
      <HomeHero heroGels={heroGels} />
      <Suspense>
        <HomeContent initialFeaturedSets={initialFeaturedSets} />
      </Suspense>
    </>
  );
}
