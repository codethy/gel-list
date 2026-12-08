// lib/data/creatorApprovals.ts
//
// Data layer for /admin/creator-approvals — "Breaker/Creator Approval".
// Every Breaker/Content Creator account needs a developer sign-off before
// their profile Links go public (see CreatorApprovalStatus in
// prisma/schema.prisma and getUserByHandle in lib/data/profile.ts, which is
// what actually hides them pre-approval). Collector never appears here —
// it's auto-APPROVED at onboarding (see app/api/user/onboarding/route.ts).
//
// Structured like the Gel Review Queue (lib/data/adminGels.ts): a flat,
// paginated, searchable list split into two tabs — Pending (oldest-first,
// needs a decision) and Decided (Approved/Rejected mixed, newest-first).

import { prisma } from "@/lib/prisma";
import { Prisma, UserType } from "@prisma/client";

export interface CreatorApprovalEntry {
  id:                    string;
  name:                  string | null;
  handle:                string | null;
  profileImage:          string | null;
  userType:              string;
  creatorApprovalStatus: string;
  createdAt:             string;
  // Only meaningful for userType "BREAKER" — the profile they claimed
  // during onboarding, if any (see BreakerProfile.userId).
  breakerProfileName: string | null;
  links: {
    instagram:    string | null;
    youtube:      string | null;
    ebay:         string | null;
    website:      string | null;
    whatnot:      string | null;
    fanaticsLive: string | null;
  };
}

const creatorApprovalSelect = {
  id:                    true,
  name:                  true,
  handle:                true,
  profileImage:          true,
  userType:              true,
  creatorApprovalStatus: true,
  createdAt:             true,
  linkInstagram:         true,
  linkYouTube:           true,
  linkEbay:              true,
  linkWebsite:           true,
  linkWhatnot:           true,
  linkFanaticsLive:      true,
  breakerProfile:        { select: { name: true } },
} as const;

type RawEntry = Prisma.UserGetPayload<{ select: typeof creatorApprovalSelect }>;

function shapeEntry(u: RawEntry): CreatorApprovalEntry {
  return {
    id:                    u.id,
    name:                  u.name,
    handle:                u.handle,
    profileImage:          u.profileImage,
    userType:              String(u.userType),
    creatorApprovalStatus: String(u.creatorApprovalStatus),
    createdAt:             u.createdAt.toISOString(),
    breakerProfileName:    u.breakerProfile?.name ?? null,
    links: {
      instagram: u.linkInstagram, youtube: u.linkYouTube, ebay: u.linkEbay,
      website: u.linkWebsite, whatnot: u.linkWhatnot, fanaticsLive: u.linkFanaticsLive,
    },
  };
}

export const CREATOR_APPROVAL_PAGE_SIZE = 25;

export interface CreatorApprovalPage {
  users:      CreatorApprovalEntry[];
  total:      number;
  page:       number;
  pageSize:   number;
  totalPages: number;
}

export interface CreatorApprovalFilters {
  name?:     string; // matches name or handle
  userType?: "BREAKER" | "CONTENT_CREATOR";
}

// `status: "PENDING"` is the queue needing a decision (oldest-first);
// `status: "DECIDED"` is every past Approved/Rejected call (newest-first).
export async function getCreatorApprovalQueue(params: {
  status:   "PENDING" | "DECIDED";
  filters?: CreatorApprovalFilters;
  page?:    number;
}): Promise<CreatorApprovalPage> {
  const page    = Math.max(1, Math.floor(params.page ?? 1));
  const filters = params.filters ?? {};

  const nameFilter = filters.name?.trim();

  const where: Prisma.UserWhereInput = {
    userType: { in: [UserType.BREAKER, UserType.CONTENT_CREATOR] },
    creatorApprovalStatus: params.status === "PENDING" ? "PENDING" : { in: ["APPROVED", "REJECTED"] },
    ...(filters.userType ? { userType: filters.userType } : {}),
    ...(nameFilter
      ? { OR: [{ name: { contains: nameFilter, mode: Prisma.QueryMode.insensitive } }, { handle: { contains: nameFilter, mode: Prisma.QueryMode.insensitive } }] }
      : {}),
  };

  const [total, rawUsers] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: params.status === "DECIDED" ? "desc" : "asc" },
      skip:    (page - 1) * CREATOR_APPROVAL_PAGE_SIZE,
      take:    CREATOR_APPROVAL_PAGE_SIZE,
      select:  creatorApprovalSelect,
    }),
  ]);

  return {
    users:      rawUsers.map(shapeEntry),
    total,
    page,
    pageSize:   CREATOR_APPROVAL_PAGE_SIZE,
    totalPages: Math.max(1, Math.ceil(total / CREATOR_APPROVAL_PAGE_SIZE)),
  };
}

// Lightweight count for the admin home page's badge, same pattern as
// getUnverifiedGelCount in lib/data/adminGels.ts.
export async function getPendingCreatorApprovalCount(): Promise<number> {
  return prisma.user.count({
    where: { userType: { in: [UserType.BREAKER, UserType.CONTENT_CREATOR] }, creatorApprovalStatus: "PENDING" },
  });
}

export async function setCreatorApprovalStatus(
  userId: string,
  status: "APPROVED" | "REJECTED"
): Promise<boolean> {
  const existing = await prisma.user.findUnique({
    where:  { id: userId },
    select: { userType: true },
  });
  if (!existing || (existing.userType !== "BREAKER" && existing.userType !== "CONTENT_CREATOR")) {
    return false;
  }

  await prisma.user.update({ where: { id: userId }, data: { creatorApprovalStatus: status } });
  return true;
}
