// app/sets/[slug]/page.tsx

import type { Metadata }    from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions }      from "@/app/api/auth/[...nextauth]/route";
import { getSetDetail, getSetMetadata, type SetDetailData } from "@/lib/data/sets";
import { prisma }           from "@/lib/prisma";
import { categoryLabel, subCategoryLabel, categoryToSlug, subCategoryToSlug } from "@/lib/taxonomy";
import SetDetailClient      from "@/components/set-detail/SetDetailClient";

const BASE_URL = "https://gelcards.com";

interface PageProps {
  // ── FIX: In Next.js 15, params is a Promise — the type must reflect this.
  // The code already correctly uses `await params` below, but without this
  // type annotation TypeScript will report an error on that await expression.
  params: Promise<{ slug: string }>;
}

// BreadcrumbList gives Google a documented, reliably-rendered rich result
// (the Home > Category > Subcategory > Set trail shown under the search
// result instead of a raw URL). The ItemList only lists the cards actually
// present in the first server-rendered page (checklistRows) — not every
// card in the set, which can run into the tens of thousands — since
// structured data is supposed to describe what's actually visible on the
// page, not a superset of it; numberOfItems still reflects the true total
// distinct-card count (checklistMeta.total) per schema.org's own ItemList
// convention for a paginated list.
function buildSetJsonLd(data: SetDetailData) {
  const catLabel = categoryLabel(data.category);
  const subLabel = subCategoryLabel(data.category, data.subCategory);
  const catSlug  = categoryToSlug(data.category);
  const subSlug  = subCategoryToSlug(data.subCategory);
  const setUrl   = `${BASE_URL}/sets/${data.slug}`;

  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${data.setName} Checklist`,
    description: `Browse the full checklist for ${data.setName} — see every card, parallel, and print run, and track which ones you own.`,
    url: setUrl,
    ...(data.imageUrl ? { image: data.imageUrl } : {}),
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: BASE_URL },
        { "@type": "ListItem", position: 2, name: catLabel, item: `${BASE_URL}/categories/${catSlug}` },
        { "@type": "ListItem", position: 3, name: subLabel, item: `${BASE_URL}/categories/${catSlug}/${subSlug}` },
        // No "item" URL on the last entry — it's the current page, per
        // Google's own BreadcrumbList examples.
        { "@type": "ListItem", position: 4, name: data.setName },
      ],
    },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: data.checklistMeta.total,
      itemListElement: data.checklistRows.map((row, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: [row.cardNumber, row.playerName].filter(Boolean).join(" "),
      })),
    },
  };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const set = await getSetMetadata(slug);
  if (!set) return {};

  const title = `${set.name} Checklist | Gel Cards`;
  // Falls back to the old generic line for the rare set that somehow has
  // no description (e.g. one created directly against the DB, bypassing
  // prisma/create-set.ts / import-checklist.ts) rather than shipping an
  // empty meta description.
  const description = set.description
    ?? `Browse the full checklist for ${set.name} — see every card, parallel, and print run, and track which ones you own.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: set.imageUrl ? [{ url: set.imageUrl }] : undefined,
    },
  };
}

export default async function SetDetailPage({ params }: PageProps) {

  // ── 1. Resolve the set from the URL ───────────────────────────────────────
  // params must be awaited before accessing any property on it in Next.js 15.
  // getSetMetadata accepts either the real slug or (for backward
  // compatibility with an old bookmarked/shared/already-indexed link) the
  // raw CardSet id — if the param doesn't match the set's actual slug,
  // permanently redirect to the canonical URL rather than serving content
  // at two different addresses.
  const { slug } = await params;
  const set = await getSetMetadata(slug);
  if (!set) notFound();
  if (set.slug !== slug) permanentRedirect(`/sets/${set.slug}`);

  // ── 2. Get the logged-in user's id (null if not logged in) ───────────────
  // We look up by email rather than using session.user.id directly because
  // the session token may not always carry the database id reliably.
  const session = await getServerSession(authOptions);
  let userId: string | null = null;

  if (session?.user?.email) {
    const user = await prisma.user.findUnique({
      where:  { email: session.user.email },
      select: { id: true },
    });
    userId = user?.id ?? null;
  }

  // ── 3. Fetch all data for this page ──────────────────────────────────────
  // getSetDetail fetches the set metadata, the user's gels, the checklist
  // rows (now including cardNumber, imageUrl, status, and notes), available
  // teams for filtering, and all card templates for the Add Gel modal.
  const data = await getSetDetail(set.id, userId);

  // ── 4. 404 if the set doesn't exist ──────────────────────────────────────
  if (!data) notFound();

  // ── 5. Pass all data to the client component ──────────────────────────────
  // No changes needed here — SetDetailClient receives the same props as
  // before. The checklist rows now carry the extra fields automatically
  // because getSetDetail and the checklist API route have been updated.
  //
  // JSON-LD is rendered as a plain <script> tag rather than through
  // next/script (which defers/loads async — unnecessary for an inline,
  // already-tiny JSON blob a crawler just needs to see in the initial
  // HTML). The `<` escape guards against a card/player name that happens
  // to contain "</script>" breaking out of the tag.
  const jsonLd = JSON.stringify(buildSetJsonLd(data)).replace(/</g, "\\u003c");

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <SetDetailClient
        setId={data.setId}
        setSlug={data.slug}
        setName={data.setName}
        category={data.category}
        subCategory={data.subCategory}
        year={data.year}
        brand={data.brand}
        totalPrintRunInSet={data.totalPrintRunInSet}
        totalCardsInSet={data.totalCardsInSet}
        chasesPulledInSet={data.chasesPulledInSet}
        totalChaseCardsInSet={data.totalChaseCardsInSet}
        hasOneOfOneInSet={data.hasOneOfOneInSet}
        oneOfOneFoundInSet={data.oneOfOneFoundInSet}
        imageUrl={data.imageUrl}
        initialGels={data.userGels}
        initialYourGelsPinnedIds={data.yourGelsPinnedIds}
        recentPulls={data.recentPulls}
        initialRows={data.checklistRows}
        initialMeta={data.checklistMeta}
        availableTeams={data.availableTeams}
        availableCategories={data.availableCategories}
        availableTiers={data.availableTiers}
        products={data.products}
        purchaseLocations={data.purchaseLocations}
        breakers={data.breakers}
        initialPacksOpened={data.packsOpened}
        userLastGelCity={data.userLastGelCity}
        userLastGelCountry={data.userLastGelCountry}
        userLastSightingMethod={data.userLastSightingMethod}
        userLastSightingMonth={data.userLastSightingMonth}
        userLastSightingYear={data.userLastSightingYear}
        userLastSightingCountry={data.userLastSightingCountry}
      />
    </>
  );
}
