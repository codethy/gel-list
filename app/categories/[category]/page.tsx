// app/categories/[category]/page.tsx
//
// "See all" destination for a home page category section (Sports /
// Entertainment / Trading Card Games). Divided into one section per
// subcategory, in the same order as the Sidebar's filter list — each
// showing up to 10 sets and its own "See all" link through to
// /categories/[category]/[subcategory] for the full list.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { slugToCategory, categoryToSlug, subCategoryToSlug } from "@/lib/taxonomy";
import { getCategoryOverviewSections } from "@/lib/data/homepage";
import { SetCard } from "@/components/SetCard";
import SeeAllLink from "@/components/SeeAllLink";

interface PageProps {
  params: Promise<{ category: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { category: categorySlug } = await params;
  const parent = slugToCategory(categorySlug);
  if (!parent) return {};

  return {
    title: `${parent.label} Card Sets | Gel Cards`,
    description: `Browse every ${parent.label} card set on Gel Cards, organized by category, and track the cards you own.`,
  };
}

export default async function CategoryOverviewPage({ params }: PageProps) {
  const { category: categorySlug } = await params;
  const parent = slugToCategory(categorySlug);
  if (!parent) notFound();

  const sections = await getCategoryOverviewSections(parent.enumValue as "SPORTS" | "ENTERTAINMENT" | "TCG");

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-7xl mx-auto px-8 py-8">
        <Link href="/" className="text-sm text-zinc-500 hover:text-white transition-colors">
          &larr; Home
        </Link>
        <h1 className="text-3xl font-black text-white tracking-tight mt-2 mb-8">
          {parent.label}
        </h1>

        <div className="flex flex-col">
          {(() => {
            // The first section with any sets at all is the one whose
            // first row actually renders above the fold — an earlier
            // section with zero sets renders a text message instead of a
            // grid, so index alone can't tell us which section is really
            // first.
            const firstNonEmptySectionId = sections.find((s) => s.sets.length > 0)?.subCategoryId;
            return sections.map((section) => (
              <section key={section.subCategoryId} className="mb-10">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold text-white tracking-tight">
                    {section.label}
                  </h2>
                  <SeeAllLink
                    href={`/categories/${categoryToSlug(parent.enumValue)}/${subCategoryToSlug(section.subCategoryId)}`}
                  />
                </div>

                {section.sets.length === 0 ? (
                  <p className="text-zinc-600 text-sm py-6">
                    No sets yet — more will be added here in the future.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
                    {/* 5 matches this grid's widest breakpoint
                        (xl:grid-cols-5) — the most cards that could ever
                        be in the first visible row. */}
                    {section.sets.map((set, i) => (
                      <SetCard
                        key={set.id}
                        set={set}
                        priority={section.subCategoryId === firstNonEmptySectionId && i < 5}
                      />
                    ))}
                  </div>
                )}
              </section>
            ));
          })()}
        </div>
      </div>
    </div>
  );
}
