// app/sets/[slug]/one-of-one/page.tsx
//
// "One of Ones Found" — the "See All" destination from the set page's own
// stat pill (see components/set-detail/SetHeader.tsx) — every confirmed-
// real logged copy of a ONE_OF_ONE-tier card in this set, across every
// user. Same header/back-button format as /profile/gels, but "Back" always
// returns to this specific set rather than /profile, since this page only
// ever makes sense in the context of one set.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getSetMetadata, getOneOfOneGelsForSet } from "@/lib/data/sets";
import OneOfOneGelsClient from "@/components/set-detail/OneOfOneGelsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const set = await getSetMetadata(slug);
  if (!set) return {};

  return {
    title: `One of Ones Found | ${set.name} | Gel Cards`,
    description: `Every confirmed 1-of-1 logged for ${set.name}.`,
  };
}

export default async function OneOfOnePage({ params }: PageProps) {
  const { slug } = await params;
  const set = await getSetMetadata(slug);
  if (!set) notFound();

  const { gels, nextCursor, totalCount } = await getOneOfOneGelsForSet(set.id, { limit: 18 });

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex items-center gap-4">
          <Link
            href={`/sets/${set.slug}`}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700/50 text-sm text-slate-300 hover:bg-slate-800/60 transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-white">One of Ones Found</h1>
            <p className="text-sm text-slate-400">
              {totalCount.toLocaleString()} 1-of-1{totalCount === 1 ? "" : "s"} logged in {set.name}
            </p>
          </div>
        </div>

        <OneOfOneGelsClient setId={set.id} initialGels={gels} initialNextCursor={nextCursor} />
      </div>
    </div>
  );
}
