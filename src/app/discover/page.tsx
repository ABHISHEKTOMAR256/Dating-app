"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import {
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { HingeProfileCard } from "@/components/HingeProfileCard";
import { MatchCelebrationModal } from "@/components/MatchCelebrationModal";
import { useAuth } from "@/context/AuthContext";
import {
  ACADEMIC_YEARS,
  CAMPUS_INTERESTS,
  DATING_PREFERENCE_IDENTITIES,
  LIFESTYLE_PREFERENCES,
  RELATIONSHIP_INTENTIONS,
} from "@/lib/constants";
import type { DiscoverableProfile, LikeKind, LikeTargetType } from "@/lib/types";

export default function DiscoverPage() {
  const { apiFetch, session, syncSession } = useAuth();
  const [profiles, setProfiles] = useState<DiscoverableProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [matchModal, setMatchModal] = useState<{
    other: DiscoverableProfile | null;
    conversationId: string | null;
    memeHeadline?: string;
    memeTag?: string;
  }>({ other: null, conversationId: null });

  // Filters & Dealbreakers Drawer
  const [filterOpen, setFilterOpen] = useState(false);
  const [savingFilters, setSavingFilters] = useState(false);
  const [openToAllGenders, setOpenToAllGenders] = useState(true);
  const [interestedInGenders, setInterestedInGenders] = useState<string[]>([]);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(28);
  const [academicYears, setAcademicYears] = useState<string[]>([]);
  const [coursesInput, setCoursesInput] = useState("");
  const [filterInterests, setFilterInterests] = useState<string[]>([]);
  const [intentions, setIntentions] = useState<string[]>([]);
  const [preferredLifestyle, setPreferredLifestyle] = useState<string[]>([]);
  const [dealbreakerIntention, setDealbreakerIntention] = useState(false);
  const [dealbreakerLifestyle, setDealbreakerLifestyle] = useState(false);
  const [quickFilter, setQuickFilter] = useState<"all" | "online" | "verified">(
    "all"
  );

  const isPremium = Boolean(session?.subscriptionSummary?.isPremium);

  const getDiscoverUrl = (filter: "all" | "online" | "verified") => {
    if (filter === "online") return "/api/discover?onlineOnly=true";
    if (filter === "verified") return "/api/discover?verifiedOnly=true";
    return "/api/discover";
  };

  const openFilterDrawer = () => {
    const p = session?.preferences;
    if (p) {
      setOpenToAllGenders(Boolean(p.openToAllGenders));
      setInterestedInGenders(p.interestedInGenders || []);
      setMinAge(p.ageRange?.min || 18);
      setMaxAge(p.ageRange?.max || 28);
      setAcademicYears(p.academicYears || []);
      setCoursesInput((p.courses || []).join(", "));
      setFilterInterests(p.interests || []);
      setIntentions(p.relationshipIntentions || []);
      setPreferredLifestyle(p.preferredLifestyle || []);
      setDealbreakerIntention(Boolean(p.dealbreakers?.relationshipIntention));
      setDealbreakerLifestyle(Boolean(p.dealbreakers?.lifestyle));
    }
    setFilterOpen(true);
  };

  const loadFeed = useCallback(
    async (filterOverride?: "all" | "online" | "verified") => {
      const activeFilter = filterOverride ?? quickFilter;
      setLoading(true);
      setError(null);
      try {
        const res = await apiFetch(getDiscoverUrl(activeFilter));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load profiles.");
        setProfiles(data.profiles || []);
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Unable to load campus discovery."
        );
      } finally {
        setLoading(false);
      }
    },
    [apiFetch, quickFilter]
  );

  useEffect(() => {
    if (!session?.onboardingComplete) return;
    let cancelled = false;
    apiFetch(getDiscoverUrl(quickFilter))
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load profiles.");
        if (!cancelled) setProfiles(data.profiles || []);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "Unable to load campus discovery."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.onboardingComplete, apiFetch, quickFilter]);

  const handleQuickFilter = (next: "all" | "online" | "verified") => {
    if (next === quickFilter) return;
    setLoading(true);
    setError(null);
    setQuickFilter(next);
  };

  const currentProfile = profiles[0] || null;

  const removeCurrentFromQueue = () => {
    setProfiles((prev) => prev.slice(1));
  };

  const handleLike = async (payload: {
    toUid: string;
    targetType: LikeTargetType;
    likeKind?: LikeKind;
    targetPhotoId?: string;
    targetPromptIndex?: number;
    targetMemeId?: string;
    reactionStyle?: string;
    comment?: string;
  }) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch("/api/likes", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send like.");
      const likedName = currentProfile?.firstName || "this student";
      removeCurrentFromQueue();

      if (data.matched) {
        setMatchModal({
          other: data.otherProfile || currentProfile,
          conversationId: data.conversationId || null,
          memeHeadline: data.memeMatchHeadline,
          memeTag: data.memeIllustrationTag,
        });
      } else {
        const kindLabel =
          payload.likeKind === "crush"
            ? "Crush"
            : payload.likeKind === "super_like"
            ? "Super Like"
            : "Like";
        setNotice(
          `${kindLabel} sent to ${likedName}! You'll match and unlock chat as soon as they like back.`
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send like.");
    } finally {
      setBusy(false);
    }
  };

  const handleSkip = async (targetUid: string) => {
    setBusy(true);
    try {
      const res = await apiFetch("/api/passes", {
        method: "POST",
        body: JSON.stringify({ targetUid }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Could not skip profile.");
      }
      removeCurrentFromQueue();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to skip profile.");
    } finally {
      setBusy(false);
    }
  };

  const handleUndoSkip = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch("/api/passes", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not undo skip.");
      if (data.cleared > 0) {
        setNotice("Last skipped profile restored to discovery!");
        await loadFeed();
      } else {
        setNotice("No skipped profiles to restore.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Undo skip unavailable.");
    } finally {
      setBusy(false);
    }
  };

  const handlePromoteProfile = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch("/api/boosts", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not activate boost.");
      setNotice(
        `Profile promoted for ${data.boost.durationMinutes} minutes within eligible campus discovery!`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to promote profile.");
    } finally {
      setBusy(false);
    }
  };

  const toggleItem = (
    list: string[],
    setter: (v: string[]) => void,
    val: string
  ) => {
    setter(list.includes(val) ? list.filter((i) => i !== val) : [...list, val]);
  };

  const handleSaveFilters = async () => {
    setSavingFilters(true);
    try {
      const parsedCourses = coursesInput
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);

      const res = await apiFetch("/api/preferences", {
        method: "PUT",
        body: JSON.stringify({
          openToAllGenders,
          interestedInGenders: openToAllGenders ? [] : interestedInGenders,
          ageRange: { min: minAge, max: maxAge },
          academicYears,
          courses: parsedCourses,
          interests: filterInterests,
          relationshipIntentions: intentions,
          preferredLifestyle,
          dealbreakers: {
            ageRange: true,
            gender: true,
            relationshipIntention: dealbreakerIntention,
            lifestyle: dealbreakerLifestyle,
          },
        }),
      });
      if (res.ok) {
        await syncSession();
        setFilterOpen(false);
        await loadFeed();
      }
    } finally {
      setSavingFilters(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
              Campus Discovery
            </p>
            <h1 className="font-display text-3xl font-semibold sm:text-4xl">
              People on Your Campus
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleUndoSkip}
              title={
                isPremium
                  ? "Undo last skip"
                  : "Undo Skip (Campus Premium)"
              }
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-burgundy)] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Undo
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handlePromoteProfile}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-soft-pink)]/70 px-3 py-2.5 text-xs font-semibold text-[var(--accent-burgundy)] hover:opacity-90 disabled:opacity-50"
            >
              <Zap className="h-3.5 w-3.5" />
              Promote
            </button>

            <button
              type="button"
              onClick={openFilterDrawer}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] shadow-sm transition hover:border-[var(--accent-burgundy)]"
            >
              <SlidersHorizontal className="h-4 w-4 text-[var(--accent-burgundy)]" />
              Filters
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: "All Eligible" },
              { id: "online", label: "Online Now" },
              { id: "verified", label: "Video Verified" },
            ] as const
          ).map((pill) => {
            const active = quickFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => handleQuickFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-[var(--accent-burgundy)] bg-[var(--accent-burgundy)] text-white shadow-sm"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-burgundy)]/50 hover:text-[var(--text-primary)]"
                }`}
              >
                {pill.id === "online" && (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      active ? "bg-emerald-300" : "bg-emerald-500"
                    }`}
                  />
                )}
                {pill.label}
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="rounded-2xl bg-[var(--bg-lavender)] px-4 py-3 text-xs font-semibold text-[var(--accent-burgundy)]">
            {notice}
          </div>
        )}

        {error && (
          <div className="rounded-2xl bg-red-500/10 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <div className="card-surface flex min-h-[420px] flex-col items-center justify-center rounded-[2rem] p-8">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--accent-rose)] border-t-[var(--accent-burgundy)]" />
            <p className="mt-4 text-sm text-[var(--text-secondary)]">
              Calculating campus vibe compatibility...
            </p>
          </div>
        ) : currentProfile ? (
          <AnimatePresence mode="wait">
            <HingeProfileCard
              key={currentProfile.uid}
              profile={currentProfile}
              onLike={handleLike}
              onSkip={handleSkip}
              onRemoved={removeCurrentFromQueue}
              busy={busy}
            />
          </AnimatePresence>
        ) : (
          <div className="card-surface rounded-[2rem] p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-lavender)] text-[var(--accent-burgundy)]">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-4 text-3xl font-semibold">
              You&apos;re caught up for now
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
              No more verified profiles match your current campus filters. Try
              widening filters, reacting to memes in Vibes, or reconsidering
              skipped profiles!
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={openFilterDrawer}
                className="romantic-gradient rounded-2xl px-5 py-3 text-xs font-semibold text-white shadow-sm"
              >
                Adjust Filters
              </button>
              <button
                type="button"
                onClick={() => loadFeed()}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 text-xs font-semibold text-[var(--text-primary)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh Feed
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Filters & Dealbreakers Drawer */}
      {filterOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 backdrop-blur-sm sm:items-center">
          <div className="card-surface max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-[2rem] p-6">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <h2 className="font-display text-3xl font-semibold">
                  Discovery Filters &amp; Dealbreakers
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Mark preferences as flexible or strict dealbreakers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-lavender)]/40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Gender Preferences
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setOpenToAllGenders(true);
                    setInterestedInGenders([]);
                  }}
                  className={`mb-2 w-full rounded-xl border px-3.5 py-2 text-left text-xs font-semibold ${
                    openToAllGenders
                      ? "border-[var(--accent-burgundy)] bg-[var(--bg-soft-pink)]/60 text-[var(--accent-burgundy)]"
                      : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  Everyone (All Genders)
                </button>
                <div className="flex flex-wrap gap-1.5">
                  {DATING_PREFERENCE_IDENTITIES.map((g) => {
                    const selected =
                      !openToAllGenders && interestedInGenders.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setOpenToAllGenders(false);
                          toggleItem(
                            interestedInGenders,
                            setInterestedInGenders,
                            g
                          );
                        }}
                        className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                          selected
                            ? "bg-[var(--accent-burgundy)] text-white"
                            : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Min Age (18+)
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={60}
                    value={minAge}
                    onChange={(e) =>
                      setMinAge(Math.max(18, Number(e.target.value) || 18))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Max Age
                  </label>
                  <input
                    type="number"
                    min={minAge}
                    max={65}
                    value={maxAge}
                    onChange={(e) =>
                      setMaxAge(Math.max(minAge, Number(e.target.value) || minAge))
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Relationship Intentions
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--accent-burgundy)]">
                    <input
                      type="checkbox"
                      checked={dealbreakerIntention}
                      onChange={(e) => setDealbreakerIntention(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--accent-burgundy)]"
                    />
                    Dealbreaker
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RELATIONSHIP_INTENTIONS.map((intent) => (
                    <button
                      key={intent}
                      type="button"
                      onClick={() => toggleItem(intentions, setIntentions, intent)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                        intentions.includes(intent)
                          ? "bg-[var(--accent-burgundy)] text-white"
                          : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {intent}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Lifestyle Preferences {isPremium ? "" : "(Premium)"}
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--accent-burgundy)]">
                    <input
                      type="checkbox"
                      checked={dealbreakerLifestyle}
                      onChange={(e) => setDealbreakerLifestyle(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[var(--accent-burgundy)]"
                    />
                    Dealbreaker
                  </label>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LIFESTYLE_PREFERENCES.map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() =>
                        toggleItem(preferredLifestyle, setPreferredLifestyle, l)
                      }
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                        preferredLifestyle.includes(l)
                          ? "bg-[var(--accent-burgundy)] text-white"
                          : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Academic Year (Optional)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ACADEMIC_YEARS.map((y) => (
                    <button
                      key={y}
                      type="button"
                      onClick={() =>
                        toggleItem(academicYears, setAcademicYears, y)
                      }
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                        academicYears.includes(y)
                          ? "bg-[var(--accent-burgundy)] text-white"
                          : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {y}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Courses (comma-separated)
                </label>
                <input
                  type="text"
                  value={coursesInput}
                  onChange={(e) => setCoursesInput(e.target.value)}
                  placeholder="e.g. B.Tech CSE, MBA"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Shared Interests
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CAMPUS_INTERESTS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        toggleItem(filterInterests, setFilterInterests, item)
                      }
                      className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                        filterInterests.includes(item)
                          ? "bg-[var(--accent-burgundy)] text-white"
                          : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 flex gap-3 border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                onClick={() => {
                  setOpenToAllGenders(true);
                  setInterestedInGenders([]);
                  setMinAge(18);
                  setMaxAge(28);
                  setAcademicYears([]);
                  setCoursesInput("");
                  setFilterInterests([]);
                  setIntentions([]);
                  setPreferredLifestyle([]);
                  setDealbreakerIntention(false);
                  setDealbreakerLifestyle(false);
                }}
                className="rounded-2xl border border-[var(--border-subtle)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]"
              >
                Reset
              </button>
              <button
                type="button"
                disabled={savingFilters}
                onClick={handleSaveFilters}
                className="romantic-gradient flex-1 rounded-2xl py-3 text-sm font-semibold text-white shadow-md disabled:opacity-50"
              >
                {savingFilters ? "Applying..." : "Apply Filters"}
              </button>
            </div>
          </div>
        </div>
      )}

      <MatchCelebrationModal
        open={Boolean(matchModal.other)}
        myProfile={session?.profile || null}
        otherProfile={matchModal.other}
        conversationId={matchModal.conversationId}
        memeHeadline={matchModal.memeHeadline}
        memeTag={matchModal.memeTag}
        onClose={() => setMatchModal({ other: null, conversationId: null })}
      />
    </AppShell>
  );
}
