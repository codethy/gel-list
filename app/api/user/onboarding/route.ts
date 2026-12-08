// app/api/user/onboarding/route.ts
//
// POST /api/user/onboarding
// Submits the combined first-sign-in "Are you a..." + display name form
// (see components/NameSetupModal.tsx). Sets hasCustomName so the modal
// never shows again, alongside userType — chosen together, in one step.
//
// For userType "BREAKER", `name` is either an existing BreakerProfile's
// name (searched/picked via the dropdown, passed as breakerProfileId) or a
// brand-new one typed in — either way, that profile ends up linked to this
// user (BreakerProfile.userId) so it can never be claimed by anyone else.
// Breaker names aren't put through the regular display-name character
// filter below, since existing BreakerProfile rows (all admin-created, no
// such restriction) may contain characters that filter would reject.
//
// Body: { userType: "COLLECTOR" | "BREAKER" | "CONTENT_CREATOR", name: string, breakerProfileId?: string }

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import { Prisma, UserType } from "@prisma/client";

const NAME_MIN_LENGTH = 3;
const NAME_MAX_LENGTH = 30;
const NAME_PATTERN = /^[A-Za-z0-9 ]+$/;

const BREAKER_NAME_MAX_LENGTH = 60;

const VALID_USER_TYPES = new Set(Object.values(UserType));

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const userType = typeof body?.userType === "string" ? body.userType : "";
  const rawName = typeof body?.name === "string" ? body.name.trim() : "";
  const breakerProfileId = typeof body?.breakerProfileId === "string" ? body.breakerProfileId : null;

  if (!VALID_USER_TYPES.has(userType as UserType)) {
    return NextResponse.json({ error: "Please choose who you are" }, { status: 400 });
  }

  if (!rawName) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  if (userType === "BREAKER") {
    if (rawName.length > BREAKER_NAME_MAX_LENGTH) {
      return NextResponse.json(
        { error: `Name must be ${BREAKER_NAME_MAX_LENGTH} characters or fewer` },
        { status: 400 }
      );
    }
  } else {
    if (rawName.length < NAME_MIN_LENGTH) {
      return NextResponse.json(
        { error: `Name must be at least ${NAME_MIN_LENGTH} characters` },
        { status: 400 }
      );
    }
    if (rawName.length > NAME_MAX_LENGTH) {
      return NextResponse.json(
        { error: `Name must be ${NAME_MAX_LENGTH} characters or fewer` },
        { status: 400 }
      );
    }
    if (!NAME_PATTERN.test(rawName)) {
      return NextResponse.json(
        { error: "Name can only contain letters, numbers, and spaces" },
        { status: 400 }
      );
    }
  }

  // Collector never needs developer sign-off (always auto-approved);
  // Breaker/Content Creator start PENDING until an admin reviews them at
  // /admin/creator-approvals — see CreatorApprovalStatus in
  // prisma/schema.prisma.
  const creatorApprovalStatus = userType === "COLLECTOR" ? "APPROVED" : "PENDING";

  try {
    const user = await prisma.$transaction(async (tx) => {
      if (userType === "BREAKER") {
        let profile = breakerProfileId
          ? await tx.breakerProfile.findUnique({ where: { id: breakerProfileId } })
          : null;

        // The picked id no longer matches (renamed/claimed/deleted since the
        // dropdown loaded, or the user typed over their selection) — fall
        // back to matching by name instead, same as if they'd never picked
        // from the list at all.
        if (!profile || profile.userId !== null || profile.name !== rawName) {
          profile = await tx.breakerProfile.findUnique({ where: { name: rawName } });
        }

        if (profile) {
          if (profile.userId !== null && profile.userId !== session.user.id) {
            throw new OnboardingError("This breaker profile is already linked to another account.");
          }
          if (profile.userId === null) {
            await tx.breakerProfile.update({ where: { id: profile.id }, data: { userId: session.user.id } });
          }
        } else {
          profile = await tx.breakerProfile.create({
            data: { name: rawName, country: "", isOfficialToppsPartner: false, userId: session.user.id },
          });
        }

        // Every pre-existing unclaimed "Someone Else's Gel" sighting of
        // this breaker's own pulls is actually THEIR pull, now that
        // they're a real account — reassign it outright (isInHand flips
        // to true, unverified since this account is brand new) — see
        // lib/data/breakerClaims.ts's maybeClaimGelForBreaker for the
        // same rule applied to future gels instead of backfilled here.
        await tx.portfolioCard.updateMany({
          where: { breakerProfileId: profile.id, isInHand: false },
          data:  { userId: session.user.id, isInHand: true, isVerified: false },
        });
      }

      return tx.user.update({
        where: { id: session.user.id },
        data:  { name: rawName, hasCustomName: true, userType: userType as UserType, creatorApprovalStatus },
        select: { name: true, userType: true },
      });
    });

    return NextResponse.json(user);
  } catch (error) {
    if (error instanceof OnboardingError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That breaker name is already taken." }, { status: 409 });
    }
    throw error;
  }
}

class OnboardingError extends Error {}
