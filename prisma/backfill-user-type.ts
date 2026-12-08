// prisma/backfill-user-type.ts
// ─────────────────────────────────────────────────────────────────────────────
// One-time migration: every account created before the "Are you a..." role
// picker existed (see components/NameSetupModal.tsx) has userType: null.
// Defaults all of them to "Collector" — auto-APPROVED, same as a brand new
// Collector sign-up (see app/api/user/onboarding/route.ts) — so every
// existing user keeps full access to the profile Links section this
// feature added, with nothing further required of them.
//
// Safe to re-run — only ever touches rows with userType: null, so a user
// who later explicitly picks Breaker/Content Creator (not reachable for an
// existing account without re-onboarding, but defensive anyway) is never
// touched again.
//
// HOW TO RUN (from your project root):
//   npx tsx prisma/backfill-user-type.ts
// ─────────────────────────────────────────────────────────────────────────────

import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { Pool }         from "pg";
import { PrismaPg }     from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

if (!process.env.DATABASE_URL) {
  console.error("\n❌ ERROR: DATABASE_URL was not found in .env.local.\n");
  process.exit(1);
}

const pool    = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma  = new PrismaClient({ adapter } as any);

async function main() {
  const result = await prisma.user.updateMany({
    where: { userType: null },
    data:  { userType: "COLLECTOR", creatorApprovalStatus: "APPROVED" },
  });

  console.log(`Defaulted ${result.count} existing user(s) to Collector.`);

  await prisma.$disconnect();
  await pool.end();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  await pool.end();
  process.exit(1);
});
