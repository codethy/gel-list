// lib/userTypes.ts
//
// Shared constants for the "Are you a..." role chosen during first sign-in
// (see components/NameSetupModal.tsx) — the role tag shown on
// ProfileAccountCard, and which of the 6 possible "Links" fields are
// offered for that role, in display order.

export const USER_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: "COLLECTOR", label: "Collector" },
  { value: "BREAKER", label: "Breaker" },
  { value: "CONTENT_CREATOR", label: "Content Creator" },
];

const USER_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  USER_TYPE_OPTIONS.map((o) => [o.value, o.label])
);

export function getUserTypeLabel(userType: string | null): string | null {
  if (!userType) return null;
  return USER_TYPE_LABELS[userType] ?? null;
}

export type LinkKey = "instagram" | "youtube" | "ebay" | "website" | "whatnot" | "fanaticsLive";

export const LINK_FIELD_LABELS: Record<LinkKey, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  ebay: "eBay",
  website: "Website",
  whatnot: "Whatnot",
  fanaticsLive: "Fanatics Live",
};

// Order here is display order everywhere the links are listed. Users
// without a userType (every account created before this feature existed)
// fall back to the Collector list — see getLinkKeysForUserType below.
export const LINKS_BY_USER_TYPE: Record<string, LinkKey[]> = {
  COLLECTOR:        ["instagram", "youtube", "ebay", "website"],
  BREAKER:          ["instagram", "youtube", "whatnot", "fanaticsLive", "ebay", "website"],
  CONTENT_CREATOR:  ["instagram", "youtube", "ebay", "website"],
};

export function getLinkKeysForUserType(userType: string | null): LinkKey[] {
  return LINKS_BY_USER_TYPE[userType ?? ""] ?? LINKS_BY_USER_TYPE.COLLECTOR;
}

export type UserLinks = Partial<Record<LinkKey, string | null>>;
