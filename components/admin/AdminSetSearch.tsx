// components/admin/AdminSetSearch.tsx
//
// Searchable "Set" picker for AdminBreakerAddSetModal — debounced live
// search against /api/sets (same endpoint the Navbar's SetSearchBar uses),
// rendered via a portal into document.body like BreakerSearch, since this
// lives inside a scrollable modal where a plain absolutely positioned
// dropdown would get clipped once the modal scrolls.

"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";

export interface SetSearchOption {
  id:   string;
  name: string;
  year: number;
}

const DEBOUNCE_MS = 250;

export default function AdminSetSearch({
  selectedName,
  onSelect,
  placeholder = "Search for a set...",
}: {
  // Controlled display value — the parent passes the currently-selected
  // set's name (or "" if none), the same pattern BreakerSearch's `value`
  // prop uses.
  selectedName: string;
  onSelect: (set: SetSearchOption | null) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState(selectedName);
  const [results, setResults] = useState<SetSearchOption[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [rect, setRect] = useState<{ top: number; left: number; width: number } | null>(null);
  const [mounted, setMounted] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setQuery(selectedName);
  }, [selectedName]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await fetch(`/api/sets?search=${encodeURIComponent(trimmed)}&limit=8&withPrintRun=false`);
        if (!res.ok) return;
        const data = await res.json();
        const sets: SetSearchOption[] = (data.sets ?? []).map(
          (s: { id: string; name: string; year: number }) => ({ id: s.id, name: s.name, year: s.year })
        );
        setResults(sets);
      } catch {
        setResults([]);
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [query]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current && !containerRef.current.contains(target) &&
        !(target instanceof Element && target.closest('[data-set-search-list="true"]'))
      ) {
        setIsOpen(false);
        setQuery(selectedName);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [selectedName]);

  // Same "close rather than chase" behavior as BreakerSearch — recompute
  // position on open, close on scroll/resize instead of repositioning live.
  useLayoutEffect(() => {
    if (!isOpen || !inputRef.current) return;
    const update = () => {
      const r = inputRef.current!.getBoundingClientRect();
      setRect({ top: r.bottom, left: r.left, width: r.width });
    };
    update();
    function handleScrollOrResize() {
      setIsOpen(false);
    }
    window.addEventListener("scroll", handleScrollOrResize, true);
    window.addEventListener("resize", handleScrollOrResize);
    return () => {
      window.removeEventListener("scroll", handleScrollOrResize, true);
      window.removeEventListener("resize", handleScrollOrResize);
    };
  }, [isOpen]);

  const dropdown =
    mounted && isOpen && results.length > 0 && rect
      ? createPortal(
          <AnimatePresence>
            <motion.div
              data-set-search-list="true"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              style={{ position: "fixed", top: rect.top + 4, left: rect.left, width: rect.width, zIndex: 9999 }}
              className="rounded-xl bg-slate-900 border border-slate-700/60 shadow-xl shadow-black/40 overflow-hidden max-h-52 overflow-y-auto"
            >
              {results.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSelect(s);
                    setQuery(s.name);
                    setIsOpen(false);
                  }}
                  className="w-full px-3 py-2.5 text-left text-sm text-slate-200 font-medium hover:bg-slate-800/80 transition-colors duration-100 border-b border-slate-800/60 last:border-0"
                >
                  {s.name} <span className="text-slate-500 font-normal">({s.year})</span>
                </button>
              ))}
            </motion.div>
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className="relative">
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          onSelect(null);
          setIsOpen(true);
        }}
        onFocus={() => setIsOpen(true)}
        placeholder={placeholder}
        className="w-full px-3 py-2.5 rounded-xl bg-slate-900/60 border border-slate-700/50 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/30 transition-all duration-150"
      />
      {dropdown}
    </div>
  );
}
