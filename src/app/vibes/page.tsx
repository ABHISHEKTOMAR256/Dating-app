"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookmarkCheck, Flame, Heart, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  CURATED_MEMES,
  MEME_CATEGORIES,
  MEME_REACTIONS,
  type MemeCategory,
} from "@/lib/memes-catalog";
import type { ProfileMemeHighlight } from "@/lib/types";

export default function VibesPage() {
  const { apiFetch, session, syncSession } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<
    MemeCategory | "All"
  >("All");
  const [myReactions, setMyReactions] = useState<Record<string, string>>({});
  const [favoriteMemes, setFavoriteMemes] = useState<ProfileMemeHighlight[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [busyMemeId, setBusyMemeId] = useState<string | null>(null);

  useEffect(() => {
    if (!session?.onboardingComplete) return;
    let cancelled = false;
    apiFetch("/api/memes")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setMyReactions(data.myReactions || {});
        setFavoriteMemes(data.favoriteMemes || []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.onboardingComplete, apiFetch]);

  const filteredMemes = useMemo(() => {
    if (selectedCategory === "All") return CURATED_MEMES;
    return CURATED_MEMES.filter((m) => m.category === selectedCategory);
  }, [selectedCategory]);

  const pinnedSet = useMemo(
    () => new Set(favoriteMemes.map((f) => f.memeId)),
    [favoriteMemes]
  );

  const handleReact = async (
    memeId: string,
    reactionId: string,
    pinToProfile?: boolean
  ) => {
    setBusyMemeId(memeId);
    try {
      const res = await apiFetch("/api/memes", {
        method: "POST",
        body: JSON.stringify({
          memeId,
          reactionId,
          ...(typeof pinToProfile === "boolean" ? { pinToProfile } : {}),
        }),
      });
      if (res.ok) {
        setMyReactions((prev) => ({ ...prev, [memeId]: reactionId }));
        if (typeof pinToProfile === "boolean") {
          setFavoriteMemes((prev) =>
            pinToProfile
              ? [
                  ...prev.filter((f) => f.memeId !== memeId),
                  { memeId, reactionId },
                ].slice(-4)
              : prev.filter((f) => f.memeId !== memeId)
          );
          await syncSession();
        }
      }
    } finally {
      setBusyMemeId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-soft-pink)] px-3 py-1 text-xs font-semibold text-[var(--accent-burgundy)]">
              <Flame className="h-3.5 w-3.5" />
              Meme-Driven Compatibility
            </div>
            <h1 className="font-display mt-2 text-3xl font-semibold sm:text-4xl">
              Campus Meme Vibes
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              React to memes to improve your Vibe Match score and pin up to 4
              favourites to your profile.
            </p>
          </div>

          <Link
            href="/likes"
            className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-burgundy)] shadow-sm"
          >
            <Heart className="h-4 w-4" />
            View Likes You
          </Link>
        </div>

        {/* Category Filter Scroll */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("All")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedCategory === "All"
                ? "bg-[var(--accent-burgundy)] text-white"
                : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            }`}
          >
            All Categories ({CURATED_MEMES.length})
          </button>
          {MEME_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                selectedCategory === cat
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="card-surface h-64 animate-pulse rounded-[2rem]"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {filteredMemes.map((meme) => {
              const myReaction = myReactions[meme.id];
              const isPinned = pinnedSet.has(meme.id);

              return (
                <article
                  key={meme.id}
                  className="card-surface flex flex-col overflow-hidden rounded-[2rem]"
                >
                  <div
                    className="relative p-6 text-white"
                    style={{
                      background: `linear-gradient(135deg, ${meme.accentFrom}, ${meme.accentTo})`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-black/30 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider">
                        {meme.category}
                      </span>
                      <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-medium">
                        #{meme.tag}
                      </span>
                    </div>

                    <h2 className="font-display mt-3 text-2xl font-semibold">
                      {meme.title}
                    </h2>
                    <p className="mt-2 text-sm font-semibold">{meme.topText}</p>
                    <p className="mt-1.5 text-sm text-white/90">
                      {meme.bottomText}
                    </p>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                    <div className="flex flex-wrap gap-1.5">
                      {MEME_REACTIONS.map((rx) => {
                        const active = myReaction === rx.id;
                        return (
                          <button
                            key={rx.id}
                            type="button"
                            disabled={busyMemeId === meme.id}
                            onClick={() => handleReact(meme.id, rx.id)}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                              active
                                ? "bg-[var(--accent-burgundy)] text-white shadow-sm"
                                : "border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)] hover:border-[var(--accent-burgundy)]"
                            }`}
                          >
                            <span>{rx.emoji}</span>
                            <span>{rx.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        <Sparkles className="h-3.5 w-3.5 text-[var(--accent-burgundy)]" />
                        {myReaction ? "Synced to Vibe Match" : "React to sync"}
                      </span>

                      <button
                        type="button"
                        disabled={busyMemeId === meme.id}
                        onClick={() =>
                          handleReact(
                            meme.id,
                            myReaction || "literally_me",
                            !isPinned
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                          isPinned
                            ? "bg-[var(--bg-lavender)] text-[var(--accent-burgundy)]"
                            : "border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <BookmarkCheck className="h-3.5 w-3.5" />
                        {isPinned ? "Pinned on Profile" : "Pin to Profile"}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
