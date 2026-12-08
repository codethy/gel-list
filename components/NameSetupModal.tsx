// components/NameSetupModal.tsx
//
// Blocking pop-up shown to a user the first time they sign in, requiring
// them to pick who they are and their own display name before using the
// app (see User.hasCustomName in prisma/schema.prisma). Mounted globally in
// components/Providers.tsx so it appears regardless of which page they
// land on first.
//
// "Are you a..." is asked first — the name field (and everything below it)
// only appears once a role is picked. Picking "Breaker" swaps the plain
// name input for a searchable dropdown over every unclaimed BreakerProfile
// (see app/api/breaker-profiles/available/route.ts); picking an existing
// one there (or typing a name that matches one exactly) claims it for this
// account on submit, otherwise a brand-new BreakerProfile is created for
// them — see app/api/user/onboarding/route.ts.

"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { dispatchWelcome } from "@/lib/welcomeEvent";
import { USER_TYPE_OPTIONS } from "@/lib/userTypes";
import BreakerSearch, { type BreakerOption } from "@/components/BreakerSearch";

const NAME_MIN_LENGTH = 3;
const NAME_MAX_LENGTH = 30;
const ALLOWED_CHARS = /[^A-Za-z0-9 ]/g;

export default function NameSetupModal() {
  const { data: session, status, update } = useSession();
  const router = useRouter();
  const [userType, setUserType] = useState("");
  const [name, setName] = useState("");
  const [breakerProfileId, setBreakerProfileId] = useState("");
  const [breakerOptions, setBreakerOptions] = useState<BreakerOption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isBreaker = userType === "BREAKER";
  const needsModal = status === "authenticated" && Boolean(session.user.needsName);

  useEffect(() => {
    if (!needsModal || !isBreaker) return;
    fetch("/api/breaker-profiles/available")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setBreakerOptions(data?.profiles ?? []))
      .catch(() => {});
  }, [needsModal, isBreaker]);

  if (!needsModal) {
    return null;
  }

  const trimmed = name.trim();
  const overLimit = !isBreaker && name.length > NAME_MAX_LENGTH;
  const underMin = !isBreaker && trimmed.length > 0 && trimmed.length < NAME_MIN_LENGTH;
  const canSubmit = Boolean(userType) && trimmed.length > 0 && !overLimit && !underMin && !submitting;

  const handleUserTypeChange = (value: string) => {
    setUserType(value);
    setName("");
    setBreakerProfileId("");
    setError(null);
  };

  const handleNameChange = (value: string) => {
    // Hard-filter disallowed characters as the user types — only
    // spacebar, English letters, and numbers are allowed. Breaker names
    // aren't filtered, since existing (admin-created) breaker names may
    // contain characters outside that set.
    setName(isBreaker ? value : value.replace(ALLOWED_CHARS, ""));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/user/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userType,
          name: trimmed,
          ...(isBreaker && breakerProfileId ? { breakerProfileId } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Please try again.");
        return;
      }
      // Refreshes the session so session.user.needsName flips to false
      // and session.user.name picks up the new value everywhere (e.g. Navbar).
      await update();
      dispatchWelcome(trimmed);
      router.push("/");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm px-4">
      <div className="w-full max-w-sm rounded-2xl border border-white bg-[#0a0a0a] p-8 flex flex-col gap-5">
        <div className="flex flex-col items-center gap-1.5 text-center">
          <h2 className="text-xl font-bold text-white">Welcome to Gel Cards</h2>
          <p className="text-sm text-zinc-400">Are you a...</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <select
            autoFocus
            value={userType}
            onChange={(e) => handleUserTypeChange(e.target.value)}
            className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-4 py-3 text-sm text-white focus:outline-none focus:border-zinc-500 transition-colors cursor-pointer"
          >
            <option value="" disabled>
              Select...
            </option>
            {USER_TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          {userType && (
            <>
              <p className="text-sm text-zinc-400 text-center -mb-1">
                {isBreaker ? "What's your breaker name?" : "What should we call you?"}
              </p>

              {isBreaker ? (
                <BreakerSearch
                  value={name}
                  breakerProfileId={breakerProfileId}
                  onChange={(value, id) => {
                    setName(value);
                    setBreakerProfileId(id);
                    setError(null);
                  }}
                  options={breakerOptions}
                  placeholder="Search or enter your breaker name..."
                />
              ) : (
                <input
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Your name"
                  className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-500 transition-colors"
                />
              )}

              {overLimit && (
                <p className="text-xs text-red-400">
                  Name must be {NAME_MAX_LENGTH} characters or fewer.
                </p>
              )}
              {underMin && !overLimit && (
                <p className="text-xs text-red-400">
                  Name must be at least {NAME_MIN_LENGTH} characters.
                </p>
              )}
            </>
          )}

          {error && <p className="text-xs text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={!canSubmit}
            className="w-full bg-white text-black font-semibold px-4 py-3 rounded-lg hover:bg-zinc-200 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {submitting ? "Saving..." : "Continue"}
          </button>
        </form>
      </div>
    </div>
  );
}
