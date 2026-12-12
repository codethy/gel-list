// app/page.tsx
//
// Thin server component wrapper — the actual homepage markup/interactivity
// (filtering, search, infinite scroll) is all client-side, see
// HomePageClient.tsx (this file used to just be that, before the split
// below). Two reasons this file still does real work server-side rather
// than just rendering the client component with no props:
//
//   1. A "use client" file can't export `metadata`, so the page itself has
//      to be a server component to carry this route's title/description.
//   2. The default landing view (no filters/search active) used to be
//      fetched entirely client-side after mount — a search engine crawler
//      requesting "/" would get back an empty loading skeleton and have to
//      wait on a second, JS-execution pass to see any actual set cards, if
//      it saw them at all. Fetching the same admin-curated featured sets
//      here means the first HTML response already has them in it.

import type { Metadata } from "next";
import { getFeaturedSetsByCategory } from "@/lib/data/homepage";
import { getHeroGels } from "@/lib/data/homepageGels";
import HomePageClient from "@/components/HomePageClient";

export const metadata: Metadata = {
  title: "Gel Cards — Track Your Sports, TCG & Entertainment Card Collection",
  description:
    "Browse official checklists for sports, trading card game, and entertainment card sets, and track which cards you own across your whole collection.",
};

export default async function HomePage() {
  const [initialFeaturedSets, heroGels] = await Promise.all([
    getFeaturedSetsByCategory(),
    getHeroGels(),
  ]);
  return <HomePageClient initialFeaturedSets={initialFeaturedSets} heroGels={heroGels} />;
}
