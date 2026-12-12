// app/api/admin/homepage-gels/[portfolioCardId]/route.ts
//
// DELETE — remove a gel from the home page hero's featured carousel.
// Admin-only.

import { NextRequest, NextResponse } from "next/server";
import { getAdminUserId } from "@/lib/admin";
import { getFeaturedGelsForAdmin, removeFeaturedGel } from "@/lib/data/homepageGels";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ portfolioCardId: string }> }) {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { portfolioCardId } = await params;
  await removeFeaturedGel(portfolioCardId);

  const featured = await getFeaturedGelsForAdmin();
  return NextResponse.json({ featured });
}
