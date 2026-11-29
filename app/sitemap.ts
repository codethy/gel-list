// app/sitemap.ts
//
// Next.js's file-based sitemap convention — served at /sitemap.xml.
// Lists every set checklist page (the highest-value, keyword-rich content
// on the site) plus the category/subcategory browse pages and a few static
// pages. Deliberately excludes /profile, /u/[handle], /admin, and /auth —
// see app/robots.ts for the same boundary drawn there.

import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { categoryToSlug, subCategoryToSlug, SUBCATEGORY_TO_CATEGORY } from "@/lib/taxonomy";

const BASE_URL = "https://gelcards.com";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [sets, subCategoryCombos] = await Promise.all([
    prisma.cardSet.findMany({ select: { slug: true, updatedAt: true } }),
    prisma.cardSet.findMany({
      select:   { category: true, subCategory: true },
      distinct: ["category", "subCategory"],
    }),
  ]);

  // Only combos that still match the canonical taxonomy — subCategory is
  // free-text (see lib/taxonomy.ts), so a drifted value wouldn't resolve
  // back to a real /categories/[category]/[subcategory] page anyway.
  const validCombos = subCategoryCombos.filter(
    (c) => SUBCATEGORY_TO_CATEGORY[c.subCategory] === c.category
  );

  const staticEntries: MetadataRoute.Sitemap = [
    { url: BASE_URL, changeFrequency: "daily", priority: 1 },
    { url: `${BASE_URL}/eql-tracker`, changeFrequency: "weekly", priority: 0.5 },
    { url: `${BASE_URL}/contact`, changeFrequency: "yearly", priority: 0.3 },
  ];

  const categorySlugs = [...new Set(validCombos.map((c) => categoryToSlug(c.category)))];
  const categoryEntries: MetadataRoute.Sitemap = categorySlugs.map((slug) => ({
    url:             `${BASE_URL}/categories/${slug}`,
    changeFrequency: "weekly",
    priority:        0.6,
  }));

  const subCategoryEntries: MetadataRoute.Sitemap = validCombos.map((c) => ({
    url:             `${BASE_URL}/categories/${categoryToSlug(c.category)}/${subCategoryToSlug(c.subCategory)}`,
    changeFrequency: "weekly",
    priority:        0.6,
  }));

  const setEntries: MetadataRoute.Sitemap = sets.map((s) => ({
    url:             `${BASE_URL}/sets/${s.slug}`,
    lastModified:    s.updatedAt,
    changeFrequency: "weekly",
    priority:        0.8,
  }));

  return [...staticEntries, ...categoryEntries, ...subCategoryEntries, ...setEntries];
}
