// app/admin/creator-approvals/page.tsx
//
// Developer-only Breaker/Content Creator approval queue. Access is granted
// by hand via prisma/make-admin.ts — there's no in-app way to reach this
// otherwise.

import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminUserId } from "@/lib/admin";
import { getCreatorApprovalQueue } from "@/lib/data/creatorApprovals";
import AdminCreatorApprovalsClient from "@/components/admin/AdminCreatorApprovalsClient";

export default async function AdminCreatorApprovalsPage() {
  const adminUserId = await getAdminUserId();
  if (!adminUserId) notFound();

  const initialPage = await getCreatorApprovalQueue({ status: "PENDING", page: 1 });

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link href="/admin" className="text-sm text-slate-400 hover:text-white transition-colors">
          &larr; Admin
        </Link>
        <h1 className="text-2xl font-bold text-white mt-2 mb-1">Breaker/Creator Approval</h1>
        <p className="text-sm text-slate-400 mb-8">
          Every account that chose &quot;Breaker&quot; or &quot;Content Creator&quot; during sign-up.
          Pending shows the longest-waiting requests first; approving or
          rejecting decides whether their profile Links go public.
        </p>
        <AdminCreatorApprovalsClient initialPage={initialPage} />
      </div>
    </div>
  );
}
