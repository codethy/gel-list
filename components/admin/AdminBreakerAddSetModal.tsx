// components/admin/AdminBreakerAddSetModal.tsx
//
// "Add Set" popup on /admin/breaker-profiles — lets an admin attribute box
// openings to a breaker across one or more sets in one go, without having
// to leave this page and hunt down each set's own Products table. Search
// for a set -> pick one of its catalog products -> enter how many were
// opened; "Add Product" repeats for another product in the same set,
// "Add New Set" starts another set block. Each (set, product, quantity)
// entry is applied via the exact same endpoint the "+" button on a set's
// own admin Products table uses
// (app/api/admin/sets/[id]/products/[productId]/opened/route.ts), so this
// is just a faster way to attribute openings that already works the usual
// way everywhere else (adminOpenedAdjustment + a BreakerProductOpening row).

"use client";

import { useEffect, useState } from "react";
import { Label, Input, Select } from "@/components/set-detail/AddGelModal";
import AdminSetSearch, { type SetSearchOption } from "./AdminSetSearch";

interface ProductOption {
  id:    string;
  label: string;
}

interface ProductRowState {
  key:       string;
  productId: string;
  quantity:  string;
}

interface SetBlockState {
  key:             string;
  set:             SetSearchOption | null;
  products:        ProductOption[];
  loadingProducts: boolean;
  rows:            ProductRowState[];
}

function emptyBlock(): SetBlockState {
  return { key: crypto.randomUUID(), set: null, products: [], loadingProducts: false, rows: [] };
}

function emptyRow(): ProductRowState {
  return { key: crypto.randomUUID(), productId: "", quantity: "" };
}

export default function AdminBreakerAddSetModal({
  breaker,
  onClose,
}: {
  breaker: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const [blocks, setBlocks] = useState<SetBlockState[]>([emptyBlock()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (breaker) {
      setBlocks([emptyBlock()]);
      setError(null);
    }
  }, [breaker]);

  if (!breaker) return null;

  async function handleSelectSet(blockKey: string, set: SetSearchOption | null) {
    setBlocks((prev) => prev.map((b) => (b.key === blockKey ? { ...b, set, products: [], rows: [] } : b)));
    if (!set) return;

    setBlocks((prev) => prev.map((b) => (b.key === blockKey ? { ...b, loadingProducts: true } : b)));
    try {
      const res = await fetch(`/api/admin/sets/${set.id}`);
      const data = await res.json().catch(() => ({}));
      const products: ProductOption[] = res.ok
        ? (data.products ?? []).map((p: { id: string; label: string }) => ({ id: p.id, label: p.label }))
        : [];
      setBlocks((prev) =>
        prev.map((b) =>
          b.key === blockKey ? { ...b, products, loadingProducts: false, rows: [emptyRow()] } : b
        )
      );
    } catch {
      setBlocks((prev) => prev.map((b) => (b.key === blockKey ? { ...b, loadingProducts: false } : b)));
    }
  }

  function updateRow(blockKey: string, rowKey: string, field: "productId" | "quantity", value: string) {
    setBlocks((prev) =>
      prev.map((b) =>
        b.key === blockKey
          ? { ...b, rows: b.rows.map((r) => (r.key === rowKey ? { ...r, [field]: value } : r)) }
          : b
      )
    );
  }

  function addProductRow(blockKey: string) {
    setBlocks((prev) =>
      prev.map((b) => (b.key === blockKey ? { ...b, rows: [...b.rows, emptyRow()] } : b))
    );
  }

  function removeProductRow(blockKey: string, rowKey: string) {
    setBlocks((prev) =>
      prev.map((b) => (b.key === blockKey ? { ...b, rows: b.rows.filter((r) => r.key !== rowKey) } : b))
    );
  }

  function addSetBlock() {
    setBlocks((prev) => [...prev, emptyBlock()]);
  }

  function removeSetBlock(blockKey: string) {
    setBlocks((prev) => prev.filter((b) => b.key !== blockKey));
  }

  function handleClose() {
    setBlocks([emptyBlock()]);
    setError(null);
    onClose();
  }

  async function handleSubmit() {
    if (!breaker) return;
    const entries: { setId: string; productId: string; quantity: number }[] = [];
    for (const block of blocks) {
      if (!block.set) continue;
      for (const row of block.rows) {
        if (!row.productId) continue;
        const quantity = Number(row.quantity);
        if (!Number.isInteger(quantity) || quantity <= 0) continue;
        entries.push({ setId: block.set.id, productId: row.productId, quantity });
      }
    }

    if (entries.length === 0) {
      setError("Select at least one set and product, with a quantity greater than 0.");
      return;
    }

    setSubmitting(true);
    setError(null);
    for (const entry of entries) {
      const res = await fetch(`/api/admin/sets/${entry.setId}/products/${entry.productId}/opened`, {
        method:  "PATCH",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ delta: entry.quantity, breakerId: breaker.id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setSubmitting(false);
        setError(
          (data.error ?? "Failed to save one of the entries.") +
          " Any entries already saved before this one were still applied."
        );
        return;
      }
    }
    setSubmitting(false);
    handleClose();
  }

  const canSubmit = !submitting && blocks.some((b) => b.set && b.rows.some((r) => r.productId && Number(r.quantity) > 0));

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
      <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-700/50 bg-slate-900 p-6">
        <div className="flex items-start justify-between gap-3 mb-1">
          <h2 className="text-lg font-bold text-white">Add Set — {breaker.name}</h2>
          <button
            type="button"
            onClick={handleClose}
            className="shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <p className="text-xs text-slate-400 mb-5">
          Attribute box openings to {breaker.name} across one or more sets.
        </p>

        <div className="flex flex-col gap-4">
          {blocks.map((block) => (
            <div key={block.key} className="rounded-xl border border-slate-700/50 bg-slate-800/30 p-4">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex-1">
                  <Label>Set</Label>
                  <AdminSetSearch
                    selectedName={block.set?.name ?? ""}
                    onSelect={(set) => handleSelectSet(block.key, set)}
                  />
                </div>
                {blocks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeSetBlock(block.key)}
                    className="shrink-0 mt-6 p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors"
                    aria-label="Remove set"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>

              {block.set && (
                <div className="flex flex-col gap-3">
                  {block.loadingProducts && <p className="text-xs text-slate-500">Loading products...</p>}

                  {!block.loadingProducts && block.rows.map((row) => (
                    <div key={row.key} className="flex items-end gap-2">
                      <div className="flex-1">
                        <Label>Product</Label>
                        <Select
                          value={row.productId}
                          onChange={(e) => updateRow(block.key, row.key, "productId", e.target.value)}
                          disabled={block.products.length === 0}
                        >
                          <option value="" className="bg-slate-900">
                            {block.products.length === 0 ? "No products added for this set yet" : "Select a product..."}
                          </option>
                          {block.products.map((p) => (
                            <option key={p.id} value={p.id} className="bg-slate-900">{p.label}</option>
                          ))}
                        </Select>
                      </div>
                      <div className="w-28">
                        <Label>Boxes Opened</Label>
                        <Input
                          type="number"
                          min={1}
                          value={row.quantity}
                          onChange={(e) => updateRow(block.key, row.key, "quantity", e.target.value)}
                          placeholder="e.g. 2"
                        />
                      </div>
                      {block.rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeProductRow(block.key, row.key)}
                          className="shrink-0 mb-0.5 p-2.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition-colors"
                          aria-label="Remove product"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M18 6L6 18M6 6l12 12" />
                          </svg>
                        </button>
                      )}
                    </div>
                  ))}

                  {!block.loadingProducts && block.products.length > 0 && (
                    <button
                      type="button"
                      onClick={() => addProductRow(block.key)}
                      className="self-start text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      + Add Product
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={addSetBlock}
          className="mt-4 text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors"
        >
          + Add New Set
        </button>

        {error && <p className="text-xs text-red-400 mt-4">{error}</p>}

        <div className="flex gap-3 pt-5">
          <button
            type="button"
            onClick={handleClose}
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-700/50 text-sm text-slate-300 hover:bg-slate-800/60 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="flex-1 px-4 py-2.5 rounded-xl bg-blue-600 text-sm font-semibold text-white hover:bg-blue-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
