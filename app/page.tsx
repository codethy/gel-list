// app/page.tsx
//
// Thin server component wrapper — its only job is to carry this route's
// metadata (the actual homepage markup/data-fetching is all client-side,
// see HomePageClient.tsx, which this file used to be before the split).
// A "use client" file can't export `metadata`, so the page itself has to
// be a server component.

import type { Metadata } from "next";
import HomePageClient from "@/components/HomePageClient";

export const metadata: Metadata = {
  title: "Gel Cards — Track Your Sports, TCG & Entertainment Card Collection",
  description:
    "Browse official checklists for sports, trading card game, and entertainment card sets, and track which cards you own across your whole collection.",
};

export default function HomePage() {
  return <HomePageClient />;
}
