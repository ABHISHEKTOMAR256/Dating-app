"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Heart,
  RefreshCw,
  RotateCcw,
  MapPin,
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

        <div className="flex flex-wrap gap-2">
          <Link href="/vibes" className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] shadow-sm hover:bg-[var(--bg-soft-pink)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent-burgundy)]" /> Explore campus vibes
          </Link>
          <Link href="/map" className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] shadow-sm hover:bg-[var(--bg-soft-pink)]">
            <MapPin className="h-3.5 w-3.5 text-[var(--accent-burgundy)]" /> Find a date spot
          </Link>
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
          <div className="relative isolate overflow-hidden rounded-[2rem] bg-[#401a31] px-6 py-7 text-white shadow-[0_26px_60px_-28px_rgba(75,20,48,0.65)] sm:px-8 sm:py-9">
            <div className="absolute -right-12 -top-16 -z-10 h-60 w-60 rounded-full bg-[#ef9bb1]/20 blur-3xl" />
            <div className="absolute -bottom-24 left-1/3 -z-10 h-56 w-56 rounded-full bg-[#9d6b9e]/25 blur-3xl" />
            <div className="grid items-center gap-8 sm:grid-cols-[1fr_auto]">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-rose-100">
                  <Sparkles className="h-3.5 w-3.5" /> A little pause in your love story
                </span>
                <h2 className="font-display mt-4 max-w-md text-4xl font-semibold leading-tight sm:text-5xl">
                  You&apos;ve met everyone nearby. For now.
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-white/75">
                  {session?.profile?.firstName ? `${session.profile.firstName}, ` : ""}your next campus crush may be one filter tweak away. Widen your search or catch a new vibe while more people join.
                </p>
                <div className="mt-6 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={openFilterDrawer}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-bold text-[#742444] shadow-sm hover:-translate-y-0.5"
                  >
                    <SlidersHorizontal className="h-4 w-4" /> Tune my filters
                  </button>
                  <Link
                    href="/vibes"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-xs font-bold text-white backdrop-blur-sm hover:bg-white/15"
                  >
                    <Heart className="h-4 w-4" /> Explore Vibes <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => loadFeed()}
                  className="mt-4 inline-flex items-center gap-1.5 px-1 py-1 text-xs font-medium text-white/65 transition hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                  Check again
                </button>
              </div>
              <div className="relative mx-auto flex h-44 w-44 shrink-0 items-center justify-center sm:h-52 sm:w-52">
                <div className="absolute inset-3 rotate-[-9deg] rounded-[2rem] border border-white/15 bg-white/5" />
                <div className="absolute inset-6 rotate-[8deg] rounded-[2rem] border border-white/20 bg-white/10" />
                <div className="relative flex h-28 w-28 items-center justify-center rounded-[2rem] bg-[#f7dce5] text-6xl shadow-xl sm:h-32 sm:w-32">
                  💌
                </div>
                <span className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-white/15 text-2xl shadow-lg backdrop-blur">🌸</span>
                <span className="absolute bottom-1 left-1 flex h-10 w-10 items-center justify-center rounded-full bg-[#e78da8] text-lg shadow-lg">✦</span>
                <span className="absolute -right-1 bottom-8 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#a84b70] shadow-lg">♥</span>
              </div>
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
