"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Flame,
  Heart,
  MessageCircleHeart,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import type { DiscoverableProfile } from "@/lib/types";

interface SharedStreak {
  matchId: string;
  conversationId: string;
  otherProfile: DiscoverableProfile;
  days: number;
  active: boolean;
  lastSharedDay: string;
  youMessagedToday: boolean;
  partnerMessagedToday: boolean;
  streakAtRisk: boolean;
}

export default function StreaksPage() {
  const { apiFetch, session } = useAuth();
  const [streaks, setStreaks] = useState<SharedStreak[]>([]);
  const [campusDay, setCampusDay] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!session?.onboardingComplete) return;
    let cancelled = false;
    apiFetch("/api/streaks")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load streaks.");
        if (!cancelled) {
          setStreaks(data.streaks || []);
          setCampusDay(String(data.campusDay || ""));
        }
      })
      .catch((reason) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : "Streaks are unavailable right now.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiFetch, session?.onboardingComplete]);

  const activeStreaks = useMemo(
    () => streaks.filter((streak) => streak.active && streak.days > 0),
    [streaks]
  );
  const checkedInToday = (streak: SharedStreak) =>
    Number(streak.youMessagedToday) + Number(streak.partnerMessagedToday);

  const refreshStreaks = async () => {
    setRefreshing(true);
    setError("");
    try {
      const response = await apiFetch("/api/streaks");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not refresh streaks.");
      setStreaks(data.streaks || []);
      setCampusDay(String(data.campusDay || ""));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not refresh streaks.");
    } finally {
      setRefreshing(false);
    }
  };

  const campusDateValue = campusDay
    ? new Date(`${campusDay}T12:00:00.000Z`)
    : new Date();
  const campusDate = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(campusDateValue);

  return (
    <AppShell>
      <div className="space-y-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[var(--accent-burgundy)]">
              The little daily things
            </p>
            <h1 className="font-display mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">
              Keep the spark going
            </h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">
              {campusDate} on campus · A real message from both of you keeps a streak alive.
            </p>
          </div>
          <button
            type="button"
            onClick={refreshStreaks}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text-secondary)] shadow-sm disabled:opacity-55"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-[2rem] bg-[#401a31] p-6 text-white shadow-[0_25px_60px_-28px_rgba(75,20,48,0.65)] sm:p-9"
        >
          <div className="absolute -right-14 -top-24 h-72 w-72 rounded-full bg-[#ed9ab0]/20 blur-2xl" />
          <div className="absolute -bottom-24 right-1/3 h-52 w-52 rounded-full bg-[#9d6b9e]/25 blur-2xl" />
          <div className="relative grid gap-8 md:grid-cols-[1fr_auto] md:items-center">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-rose-100">
                <Sparkles className="h-3.5 w-3.5" /> A little ritual for two
              </span>
              <h2 className="font-display mt-5 text-4xl font-medium leading-tight sm:text-5xl">
                Love is in the <span className="italic text-[#ffb6c7]">check-in.</span>
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-white/75 sm:text-base">
                Say hi, send a voice note, or share a campus spot. When you both reach out on the same day, your shared streak glows on.
              </p>
            </div>
            <div className="flex items-center gap-4 rounded-3xl border border-white/15 bg-white/10 px-5 py-4 backdrop-blur-sm md:min-w-52">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#f39ab0]/20 text-[#ffc1ce]">
                <Flame className="h-8 w-8 fill-current" />
              </div>
              <div>
                <p className="font-display text-4xl font-semibold leading-none">
                  {loading ? "—" : activeStreaks.length}
                </p>
                <p className="mt-1 text-xs font-medium text-white/70">
                  {activeStreaks.length === 1 ? "spark glowing" : "sparks glowing"}
                </p>
              </div>
            </div>
          </div>
        </motion.section>

        {error && (
          <div role="alert" className="rounded-2xl border border-red-300/70 bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200">
            {error}
          </div>
        )}

        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
                Your connections
              </p>
              <h2 className="font-display mt-1 text-3xl font-semibold">Today’s little check-ins</h2>
            </div>
            <span className="rounded-full bg-[var(--bg-soft-pink)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-burgundy)]">
              {streaks.length} {streaks.length === 1 ? "match" : "matches"}
            </span>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2">
              {[0, 1].map((item) => (
                <div key={item} className="h-48 animate-pulse rounded-3xl bg-[var(--bg-soft-pink)]/50" />
              ))}
            </div>
          ) : streaks.length === 0 ? (
            <div className="card-surface rounded-3xl px-6 py-10 text-center sm:py-14">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-soft-pink)] text-[var(--accent-burgundy)]">
                <Heart className="h-6 w-6 fill-current" />
              </div>
              <h3 className="font-display mt-4 text-3xl font-semibold">Your first spark is waiting</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--text-secondary)]">
                Make a mutual match, say a sweet hello, and start a little daily ritual together.
              </p>
              <Link href="/discover" className="romantic-gradient mt-5 inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-md">
                Meet someone new <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {streaks.map((streak, index) => {
                const progress = checkedInToday(streak);
                const initials = streak.otherProfile.firstName.slice(0, 1).toUpperCase();
                return (
                  <motion.article
                    key={streak.matchId}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.06 }}
                    className="card-surface rounded-3xl p-5 sm:p-6"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#f7d6df] to-[#dfbddf] font-display text-2xl font-semibold text-[#70213f]">
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-base font-semibold text-[var(--text-primary)]">
                            You &amp; {streak.otherProfile.firstName}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {streak.active
                              ? streak.lastSharedDay === ""
                                ? "Your first day starts today"
                                : "A little something every day"
                              : "A fresh spark can start anytime"}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 rounded-full bg-[#fff0e9] px-3 py-1.5 text-sm font-bold text-[#a24d39] dark:bg-[#40272d] dark:text-[#ffad98]">
                        <Flame className="h-4 w-4 fill-current" /> {streak.days}
                      </div>
                    </div>

                    <div className="mt-5 rounded-2xl bg-[var(--bg-canvas)] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[var(--text-secondary)]">Today’s check-in</p>
                        <p className="text-[11px] font-semibold text-[var(--accent-burgundy)]">{progress} of 2 hearts</p>
                      </div>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#db6f8b] to-[#a85578] transition-all" style={{ width: `${progress * 50}%` }} />
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${streak.youMessagedToday ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200" : "bg-[var(--bg-surface)] text-[var(--text-muted)]"}`}>
                          {streak.youMessagedToday && <Check className="h-3 w-3" />}
                          Your hello
                        </span>
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${streak.partnerMessagedToday ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200" : "bg-[var(--bg-surface)] text-[var(--text-muted)]"}`}>
                          {streak.partnerMessagedToday && <Check className="h-3 w-3" />}
                          {streak.otherProfile.firstName}&apos;s hello
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-[var(--text-secondary)]">
                        {streak.lastSharedDay === "" || !streak.active
                          ? "Be the first to send a little note."
                          : streak.lastSharedDay === campusDay
                            ? "You’ve both shown up today. Keep that glow."
                            : streak.youMessagedToday
                              ? `Lovely — now ${streak.otherProfile.firstName} can check in.`
                              : "Send a note today to keep your spark glowing."}
                      </p>
                      <Link
                        href={`/messages?chat=${encodeURIComponent(streak.conversationId)}`}
                        className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-soft-pink)] px-3.5 py-2 text-xs font-bold text-[var(--accent-burgundy)] hover:brightness-[0.98]"
                      >
                        <MessageCircleHeart className="h-4 w-4" /> Say hi
                      </Link>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </section>

        <section className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-lavender)] text-[var(--accent-lavender)]">
                <MessageCircleHeart className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-2xl font-semibold">No pressure, just presence</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                  Streaks grow only when you both send a real message in an active match. A missed day simply gives you a fresh first hello tomorrow.
                </p>
              </div>
            </div>
          </div>
          <Link href="/gifts" className="group rounded-3xl bg-gradient-to-br from-[#f7e4df] to-[#eeddf1] p-5 text-[#442237] transition hover:brightness-[0.99] dark:from-[#38252f] dark:to-[#30263a] dark:text-[var(--text-primary)] sm:p-6">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#84405d] dark:text-[#f2a6ba]">A little extra</span>
              <Heart className="h-5 w-5 text-[#ae536f] transition group-hover:scale-110 dark:text-[#f2a6ba]" />
            </div>
            <h3 className="font-display mt-3 text-2xl font-semibold">Send a cute gift idea</h3>
            <p className="mt-1 text-sm text-[#684e60] dark:text-[var(--text-secondary)]">Bouquets, plushies and small campus date treats.</p>
            <span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#792542] dark:text-[#f2a6ba]">Browse the gift shelf <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
          </Link>
        </section>
      </div>
    </AppShell>
  );
}
