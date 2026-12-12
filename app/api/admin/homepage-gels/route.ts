// app/api/admin/homepage-gels/route.ts
//
// GET  — the gels currently featured in the home page hero's carousel, in
//        order.
// POST — add a gel to the featured list. Body: { portfolioCardId }.
// Admin-only (see lib/admin.ts).

import { NextRequest, NextResponse } from "next/server";
import { getAdminUserId } from "@/lib/admin";
import { getFeaturedGelsForAdmin, addFeaturedGel } from "@/lib/data/homepageGels";

export async function GET() {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const featured = await getFeaturedGelsForAdmin();
  return NextResponse.json({ featured });
}

export async function POST(req: NextRequest) {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const portfolioCardId = typeof body?.portfolioCardId === "string" ? body.portfolioCardId : "";
  if (!portfolioCardId) return NextResponse.json({ error: "portfolioCardId is required" }, { status: 400 });

  const { error } = await addFeaturedGel(portfolioCardId);
  if (error) return NextResponse.json({ error }, { status: 400 });

  const featured = await getFeaturedGelsForAdmin();
  return NextResponse.json({ featured });
}
