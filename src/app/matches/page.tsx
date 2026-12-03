"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  BadgeCheck,
  Heart,
  Lock,
  MessageCircleHeart,
  MessageSquareQuote,
  Sparkles,
  UserX,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { HingeProfileCard } from "@/components/HingeProfileCard";
import { MatchCelebrationModal } from "@/components/MatchCelebrationModal";
import { useAuth } from "@/context/AuthContext";
import { photoProxyUrl } from "@/lib/server/sanitize";
import type {
  DiscoverableProfile,
  IncomingLikeItem,
  MatchRecord,
} from "@/lib/types";

export default function MatchesPage() {
  const { apiFetch, session } = useAuth();
  const [tab, setTab] = useState<"matches" | "likes">("matches");
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [likes, setLikes] = useState<IncomingLikeItem[]>([]);
  const [likesLocked, setLikesLocked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [selectedProfile, setSelectedProfile] =
    useState<DiscoverableProfile | null>(null);
  const [unmatchingId, setUnmatchingId] = useState<string | null>(null);
  const [actingLikeId, setActingLikeId] = useState<string | null>(null);
  const [matchModal, setMatchModal] = useState<{
    other: DiscoverableProfile | null;
    conversationId: string | null;
    memeHeadline?: string;
    memeTag?: string;
  }>({ other: null, conversationId: null });

  useEffect(() => {
    if (!session?.onboardingComplete) return;
    let cancelled = false;
    Promise.all([
      apiFetch("/api/matches").then((r) => r.json()),
      apiFetch("/api/likes").then((r) => r.json()),
    ])
      .then(([mData, lData]) => {
        if (cancelled) return;
        setMatches(mData.matches || []);
        setLikes(lData.likes || []);
        setLikesLocked(Boolean(lData.locked));
        setLikesCount(Number(lData.totalCount || 0));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.onboardingComplete, apiFetch]);

  const handleUnmatch = async (matchId: string) => {
    setUnmatchingId(matchId);
    try {
      const res = await apiFetch(`/api/matches/${encodeURIComponent(matchId)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setMatches((prev) => prev.filter((m) => m.id !== matchId));
        setSelectedProfile(null);
      }
    } finally {
      setUnmatchingId(null);
    }
  };

  const handleRespondLike = async (
    likeId: string,
    action: "accept" | "decline"
  ) => {
    setActingLikeId(likeId);
    try {
      const res = await apiFetch("/api/likes/respond", {
        method: "POST",
        body: JSON.stringify({ likeId, action }),
      });
      const data = await res.json();
      if (res.ok) {
        setLikes((prev) => prev.filter((item) => item.like.id !== likeId));
        setLikesCount((c) => Math.max(0, c - 1));
        if (data.matched) {
          setMatchModal({
            other: data.otherProfile || null,
            conversationId: data.conversationId || null,
            memeHeadline: data.memeMatchHeadline,
            memeTag: data.memeIllustrationTag,
          });
          const refreshed = await apiFetch("/api/matches").then((r) => r.json());
          setMatches(refreshed.matches || []);
        }
      }
    } finally {
      setActingLikeId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
              Campus Connections
            </p>
            <h1 className="font-display text-3xl font-semibold sm:text-4xl">
              Matches &amp; Likes You
            </h1>
          </div>

          <div className="flex rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
            <button
              type="button"
              onClick={() => setTab("matches")}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === "matches"
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Matches ({matches.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("likes")}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === "likes"
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Likes You ({likesCount})
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="card-surface h-72 animate-pulse rounded-3xl"
              />
            ))}
          </div>
        ) : tab === "matches" ? (
          matches.length === 0 ? (
            <div className="card-surface rounded-[2rem] p-10 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-lavender)] text-[var(--accent-burgundy)]">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="font-display mt-4 text-3xl font-semibold">
                No matches yet
              </h2>
              <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
                Explore Discover or check your Likes You tab to spark a mutual
                campus match.
              </p>
              <Link
                href="/discover"
                className="romantic-gradient mt-6 inline-flex rounded-2xl px-6 py-3 text-xs font-semibold text-white"
              >
                Go to Discover
              </Link>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {matches.map((match) => {
                const other = match.otherProfile;
                if (!other) return null;
                return (
                  <div
                    key={match.id}
                    className="card-surface flex flex-col overflow-hidden rounded-3xl"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedProfile(other)}
                      className="group relative aspect-[4/4] overflow-hidden bg-[var(--bg-soft-pink)] text-left"
                    >
                      {other.photos?.[0] && (
                        <img
                          src={photoProxyUrl(other.photos[0].storagePath)}
                          alt={other.firstName}
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-4 text-white">
                        <p className="font-display text-2xl font-semibold">
                          {other.firstName}, {other.age}
                        </p>
                        <p className="truncate text-xs text-white/85">
                          {other.course} · {other.academicYear}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 p-4">
                      <Link
                        href={`/messages?chat=${encodeURIComponent(
                          match.conversationId
                        )}`}
                        className="romantic-gradient inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-semibold text-white shadow-sm"
                      >
                        <MessageCircleHeart className="h-4 w-4" />
                        Primary Chat
                      </Link>
                      <button
                        type="button"
                        disabled={unmatchingId === match.id}
                        onClick={() => handleUnmatch(match.id)}
                        title="Unmatch"
                        className="inline-flex items-center justify-center rounded-2xl border border-[var(--border-subtle)] p-2.5 text-[var(--text-muted)] transition hover:bg-red-500/10 hover:text-red-500 disabled:opacity-50"
                      >
                        <UserX className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : likesLocked ? (
          <div className="card-surface rounded-[2rem] p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-soft-pink)] text-[var(--accent-burgundy)]">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-4 text-3xl font-semibold">
              {likesCount} Student{likesCount === 1 ? "" : "s"} Liked You
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
              Your 3-month free trial has ended. Subscribe to Campus Premium
              (₹99/month) to reveal who liked your profile, or keep matching for
              free in Discover!
            </p>
            <Link
              href="/settings?tab=subscription"
              className="romantic-gradient mt-6 inline-flex rounded-2xl px-6 py-3 text-xs font-semibold text-white shadow-sm"
            >
              View ₹99/month Premium
            </Link>
          </div>
        ) : likes.length === 0 ? (
          <div className="card-surface rounded-[2rem] p-10 text-center">
            <Heart className="mx-auto h-8 w-8 text-[var(--accent-burgundy)]" />
            <h2 className="font-display mt-3 text-3xl font-semibold">
              No incoming likes right now
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              React to memes in Vibes or boost your profile to get noticed!
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {likes.map(({ like, sender }) => {
              const likedPhoto =
                like.targetType === "photo" && like.targetPhotoId
                  ? sender.photos.find((p) => p.id === like.targetPhotoId) ||
                    sender.photos[0]
                  : sender.photos[0];

              return (
                <motion.article
                  key={like.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="card-surface flex flex-col overflow-hidden rounded-[2rem]"
                >
                  <div className="relative aspect-[4/3] bg-[var(--bg-lavender)]/35">
                    {likedPhoto && (
                      <img
                        src={photoProxyUrl(likedPhoto.storagePath)}
                        alt={sender.firstName}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-5 text-white">
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-3xl font-semibold">
                          {sender.firstName}, {sender.age}
                        </h2>
                        <BadgeCheck className="h-4 w-4 text-rose-200" />
                      </div>
                      <p className="text-xs text-white/85">
                        {sender.course} · {sender.academicYear}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[var(--bg-lavender)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-burgundy)]">
                          {like.likeKind === "super_like"
                            ? "⭐ Super Like"
                            : like.likeKind === "crush"
                            ? "🔥 Crush"
                            : `Liked ${like.targetType.replace("_", " ")}`}
                        </span>
                        {like.reactionStyle && (
                          <span className="rounded-full bg-[var(--bg-soft-pink)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-burgundy)]">
                            {like.reactionStyle}
                          </span>
                        )}
                      </div>

                      {like.targetPromptQuestion && (
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
                          <p className="text-[10px] font-semibold uppercase text-[var(--accent-burgundy)]">
                            {like.targetPromptQuestion}
                          </p>
                          <p className="mt-1 text-xs text-[var(--text-secondary)]">
                            &ldquo;{like.targetPromptAnswer}&rdquo;
                          </p>
                        </div>
                      )}

                      {like.comment && (
                        <div className="rounded-2xl bg-[var(--bg-soft-pink)]/55 p-3">
                          <div className="flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-burgundy)]">
                            <MessageSquareQuote className="h-3.5 w-3.5" />
                            Note from {sender.firstName}
                          </div>
                          <p className="mt-1 text-sm">&ldquo;{like.comment}&rdquo;</p>
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2.5 pt-2">
                      <button
                        type="button"
                        disabled={actingLikeId === like.id}
                        onClick={() => handleRespondLike(like.id, "decline")}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] py-3 text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        <X className="h-4 w-4" />
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={actingLikeId === like.id}
                        onClick={() => handleRespondLike(like.id, "accept")}
                        className="romantic-gradient inline-flex flex-[1.4] items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-semibold text-white shadow-sm"
                      >
                        <Heart className="h-4 w-4 fill-current" />
                        {actingLikeId === like.id ? "Matching..." : "Match"}
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </div>

      {selectedProfile && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/65 px-4 py-8 backdrop-blur-sm">
          <div className="mx-auto max-w-xl">
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-md"
              >
                <X className="h-4 w-4" />
                Close Profile
              </button>
            </div>
            <HingeProfileCard profile={selectedProfile} interactive={false} />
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
