// app/api/admin/creator-approvals/[userId]/route.ts
//
// PATCH — approve or reject a Breaker/Content Creator account (see
// components/admin/AdminCreatorApprovalsClient.tsx). Admin-only.
//
// Body: { action: "APPROVE" | "REJECT" }

import { NextRequest, NextResponse } from "next/server";
import { getAdminUserId } from "@/lib/admin";
import { setCreatorApprovalStatus } from "@/lib/data/creatorApprovals";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId } = await params;

  const body = await req.json().catch(() => null);
  const action = body?.action;
  if (action !== "APPROVE" && action !== "REJECT") {
    return NextResponse.json({ error: 'action must be "APPROVE" or "REJECT"' }, { status: 400 });
  }

  const ok = await setCreatorApprovalStatus(userId, action === "APPROVE" ? "APPROVED" : "REJECTED");
  if (!ok) {
    return NextResponse.json({ error: "User not found or not a Breaker/Content Creator account" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
