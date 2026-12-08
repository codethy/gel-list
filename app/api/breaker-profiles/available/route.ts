// app/api/breaker-profiles/available/route.ts
//
// GET /api/breaker-profiles/available
// Unclaimed BreakerProfile rows (userId: null) — the options list for the
// searchable dropdown shown when a new user picks "Breaker" during
// first-sign-in onboarding (see components/NameSetupModal.tsx). Session-
// gated only (any signed-in user mid-onboarding), not admin-only.

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const profiles = await prisma.breakerProfile.findMany({
    where:   { userId: null },
    select:  { id: true, name: true, country: true },
    orderBy: { name: "asc" },
  });

  return NextResponse.json({ profiles });
}
