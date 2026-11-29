// prisma/backfill-set-slugs.ts
// ─────────────────────────────────────────────────────────────────────────────
// One-time migration: populates CardSet.slug (added nullable in migration
// 20261129014500_add_cardset_slug) for every existing set that doesn't have
// one yet, deriving it from `name` via the same generateUniqueSetSlug used
// for every new set going forward (see lib/taxonomy.ts). Safe to re-run —
// it only ever touches rows where slug is still null.
//
// Run this, confirm every CardSet has a slug, THEN flip schema.prisma's
// `slug String? @unique` to `slug String @unique` and run a follow-up
// migration — see the comment on CardSet.slug in schema.prisma.
//
// HOW TO RUN (from your project root):
//   npx tsx prisma/backfill-set-slugs.ts
// ─────────────────────────────────────────────────────────────────────────────

import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { Pool }         from "pg";
import { PrismaPg }     from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { generateUniqueSetSlug } from "../lib/taxonomy";

if (!process.env.DATABASE_URL) {
  console.error("\n❌ ERROR: DATABASE_URL was not found in .env.local.\n");
  process.exit(1);
}

const pool    = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma  = new PrismaClient({ adapter } as any);

async function main() {
  // `slug` is now a required column (see schema.prisma) — this backfill's
  // job is historically done, kept only as a record of how it was run
  // while the column was still nullable. Filtering in JS rather than via
  // `where: { slug: null }` keeps this script type-valid against today's
  // schema (a non-null `string` can't be queried for null) without
  // changing what it actually does: still a no-op everywhere a slug
  // already exists.
  const allSets = await prisma.cardSet.findMany({
    select:  { id: true, name: true, slug: true },
    orderBy: { createdAt: "asc" },
  });
  const sets = allSets.filter((s) => !s.slug);

  console.log(`Found ${sets.length} set(s) without a slug.\n`);

  for (const set of sets) {
    // Sequential, not Promise.all — generateUniqueSetSlug reads currently
    // taken slugs each call, so two sets with the same name running
    // concurrently could both compute the same "next available" suffix.
    const slug = await generateUniqueSetSlug(prisma, set.name);
    await prisma.cardSet.update({ where: { id: set.id }, data: { slug } });
    console.log(`  ${set.name}  ->  ${slug}`);
  }

  const stillMissing = (await prisma.cardSet.findMany({ select: { slug: true } })).filter((s) => !s.slug).length;
  console.log(`\n✅ Done. Sets still without a slug: ${stillMissing}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
