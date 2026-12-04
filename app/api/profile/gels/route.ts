// app/api/profile/gels/route.ts
//
// GET — paginated "See More" fetches for /profile/gels (both "All Your
// Gels" and, via ?setId=, the per-set "Your Gels" view) — the page itself
// server-renders the first page. Signed-in only, always scoped to the
// session's own user (never a userId the caller could pass in). Query
// params: setId?, cursor? (a PortfolioCard id), limit? (defaults to 18).

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { getAllUserGelsPage } from "@/lib/data/profile";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const setId = searchParams.get("setId") ?? undefined;
  const cursor = searchParams.get("cursor") ?? undefined;
  const limitParam = Number(searchParams.get("limit"));
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : undefined;

  const { gels, nextCursor, totalCount } = await getAllUserGelsPage(session.user.id, { setId, cursor, limit });

  return NextResponse.json({ gels, nextCursor, totalCount });
}
