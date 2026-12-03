"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { BadgeCheck, Heart, Lock, MessageSquareQuote, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { MatchCelebrationModal } from "@/components/MatchCelebrationModal";
import { useAuth } from "@/context/AuthContext";
import { photoProxyUrl } from "@/lib/server/sanitize";
import type { DiscoverableProfile, IncomingLikeItem } from "@/lib/types";

export default function LikesYouPage() {
  const { apiFetch, session } = useAuth();
  const [likes, setLikes] = useState<IncomingLikeItem[]>([]);
  const [locked, setLocked] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [matchModal, setMatchModal] = useState<{
    other: DiscoverableProfile | null;
    conversationId: string | null;
    memeHeadline?: string;
    memeTag?: string;
  }>({ other: null, conversationId: null });

  useEffect(() => {
    if (!session?.onboardingComplete) return;
    let cancelled = false;
    apiFetch("/api/likes")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load likes.");
        if (!cancelled) {
          setLikes(data.likes || []);
          setLocked(Boolean(data.locked));
          setTotalCount(Number(data.totalCount || 0));
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "Unable to load incoming likes."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.onboardingComplete, apiFetch]);

  const handleRespond = async (
    likeId: string,
    action: "accept" | "decline"
  ) => {
    setActingId(likeId);
    setError(null);
    try {
      const res = await apiFetch("/api/likes/respond", {
        method: "POST",
        body: JSON.stringify({ likeId, action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not process response.");

      setLikes((prev) => prev.filter((item) => item.like.id !== likeId));

      if (data.matched) {
        setMatchModal({
          other: data.otherProfile || null,
          conversationId: data.conversationId || null,
          memeHeadline: data.memeMatchHeadline,
          memeTag: data.memeIllustrationTag,
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setActingId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
            Campus Admirers
          </p>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">
            Likes You
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Verified students on your campus who liked your profile, photos,
            prompts, or memes.
          </p>
        </div>

        {error && (
          <div className="rounded-2xl bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid gap-5 sm:grid-cols-2">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="card-surface h-80 animate-pulse rounded-[2rem] bg-[var(--bg-surface)]"
              />
            ))}
          </div>
        ) : locked ? (
          <div className="card-surface rounded-[2rem] p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-soft-pink)] text-[var(--accent-burgundy)]">
              <Lock className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-4 text-3xl font-semibold">
              {totalCount} Student{totalCount === 1 ? "" : "s"} Liked You
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
              Your 3-month free trial has ended. Subscribe for ₹99/month to
              reveal incoming likes, or continue matching freely in Discover!
            </p>
            <Link
              href="/settings?tab=subscription"
              className="romantic-gradient mt-6 inline-flex rounded-2xl px-6 py-3 text-xs font-semibold text-white shadow-sm"
            >
              Unlock with ₹99/mo Premium
            </Link>
          </div>
        ) : likes.length === 0 ? (
          <div className="card-surface rounded-[2rem] p-10 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-soft-pink)] text-[var(--accent-burgundy)]">
              <Heart className="h-6 w-6" />
            </div>
            <h2 className="font-display mt-4 text-3xl font-semibold">
              No incoming likes right now
            </h2>
            <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--text-secondary)]">
              When another verified student likes your photo, prompt, or meme,
              they&apos;ll appear right here.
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
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[var(--bg-lavender)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-burgundy)]">
                          Liked {like.targetType.replace("_", " ")}
                        </span>
                        {like.reactionStyle && (
                          <span className="rounded-full bg-[var(--bg-soft-pink)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-burgundy)]">
                            {like.reactionStyle}
                          </span>
                        )}
                      </div>

                      {like.targetPromptQuestion && (
                        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
                            {like.targetPromptQuestion}
                          </p>
                          <p className="mt-1 text-xs text-[var(--text-secondary)]">
                            &ldquo;{like.targetPromptAnswer}&rdquo;
                          </p>
                        </div>
                      )}

                      {like.comment && (
                        <div className="rounded-2xl bg-[var(--bg-soft-pink)]/55 p-3.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent-burgundy)]">
                            <MessageSquareQuote className="h-3.5 w-3.5" />
                            Message from {sender.firstName}
                          </div>
                          <p className="mt-1 text-sm text-[var(--text-primary)]">
                            &ldquo;{like.comment}&rdquo;
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex gap-2.5 pt-2">
                      <button
                        type="button"
                        disabled={actingId === like.id}
                        onClick={() => handleRespond(like.id, "decline")}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] py-3 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-lavender)]/35 disabled:opacity-50"
                      >
                        <X className="h-4 w-4" />
                        Decline
                      </button>
                      <button
                        type="button"
                        disabled={actingId === like.id}
                        onClick={() => handleRespond(like.id, "accept")}
                        className="romantic-gradient inline-flex flex-[1.4] items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
                      >
                        <Heart className="h-4 w-4 fill-current" />
                        {actingId === like.id ? "Matching..." : "Match"}
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </div>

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
