// app/profile/page.tsx
//
// The signed-in user's profile: an account-info card (left) with a stack of
// 4 stat boxes beside it (right, matched to the card's height), and the
// user's hand-picked "Favorite Gels" — see
// components/profile/ProfileFavorites.tsx for the interactive part.

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import { getProfileStats, getFavoriteGels, getAllUserGels, MAX_FAVORITE_GELS } from "@/lib/data/profile";
import ProfileAccountCard from "@/components/profile/ProfileAccountCard";
import ProfileFavorites from "@/components/profile/ProfileFavorites";
import StatBox from "@/components/profile/StatBox";

// The signed-in user's own account-management page — there's nothing here
// a search engine should index (it's not public content, and every viewer
// sees different data), unlike the public /u/[handle] view of the same
// profile.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function ProfilePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user) {
    redirect("/auth/signin?callbackUrl=/profile");
  }

  const userId = session.user.id;

  const [user, stats, favorites, allGels] = await Promise.all([
    prisma.user.findUnique({
      where:  { id: userId },
      select: {
        createdAt: true, name: true, handle: true, profileImage: true, email: true, bio: true, isAdmin: true,
        userType: true, linkInstagram: true, linkYouTube: true, linkEbay: true, linkWebsite: true, linkWhatnot: true, linkFanaticsLive: true,
      },
    }),
    getProfileStats(userId),
    getFavoriteGels(userId),
    getAllUserGels(userId),
  ]);

  const memberSince = user?.createdAt.toLocaleDateString("en-US", {
    month: "long",
    year:  "numeric",
  });

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">

        <h1 className="text-2xl font-bold text-white">Profile</h1>

        {/* ── Account card (left) + stat stack (right, height-matched) ──── */}
        <div className="flex flex-col sm:flex-row items-stretch gap-4">
          {/* Account card — editable avatar, name, and bio; handle is
              auto-generated and only editable by an admin viewing their
              own profile. Sign-out lives in the Navbar only, so it isn't
              duplicated here. Sized to fill whatever height the stat
              stack beside it ends up at. */}
          <ProfileAccountCard
            initialName={user?.name ?? session.user.name ?? ""}
            initialHandle={user?.handle ?? session.user.handle ?? null}
            initialProfileImage={user?.profileImage ?? null}
            initialBio={user?.bio ?? null}
            email={user?.email ?? session.user.email ?? null}
            memberSince={memberSince ?? null}
            isAdmin={user?.isAdmin ?? false}
            userType={user?.userType ?? null}
            initialLinks={{
              instagram:    user?.linkInstagram ?? null,
              youtube:      user?.linkYouTube ?? null,
              ebay:         user?.linkEbay ?? null,
              website:      user?.linkWebsite ?? null,
              whatnot:      user?.linkWhatnot ?? null,
              fanaticsLive: user?.linkFanaticsLive ?? null,
            }}
          />

          <div className="flex flex-col gap-3 w-full sm:w-[240px]">
            <StatBox className="flex-1" label="Sets Opened" value={stats.setsOpened} />
            <StatBox className="flex-1" label="Packs Opened" value={stats.packsOpened} />
            <StatBox className="flex-1" label="Total Gels" value={stats.totalGels} />
            <StatBox className="flex-1" label="Total Contributions" value={stats.totalContributions} />
          </div>
        </div>

        {/* ── Favorite Gels ─────────────────────────────────────────────── */}
        <ProfileFavorites
          initialFavorites={favorites}
          allGels={allGels}
          maxFavorites={MAX_FAVORITE_GELS}
        />
      </div>
    </div>
  );
}
