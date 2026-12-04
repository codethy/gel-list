// app/profile/gels/page.tsx
//
// "All Your Gels" — every gel the user owns, across every set, 6 per row
// on larger screens (matching the Your Gels / Favorite Gels grid).

import type { Metadata } from "next";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getAllUserGelsPage } from "@/lib/data/profile";
import { prisma } from "@/lib/prisma";
import AllGelsGrid from "@/components/profile/AllGelsGrid";

// Signed-in-only, per-viewer data — see the identical note on
// app/profile/page.tsx.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

interface AllGelsPageProps {
  // "See All Your Gels" from a set's own "Your Gels" section (see
  // components/set-detail/YourGels.tsx) links here with ?setId= to narrow
  // this down to just that set.
  searchParams: Promise<{ setId?: string }>;
}

export default async function AllGelsPage({ searchParams }: AllGelsPageProps) {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    redirect("/auth/signin?callbackUrl=/profile/gels");
  }

  const { setId } = await searchParams;

  // Resolved directly from the set, not from the first page's gels — stays
  // correct even if that set happens to have zero of this user's gels on
  // it (e.g. deleted after the "See All Your Gels" link was clicked).
  const cardSet = setId
    ? await prisma.cardSet.findUnique({ where: { id: setId }, select: { slug: true, name: true } })
    : null;
  if (setId && !cardSet) notFound();

  const { gels, nextCursor, totalCount } = await getAllUserGelsPage(session.user.id, { setId, limit: 18 });

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex items-center gap-4">
          <Link
            href={cardSet ? `/sets/${cardSet.slug}` : "/profile"}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700/50 text-sm text-slate-300 hover:bg-slate-800/60 transition-colors"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
            Back
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-white">
              {setId ? "Your Gels" : "All Your Gels"}
            </h1>
            <p className="text-sm text-slate-400">
              {setId
                ? `${totalCount} gel${totalCount === 1 ? "" : "s"} logged${cardSet ? ` in ${cardSet.name}` : ""}`
                : `${totalCount} gel${totalCount === 1 ? "" : "s"} logged across every set`}
            </p>
          </div>
          {setId && (
            <Link
              href="/profile/gels"
              className="ml-auto text-sm font-medium text-blue-400 hover:text-blue-300 hover:underline underline-offset-2 transition-colors duration-150"
            >
              View all sets
            </Link>
          )}
        </div>

        <AllGelsGrid initialGels={gels} initialNextCursor={nextCursor} setId={setId} />
      </div>
    </div>
  );
}
