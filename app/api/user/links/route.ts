// app/api/user/links/route.ts
//
// PATCH /api/user/links
// Updates the signed-in user's "Links" section (see
// components/profile/ProfileAccountCard.tsx) — every save sends all of the
// link keys offered for that user's role at once; an empty string clears
// that field. Body keys are the LinkKey names from lib/userTypes.ts
// (instagram, youtube, ebay, website, whatnot, fanaticsLive), mapped onto
// the User model's linkXxx columns.
//
// Body: { instagram?, youtube?, ebay?, website?, whatnot?, fanaticsLive?: string }

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";
import type { LinkKey } from "@/lib/userTypes";

const LINK_MAX_LENGTH = 300;

const FIELD_MAP: Record<LinkKey, string> = {
  instagram:    "linkInstagram",
  youtube:      "linkYouTube",
  ebay:         "linkEbay",
  website:      "linkWebsite",
  whatnot:      "linkWhatnot",
  fanaticsLive: "linkFanaticsLive",
};

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const data: Record<string, string | null> = {};
  for (const key of Object.keys(FIELD_MAP) as LinkKey[]) {
    if (!(key in body)) continue;
    const raw = body[key];
    if (typeof raw !== "string") {
      return NextResponse.json({ error: `${key} must be a string` }, { status: 400 });
    }
    const trimmed = raw.trim();
    if (trimmed.length > LINK_MAX_LENGTH) {
      return NextResponse.json({ error: `${key} must be ${LINK_MAX_LENGTH} characters or fewer` }, { status: 400 });
    }
    data[FIELD_MAP[key]] = trimmed || null;
  }

  const user = await prisma.user.update({
    where:  { id: session.user.id },
    data,
    select: {
      linkInstagram: true, linkYouTube: true, linkEbay: true,
      linkWebsite: true, linkWhatnot: true, linkFanaticsLive: true,
    },
  });

  return NextResponse.json({
    instagram:    user.linkInstagram,
    youtube:      user.linkYouTube,
    ebay:         user.linkEbay,
    website:      user.linkWebsite,
    whatnot:      user.linkWhatnot,
    fanaticsLive: user.linkFanaticsLive,
  });
}
