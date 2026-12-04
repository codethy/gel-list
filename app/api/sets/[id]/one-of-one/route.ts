// app/api/sets/[id]/one-of-one/route.ts
//
// GET — paginated "See More" fetches for the "One of Ones Found" page
// (app/sets/[slug]/one-of-one/page.tsx), which server-renders the first
// page itself. Public, same visibility as the set page's own Recent Pulls
// feed — no auth required. Query params: cursor? (a PortfolioCard id),
// limit? (defaults to 18, matching the page's own first load).

import { NextRequest, NextResponse } from "next/server";
import { getOneOfOneGelsForSet } from "@/lib/data/sets";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: setId } = await params;
  const { searchParams } = new URL(req.url);

  const cursor = searchParams.get("cursor") ?? undefined;
  const limitParam = Number(searchParams.get("limit"));
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 18;

  const { gels, nextCursor, totalCount } = await getOneOfOneGelsForSet(setId, { cursor, limit });

  return NextResponse.json({ gels, nextCursor, totalCount });
}
