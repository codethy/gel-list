// lib/data/breakerClaims.ts
//
// When a gel is tagged with a BreakerProfile that's linked to a real user
// account (BreakerProfile.userId — set once, at "Breaker" sign-up
// onboarding, see app/api/user/onboarding/route.ts), that breaker needs to
// be folded into the gel the same way the normal logging flow would treat
// them:
//   - "My Own Gel" (isInHand: true) — logged by someone who actually owns
//     the physical card they got from this breaker. Ownership stays with
//     the logger (the breaker didn't physically own it) — it's simply
//     SHARED into the breaker's own gel views via a read-side query (every
//     "my gels"/stats query ORs in their linked breakerProfileId — see
//     getLinkedBreakerProfileId in lib/data/breakerProfiles.ts and its call
//     sites in lib/data/profile.ts, lib/data/sets.ts,
//     lib/data/productOpenings.ts). No write needed for this case.
//   - "Someone Else's Gel" (isInHand: false) — a third-party sighting of
//     this breaker's own pull. Once the breaker is a real account, that's
//     actually THEIR pull — ownership is reassigned to them outright
//     (isInHand flips to true, isVerified re-derives from their own trust
//     level), same as if they'd logged it themselves. See
//     maybeClaimGelForBreaker (future gels, called from the create/edit
//     routes) and claimSightingsForBreaker (the one-time backfill of every
//     pre-existing sighting, called right when a BreakerProfile is linked
//     to a user during onboarding).

import { prisma } from "@/lib/prisma";
import { portfolioCardRowSelect, shapeRawPortfolioCard, type ShapedGel } from "@/lib/data/gels";

// Bulk-reassigns every pre-existing unclaimed sighting of this breaker's
// own pulls to their new account — called once, right after
// BreakerProfile.userId is set (see app/api/user/onboarding/route.ts). The
// breaker's account is brand new at that exact moment, so isVerifiedUser
// is always false — every claimed sighting goes back into the review
// queue, same as any other fresh gel from a new user would.
export async function claimSightingsForBreaker(breakerProfileId: string, userId: string): Promise<void> {
  await prisma.portfolioCard.updateMany({
    where: { breakerProfileId, isInHand: false },
    data:  { userId, isInHand: true, isVerified: false },
  });
}

// Called after every gel create/edit that could have set breakerProfileId
// (see app/api/sets/[id]/gels/route.ts, batch/route.ts, [gelId]/route.ts).
// Returns the gel unchanged unless it's a sighting of a breaker who's a
// real, already-existing linked account — in which case it reassigns
// ownership and returns the updated row.
export async function maybeClaimGelForBreaker(gel: ShapedGel): Promise<ShapedGel> {
  if (!gel.breakerProfileId || gel.isInHand) return gel;

  const profile = await prisma.breakerProfile.findUnique({
    where:  { id: gel.breakerProfileId },
    select: { userId: true },
  });
  if (!profile?.userId || profile.userId === gel.userId) return gel;

  const breakerUser = await prisma.user.findUnique({
    where:  { id: profile.userId },
    select: { isVerifiedUser: true },
  });

  const updated = await prisma.portfolioCard.update({
    where:  { id: gel.id },
    data:   { user: { connect: { id: profile.userId } }, isInHand: true, isVerified: breakerUser?.isVerifiedUser ?? false },
    select: portfolioCardRowSelect,
  });

  return shapeRawPortfolioCard(updated);
}
