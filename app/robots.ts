// app/robots.ts
//
// Next.js's file-based robots convention — served at /robots.txt.
// /admin and /api are never meant for a visitor at all; /profile and
// /auth are real pages but are per-viewer/no-unique-content, so there's
// nothing for a crawler to usefully index there (see the `robots: {
// index: false }` metadata on app/profile/page.tsx and
// app/profile/gels/page.tsx for the same boundary drawn per-page).

import type { MetadataRoute } from "next";

const BASE_URL = "https://gelcards.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow:     "/",
      disallow:  ["/admin", "/api", "/profile", "/auth"],
    },
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
