// app/admin/homepage-gels/page.tsx
//
// Lets the admin choose which individual logged gels are featured in the
// home page hero's carousel, and reorder them. See
// components/admin/AdminHomepageGelsClient.tsx. Same admin-gate pattern as
// app/admin/homepage/page.tsx, just for individual gels instead of sets.

import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminUserId } from "@/lib/admin";
import AdminHomepageGelsClient from "@/components/admin/AdminHomepageGelsClient";

export default async function AdminHomepageGelsPage() {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) notFound();

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link href="/admin" className="text-sm text-slate-400 hover:text-white transition-colors">
          &larr; Admin
        </Link>
        <h1 className="text-2xl font-bold text-white mt-2 mb-1">Homepage Gels Display</h1>
        <p className="text-sm text-slate-400 mb-8">
          Choose which logged gels are featured in the home page hero&apos;s carousel, and reorder them.
        </p>

        <AdminHomepageGelsClient />
      </div>
    </div>
  );
}
