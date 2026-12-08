// components/admin/AdminCreatorApprovalsClient.tsx
"use client";

import { useState, useCallback } from "react";
import Image from "next/image";
import { getInitials } from "@/lib/initials";
import type { CreatorApprovalEntry, CreatorApprovalFilters, CreatorApprovalPage } from "@/lib/data/creatorApprovals";

const USER_TYPE_LABELS: Record<string, string> = {
  BREAKER:         "Breaker",
  CONTENT_CREATOR: "Content Creator",
};

const LINK_LABELS: { key: keyof CreatorApprovalEntry["links"]; label: string }[] = [
  { key: "instagram",    label: "Instagram" },
  { key: "youtube",      label: "YouTube" },
  { key: "whatnot",      label: "Whatnot" },
  { key: "fanaticsLive", label: "Fanatics Live" },
  { key: "ebay",         label: "eBay" },
  { key: "website",      label: "Website" },
];

type Tab = "PENDING" | "DECIDED";

function hasAnyFilter(filters: CreatorApprovalFilters): boolean {
  return Boolean(filters.name?.trim() || filters.userType);
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function ApprovalRow({
  entry,
  onApprove,
  onReject,
  busy,
}: {
  entry: CreatorApprovalEntry;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  busy: boolean;
}) {
  const filledLinks = LINK_LABELS.filter((l) => entry.links[l.key]);

  return (
    <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80">
      <div className="shrink-0">
        {entry.profileImage ? (
          <Image src={entry.profileImage} alt={`${entry.name}'s profile picture`} width={40} height={40} className="w-10 h-10 rounded-full object-cover border border-slate-700/50" />
        ) : (
          <div className="w-10 h-10 rounded-full bg-black border border-slate-700/50 flex items-center justify-center text-xs font-bold text-white">
            {getInitials(entry.name ?? "")}
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <p className="text-sm font-semibold text-slate-200 truncate">{entry.name ?? "A user"}</p>
          <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border bg-blue-500/15 text-blue-300 border-blue-500/30 whitespace-nowrap">
            {USER_TYPE_LABELS[entry.userType] ?? entry.userType}
          </span>
          {entry.creatorApprovalStatus !== "PENDING" && (
            <span
              className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border whitespace-nowrap ${
                entry.creatorApprovalStatus === "APPROVED"
                  ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  : "bg-red-500/15 text-red-300 border-red-500/30"
              }`}
            >
              {entry.creatorApprovalStatus === "APPROVED" ? "Approved" : "Rejected"}
            </span>
          )}
        </div>
        {entry.handle && <p className="text-xs text-slate-500">@{entry.handle}</p>}
        <p className="text-[11px] text-slate-500 mt-1">
          Signed up {formatDate(entry.createdAt)}
          {entry.breakerProfileName && <> · Breaker profile: <span className="text-slate-400">{entry.breakerProfileName}</span></>}
        </p>
        {filledLinks.length > 0 ? (
          <p className="text-[11px] text-slate-400 mt-1">
            Links filled in: {filledLinks.map((l) => l.label).join(", ")}
          </p>
        ) : (
          <p className="text-[11px] text-slate-600 italic mt-1">No links added yet</p>
        )}
      </div>

      {entry.creatorApprovalStatus === "PENDING" && (
        <div className="shrink-0 flex gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => onApprove(entry.id)}
            className="px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-40 transition-colors"
          >
            Approve
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onReject(entry.id)}
            className="px-2 py-1 rounded-md text-[11px] font-semibold bg-red-500/15 text-red-300 border border-red-500/30 hover:bg-red-500/25 disabled:opacity-40 transition-colors"
          >
            Reject
          </button>
        </div>
      )}
    </div>
  );
}

function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pt-4 border-t border-slate-800/60">
      <p className="text-xs text-slate-500 tabular-nums">
        Showing{" "}
        <span className="text-slate-300 font-medium">
          {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}
        </span>{" "}
        of <span className="text-slate-300 font-medium">{total.toLocaleString()}</span> accounts
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-700/50 text-slate-300 hover:bg-slate-800/60 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>
        <span className="px-3 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 text-xs text-slate-300 tabular-nums font-medium">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Next page"
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-700/50 text-slate-300 hover:bg-slate-800/60 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export default function AdminCreatorApprovalsClient({ initialPage }: { initialPage: CreatorApprovalPage }) {
  const [tab, setTab]                   = useState<Tab>("PENDING");
  const [data, setData]                 = useState<CreatorApprovalPage>(initialPage);
  const [filterInputs, setFilterInputs] = useState<CreatorApprovalFilters>({});
  const [activeFilters, setActiveFilters] = useState<CreatorApprovalFilters>({});
  const [loading, setLoading]           = useState(false);
  const [busyId, setBusyId]             = useState<string | null>(null);

  const fetchPage = useCallback(async (nextTab: Tab, nextFilters: CreatorApprovalFilters, nextPage: number) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ status: nextTab, page: String(nextPage) });
      if (nextFilters.name?.trim()) params.set("name", nextFilters.name.trim());
      if (nextFilters.userType) params.set("userType", nextFilters.userType);
      const res = await fetch(`/api/admin/creator-approvals?${params.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  const handleTabChange = useCallback((nextTab: Tab) => {
    if (nextTab === tab) return;
    setTab(nextTab);
    void fetchPage(nextTab, activeFilters, 1);
  }, [tab, activeFilters, fetchPage]);

  const applyFilters = useCallback(() => {
    setActiveFilters(filterInputs);
    void fetchPage(tab, filterInputs, 1);
  }, [tab, filterInputs, fetchPage]);

  const handleFilterKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    applyFilters();
  }, [applyFilters]);

  const clearFilters = useCallback(() => {
    setFilterInputs({});
    setActiveFilters({});
    void fetchPage(tab, {}, 1);
  }, [tab, fetchPage]);

  const handlePageChange = useCallback((nextPage: number) => {
    void fetchPage(tab, activeFilters, nextPage);
  }, [tab, activeFilters, fetchPage]);

  const removeLocally = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== id),
      total: Math.max(0, prev.total - 1),
    }));
  }, []);

  const decide = useCallback(async (id: string, action: "APPROVE" | "REJECT") => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/creator-approvals/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      // Decided accounts leave the Pending tab — dropping it here is what
      // makes it "move" to Decided; it'll be there next time that tab opens.
      if (res.ok) removeLocally(id);
      else alert((await res.json().catch(() => ({})))?.error ?? "Failed to update");
    } finally {
      setBusyId(null);
    }
  }, [removeLocally]);

  const handleApprove = useCallback((id: string) => decide(id, "APPROVE"), [decide]);
  const handleReject  = useCallback((id: string) => {
    if (!confirm("Reject this account? Their profile Links will stay hidden from the public.")) return;
    void decide(id, "REJECT");
  }, [decide]);

  return (
    <div className="space-y-5">
      {/* ── Tabs ─────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2 border-b border-slate-800">
        {([
          ["PENDING", "Pending"],
          ["DECIDED", "Decided"],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => handleTabChange(value)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === value
                ? "border-blue-500 text-white"
                : "border-transparent text-slate-500 hover:text-slate-300"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── Filters ──────────────────────────────────────────────────── */}
      <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label htmlFor="creator-filter-name" className="block text-[11px] font-medium text-slate-500 mb-1">
              Name / Handle
            </label>
            <input
              id="creator-filter-name"
              type="text"
              value={filterInputs.name ?? ""}
              onChange={(e) => setFilterInputs((prev) => ({ ...prev, name: e.target.value }))}
              onKeyDown={handleFilterKeyDown}
              placeholder="Search..."
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 text-sm text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/30 transition-all duration-150"
            />
          </div>
          <div>
            <label htmlFor="creator-filter-type" className="block text-[11px] font-medium text-slate-500 mb-1">
              Role
            </label>
            <select
              id="creator-filter-type"
              value={filterInputs.userType ?? ""}
              onChange={(e) => setFilterInputs((prev) => ({ ...prev, userType: (e.target.value || undefined) as CreatorApprovalFilters["userType"] }))}
              className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800/60 border border-slate-700/50 text-sm text-slate-200 focus:outline-none focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/30 transition-all duration-150 cursor-pointer"
            >
              <option value="">All</option>
              <option value="BREAKER">Breaker</option>
              <option value="CONTENT_CREATOR">Content Creator</option>
            </select>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={applyFilters}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30 hover:bg-blue-500/25 transition-colors"
          >
            Apply Filters
          </button>
          {hasAnyFilter(filterInputs) && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white transition-colors"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* ── List ─────────────────────────────────────────────────────── */}
      {data.users.length === 0 ? (
        <p className="text-sm text-slate-500 italic">
          {loading ? "Loading…" : hasAnyFilter(activeFilters) ? "No accounts match these filters." : "Nothing here."}
        </p>
      ) : (
        <div className={`space-y-2 transition-opacity ${loading ? "opacity-50" : ""}`}>
          {data.users.map((entry) => (
            <ApprovalRow key={entry.id} entry={entry} onApprove={handleApprove} onReject={handleReject} busy={busyId !== null} />
          ))}
        </div>
      )}

      <Pagination
        page={data.page}
        pageSize={data.pageSize}
        total={data.total}
        totalPages={data.totalPages}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
