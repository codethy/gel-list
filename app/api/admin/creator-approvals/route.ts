// app/api/admin/creator-approvals/route.ts
//
// GET — one page of the Breaker/Creator Approval queue (see
// components/admin/AdminCreatorApprovalsClient.tsx) — admin-only.
//
// Query params: status ("PENDING" | "DECIDED", default "PENDING"),
// page (default 1), name (search), userType ("BREAKER" | "CONTENT_CREATOR").

import { NextRequest, NextResponse } from "next/server";
import { getAdminUserId } from "@/lib/admin";
import { getCreatorApprovalQueue } from "@/lib/data/creatorApprovals";

export async function GET(req: NextRequest) {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") === "DECIDED" ? "DECIDED" : "PENDING";
  const page   = Number(searchParams.get("page")) || 1;

  const name     = searchParams.get("name")?.trim();
  const userType = searchParams.get("userType");

  const result = await getCreatorApprovalQueue({
    status,
    page,
    filters: {
      ...(name ? { name } : {}),
      ...(userType === "BREAKER" || userType === "CONTENT_CREATOR" ? { userType } : {}),
    },
  });
  return NextResponse.json(result);
}
