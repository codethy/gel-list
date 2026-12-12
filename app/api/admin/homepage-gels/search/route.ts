// app/api/admin/homepage-gels/search/route.ts
//
// GET ?q=... — search logged gels by player, variation, or set name, to
// find one to feature in the home page hero's carousel. Admin-only.

import { NextRequest, NextResponse } from "next/server";
import { getAdminUserId } from "@/lib/admin";
import { searchGelsForFeaturing } from "@/lib/data/homepageGels";

export async function GET(req: NextRequest) {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const q = req.nextUrl.searchParams.get("q") ?? "";
  const results = await searchGelsForFeaturing(q);
  return NextResponse.json({ results });
}
