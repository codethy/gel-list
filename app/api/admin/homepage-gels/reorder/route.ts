// app/api/admin/homepage-gels/reorder/route.ts
//
// PATCH — persist a new display order for the featured gels. Body:
//         { orderedPortfolioCardIds: string[] }. Admin-only.

import { NextRequest, NextResponse } from "next/server";
import { getAdminUserId } from "@/lib/admin";
import { getFeaturedGelsForAdmin, reorderFeaturedGels } from "@/lib/data/homepageGels";

export async function PATCH(req: NextRequest) {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const orderedPortfolioCardIds = Array.isArray(body?.orderedPortfolioCardIds) ? body.orderedPortfolioCardIds : null;
  if (!orderedPortfolioCardIds) {
    return NextResponse.json({ error: "orderedPortfolioCardIds is required" }, { status: 400 });
  }

  await reorderFeaturedGels(orderedPortfolioCardIds);
  const featured = await getFeaturedGelsForAdmin();
  return NextResponse.json({ featured });
}
