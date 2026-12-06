"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BadgeCheck,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Flag,
  Flame,
  GraduationCap,
  Heart,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { LIKE_REACTION_STYLES } from "@/lib/constants";
import { CURATED_MEMES, MEME_REACTIONS } from "@/lib/memes-catalog";
import { photoProxyUrl } from "@/lib/server/sanitize";
import type {
  DiscoverableProfile,
  LikeKind,
  LikeTargetType,
  PromptAnswer,
} from "@/lib/types";
import { ReportBlockModal } from "./ReportBlockModal";

interface LikeDraft {
  targetType: LikeTargetType;
  likeKind: LikeKind;
  targetPhotoId?: string;
  targetPromptIndex?: number;
  targetMemeId?: string;
  label: string;
}

export function HingeProfileCard({
  profile,
  interactive = true,
  onLike,
  onSkip,
  onRemoved,
  busy = false,
}: {
  profile: DiscoverableProfile;
  interactive?: boolean;
  onLike?: (payload: {
    toUid: string;
    targetType: LikeTargetType;
    likeKind?: LikeKind;
    targetPhotoId?: string;
    targetPromptIndex?: number;
    targetMemeId?: string;
    reactionStyle?: string;
    comment?: string;
  }) => Promise<void>;
  onSkip?: (targetUid: string) => Promise<void>;
  onRemoved?: () => void;
  busy?: boolean;
}) {
  const { apiFetch } = useAuth();
  const [likeDraft, setLikeDraft] = useState<LikeDraft | null>(null);
  const [comment, setComment] = useState("");
  const [reactionStyle, setReactionStyle] = useState<string>("");
  const [reportOpen, setReportOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);

  // Message Request modal (1 text-only message)
  const [reqOpen, setReqOpen] = useState(false);
  const [reqText, setReqText] = useState("");
  const [reqSending, setReqSending] = useState(false);
  const [reqFeedback, setReqFeedback] = useState<string | null>(null);

  const submitLike = async () => {
    if (!likeDraft || !onLike) return;
    await onLike({
      toUid: profile.uid,
      targetType: likeDraft.targetType,
      likeKind: likeDraft.likeKind,
      targetPhotoId: likeDraft.targetPhotoId,
      targetPromptIndex: likeDraft.targetPromptIndex,
      targetMemeId: likeDraft.targetMemeId,
      reactionStyle: reactionStyle || undefined,
      comment: comment.trim() || undefined,
    });
    setLikeDraft(null);
    setComment("");
    setReactionStyle("");
  };

  const handleSendMessageRequest = async () => {
    if (!reqText.trim()) return;
    setReqSending(true);
    setReqFeedback(null);
    try {
      const res = await apiFetch("/api/message-requests", {
        method: "POST",
        body: JSON.stringify({ toUid: profile.uid, text: reqText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not send request.");
      setReqFeedback("Message request sent! You can send more after they accept.");
      setReqText("");
      setTimeout(() => {
        setReqOpen(false);
        setReqFeedback(null);
      }, 1500);
    } catch (e) {
      setReqFeedback(
        e instanceof Error ? e.message : "Could not send message request."
      );
    } finally {
      setReqSending(false);
    }
  };

  const photos = profile.photos || [];
  const prompts = profile.prompts || [];
  const remainingPhotos = photos.slice(3);

  const actionBarButtons = interactive ? (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => onSkip?.(profile.uid)}
        title="Skip Profile"
        className="inline-flex items-center justify-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-lavender)]/40 disabled:opacity-50 sm:gap-1.5 sm:px-4 sm:py-3"
      >
        <X className="h-4 w-4" />
        Skip
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() =>
          setLikeDraft({
            targetType: "profile",
            likeKind: "super_like",
            label: `Super Like ${profile.firstName}`,
          })
        }
        title="Super Like"
        className="inline-flex items-center justify-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-lavender)]/60 px-3 py-2.5 text-xs font-semibold text-[var(--accent-burgundy)] transition hover:opacity-90 disabled:opacity-50 sm:gap-1.5 sm:px-3.5 sm:py-3"
      >
        <Star className="h-4 w-4" />
        Super
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() =>
          setLikeDraft({
            targetType: "profile",
            likeKind: "crush",
            label: `Send a Crush to ${profile.firstName}`,
          })
        }
        title="Send Crush"
        className="inline-flex items-center justify-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-soft-pink)]/70 px-3 py-2.5 text-xs font-semibold text-[var(--accent-burgundy)] transition hover:opacity-90 disabled:opacity-50 sm:gap-1.5 sm:px-3.5 sm:py-3"
      >
        <Flame className="h-4 w-4" />
        Crush
      </button>

      <button
        type="button"
        disabled={busy}
        onClick={() =>
          setLikeDraft({
            targetType: "profile",
            likeKind: "like",
            label: `Like ${profile.firstName}`,
          })
        }
        className="romantic-gradient inline-flex min-w-[84px] flex-1 items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50 sm:px-5 sm:py-3"
      >
        <Heart className="h-4 w-4 fill-current" />
        Like
      </button>
    </>
  ) : null;

  return (
    <>
      <motion.article
        layout
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -16 }}
        transition={{ duration: 0.28 }}
        className="card-surface overflow-hidden rounded-[2rem]"
      >
        {/* Header Bar */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                {profile.firstName}, {profile.age}
              </h2>
              {profile.isOnline ? (
                <span
                  title="Online now"
                  className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Online
                  {profile.distanceLabel ? ` · ${profile.distanceLabel}` : ""}
                </span>
              ) : (
                <span
                  title="Currently offline"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-lavender)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  <span className="h-2 w-2 rounded-full bg-[var(--text-secondary)]/50" />
                  Offline
                </span>
              )}
              {profile.isOnline && profile.approxRegion && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  Near {profile.approxRegion}
                </span>
              )}
              {profile.verifiedStudent && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-burgundy)]">
                  <BadgeCheck className="h-3.5 w-3.5" />
                  Campus
                </span>
              )}
              {profile.videoVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Video Verified
                </span>
              )}
              {profile.isBoosted && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <Zap className="h-3 w-3" />
                  Promoted
                </span>
              )}
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--text-secondary)]">
              <GraduationCap className="h-4 w-4 text-[var(--accent-burgundy)]" />
              <span>
                {profile.course}
                {profile.department ? ` (${profile.department})` : ""} ·{" "}
                {profile.academicYear}
              </span>
            </p>
          </div>

          {interactive && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setReqOpen(true)}
                title="Send 1 Message Request"
                className="rounded-full border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] transition hover:bg-[var(--bg-lavender)]/40 hover:text-[var(--accent-burgundy)]"
              >
                <MessageSquarePlus className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                aria-label="Report or block student"
                title="Safety options"
                className="rounded-full border border-[var(--border-subtle)] p-2 text-[var(--text-muted)] transition hover:bg-[var(--bg-soft-pink)]/50 hover:text-[var(--accent-burgundy)]"
              >
                <Flag className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Vibe Match & Identity Strip */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-6 py-3">
          <span className="rounded-full bg-[var(--bg-soft-pink)] px-3 py-1 text-xs font-semibold text-[var(--accent-burgundy)]">
            {profile.relationshipIntention}
          </span>
          {profile.pronouns && (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              {profile.pronouns}
            </span>
          )}
          {profile.genderIdentity && (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              {profile.genderIdentity}
            </span>
          )}
          {profile.sexualOrientation && (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
              {profile.sexualOrientation}
            </span>
          )}
          {profile.compatibility && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[var(--bg-lavender)]/80 px-3 py-1 text-xs font-semibold text-[var(--text-primary)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-burgundy)]" />
              {profile.compatibility.label}
            </span>
          )}
        </div>

        {/* Explainable Compatibility Strip */}
        {profile.compatibility && profile.compatibility.reasons.length > 0 && (
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-lavender)]/25 px-6 py-2.5 text-xs text-[var(--text-secondary)]">
            {profile.compatibility.reasons.join(" · ")}
          </div>
        )}

        <div className="space-y-5 p-5 sm:p-6">
          {/* Photo 0 */}
          {photos[0] && (
            <PhotoBlock
              storagePath={photos[0].storagePath}
              alt={`${profile.firstName}'s primary photo`}
              interactive={interactive}
              busy={busy}
              onSkip={() => onSkip?.(profile.uid)}
              onLike={() =>
                setLikeDraft({
                  targetType: "photo",
                  likeKind: "like",
                  targetPhotoId: photos[0].id,
                  label: `React to ${profile.firstName}'s first photo`,
                })
              }
            />
          )}

          <button
            type="button"
            aria-expanded={aboutOpen}
            aria-controls={`profile-details-${profile.uid}`}
            onClick={() => setAboutOpen((open) => !open)}
            className="group flex w-full items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3.5 text-left shadow-sm transition hover:border-[var(--accent-rose)] hover:bg-[var(--bg-soft-pink)]/30"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-lavender)] text-[var(--accent-burgundy)]">
              <BookOpen className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-[var(--text-primary)]">
                {aboutOpen ? `Hide ${profile.firstName}'s details` : `Read about ${profile.firstName}`}
              </span>
              <span className="mt-0.5 block text-xs text-[var(--text-secondary)]">
                {aboutOpen
                  ? "Close their story and keep browsing photos"
                  : "Interests, prompts, personality and date ideas"}
              </span>
            </span>
            {aboutOpen ? (
              <ChevronUp className="h-5 w-5 shrink-0 text-[var(--accent-burgundy)]" />
            ) : (
              <ChevronDown className="h-5 w-5 shrink-0 text-[var(--accent-burgundy)] transition group-hover:translate-y-0.5" />
            )}
          </button>

          {/* Primary Action Bar directly below profile photo */}
          {actionBarButtons && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
              {actionBarButtons}
            </div>
          )}

          {aboutOpen && (
            <div id={`profile-details-${profile.uid}`} className="space-y-5">
          {/* Bio, Personality, Love Languages & Interests */}
          <div className="space-y-3 rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-5">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
              About {profile.firstName}
            </p>
            <p className="text-sm leading-relaxed text-[var(--text-primary)]">
              {profile.bio}
            </p>

            {(profile.humourStyle ||
              profile.idealDate ||
              profile.communicationStyle) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {profile.humourStyle && (
                  <span className="rounded-full bg-[var(--bg-lavender)]/60 px-2.5 py-1 text-[11px] font-medium">
                    Humour: {profile.humourStyle}
                  </span>
                )}
                {profile.idealDate && (
                  <span className="rounded-full bg-[var(--bg-soft-pink)]/60 px-2.5 py-1 text-[11px] font-medium">
                    Ideal Date: {profile.idealDate}
                  </span>
                )}
                {profile.communicationStyle && (
                  <span className="rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                    {profile.communicationStyle}
                  </span>
                )}
              </div>
            )}

            {profile.interests?.length > 0 && (
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Into
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {profile.interests.map((interest) => {
                    const isShared =
                      profile.compatibility?.sharedInterests?.includes(interest);
                    return (
                      <span
                        key={interest}
                        className={`rounded-full px-3 py-1 text-xs font-medium ${
                          isShared
                            ? "bg-[var(--accent-burgundy)] text-white"
                            : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {interest}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid gap-3 pt-1 sm:grid-cols-2">
              {[
                { label: "Love languages", values: profile.loveLanguages },
                { label: "Personality", values: profile.personalityTraits },
                { label: "Lifestyle", values: profile.lifestyleTraits },
                { label: "Music taste", values: profile.musicPreferences },
                { label: "Movie nights", values: profile.movieGenres },
                { label: "Campus clubs", values: profile.clubsAndSocieties },
              ]
                .filter((section) => section.values && section.values.length > 0)
                .map((section) => (
                  <div
                    key={section.label}
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {section.label}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {section.values?.join(" · ")}
                    </p>
                  </div>
                ))}
            </div>
          </div>

          {prompts[0] && (
            <PromptBlock
              item={prompts[0]}
              interactive={interactive}
              onLike={() =>
                setLikeDraft({
                  targetType:
                    prompts[0].answerType === "voice" ? "voice_prompt" : "prompt",
                  likeKind: "like",
                  targetPromptIndex: 0,
                  label: `Reply to "${prompts[0].prompt}"`,
                })
              }
            />
          )}

          {photos[1] && (
            <PhotoBlock
              storagePath={photos[1].storagePath}
              alt={`${profile.firstName}'s second photo`}
              interactive={interactive}
              onLike={() =>
                setLikeDraft({
                  targetType: "photo",
                  likeKind: "like",
                  targetPhotoId: photos[1].id,
                  label: `React to ${profile.firstName}'s photo`,
                })
              }
            />
          )}

          {prompts[1] && (
            <PromptBlock
              item={prompts[1]}
              interactive={interactive}
              onLike={() =>
                setLikeDraft({
                  targetType:
                    prompts[1].answerType === "voice" ? "voice_prompt" : "prompt",
                  likeKind: "like",
                  targetPromptIndex: 1,
                  label: `Reply to "${prompts[1].prompt}"`,
                })
              }
            />
          )}

          {/* Pinned Meme Vibe Section */}
          {profile.favoriteMemes && profile.favoriteMemes.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
                {profile.firstName}&apos;s Meme Vibe
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {profile.favoriteMemes.slice(0, 2).map((fav) => {
                  const meme = CURATED_MEMES.find((m) => m.id === fav.memeId);
                  const reaction = MEME_REACTIONS.find(
                    (r) => r.id === fav.reactionId
                  );
                  if (!meme) return null;
                  return (
                    <div
                      key={meme.id}
                      className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] p-4 text-white shadow-sm"
                      style={{
                        background: `linear-gradient(135deg, ${meme.accentFrom}, ${meme.accentTo})`,
                      }}
                    >
                      <span className="inline-block rounded-full bg-black/30 px-2.5 py-0.5 text-[10px] font-semibold">
                        {meme.category}
                      </span>
                      <p className="mt-2 text-xs font-semibold">{meme.topText}</p>
                      <p className="mt-1 text-xs text-white/90">
                        {meme.bottomText}
                      </p>
                      <div className="mt-3 flex items-center justify-between">
                        {reaction && (
                          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-semibold">
                            {reaction.emoji} {reaction.label}
                          </span>
                        )}
                        {interactive && (
                          <button
                            type="button"
                            onClick={() =>
                              setLikeDraft({
                                targetType: "meme",
                                likeKind: "like",
                                targetMemeId: meme.id,
                                label: `Vibe on "${meme.title}"`,
                              })
                            }
                            className="rounded-full bg-white/90 p-1.5 text-[var(--accent-burgundy)] shadow"
                            title="Like meme vibe"
                          >
                            <Heart className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {photos[2] && (
            <PhotoBlock
              storagePath={photos[2].storagePath}
              alt={`${profile.firstName}'s third photo`}
              interactive={interactive}
              onLike={() =>
                setLikeDraft({
                  targetType: "photo",
                  likeKind: "like",
                  targetPhotoId: photos[2].id,
                  label: `React to ${profile.firstName}'s photo`,
                })
              }
            />
          )}

          {prompts[2] && (
            <PromptBlock
              item={prompts[2]}
              interactive={interactive}
              onLike={() =>
                setLikeDraft({
                  targetType:
                    prompts[2].answerType === "voice" ? "voice_prompt" : "prompt",
                  likeKind: "like",
                  targetPromptIndex: 2,
                  label: `Reply to "${prompts[2].prompt}"`,
                })
              }
            />
          )}

          {prompts.slice(3).map((extraPrompt, idx) => (
            <PromptBlock
              key={idx + 3}
              item={extraPrompt}
              interactive={interactive}
              onLike={() =>
                setLikeDraft({
                  targetType:
                    extraPrompt.answerType === "voice"
                      ? "voice_prompt"
                      : "prompt",
                  likeKind: "like",
                  targetPromptIndex: idx + 3,
                  label: `Reply to "${extraPrompt.prompt}"`,
                })
              }
            />
          ))}

          {remainingPhotos.map((photo, idx) => (
            <PhotoBlock
              key={photo.id}
              storagePath={photo.storagePath}
              alt={`${profile.firstName}'s photo ${idx + 4}`}
              interactive={interactive}
              onLike={() =>
                setLikeDraft({
                  targetType: "photo",
                  likeKind: "like",
                  targetPhotoId: photo.id,
                  label: `React to ${profile.firstName}'s photo`,
                })
              }
            />
          ))}
            </div>
          )}
        </div>

        {/* Bottom Action Bar: Skip, Super Like, Crush, Like */}
        {actionBarButtons && (
          <div className="sticky bottom-2 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 py-3.5 backdrop-blur-md sm:px-6">
            {actionBarButtons}
          </div>
        )}
      </motion.article>

      {/* Inline Like + Reaction Style + Comment Modal */}
      <AnimatePresence>
        {likeDraft && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 backdrop-blur-sm sm:items-center"
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              className="card-surface w-full max-w-md rounded-3xl p-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-semibold">
                  {likeDraft.label}
                </h3>
                <button
                  type="button"
                  onClick={() => setLikeDraft(null)}
                  className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-lavender)]/40"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3">
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Pick a quick vibe reaction (optional)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {LIKE_REACTION_STYLES.map((style) => (
                    <button
                      key={style}
                      type="button"
                      onClick={() =>
                        setReactionStyle((prev) => (prev === style ? "" : style))
                      }
                      className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                        reactionStyle === style
                          ? "bg-[var(--accent-burgundy)] text-white"
                          : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                rows={3}
                maxLength={240}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={`Write a thoughtful note for ${profile.firstName} (optional)...`}
                className="mt-4 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
              />

              <div className="mt-4 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setLikeDraft(null)}
                  className="rounded-2xl border border-[var(--border-subtle)] px-4 py-3 text-sm font-medium text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={submitLike}
                  className="romantic-gradient inline-flex flex-1 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  {busy
                    ? "Sending..."
                    : likeDraft.likeKind === "super_like"
                    ? "Send Super Like"
                    : likeDraft.likeKind === "crush"
                    ? "Send Crush"
                    : "Send Like"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Message Request Modal (1 initial text message only) */}
      <AnimatePresence>
        {reqOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
          >
            <div className="card-surface w-full max-w-md rounded-3xl p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl font-semibold">
                  Send Message Request to {profile.firstName}
                </h3>
                <button
                  type="button"
                  onClick={() => setReqOpen(false)}
                  className="rounded-full p-1.5 text-[var(--text-muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Text-only, one message limit until they accept in their Requests
                tab.
              </p>

              <textarea
                rows={3}
                maxLength={600}
                value={reqText}
                onChange={(e) => setReqText(e.target.value)}
                placeholder="Write a respectful, memorable opener..."
                className="mt-4 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm"
              />

              {reqFeedback && (
                <p className="mt-2 rounded-xl bg-[var(--bg-lavender)] px-3 py-2 text-xs font-medium text-[var(--accent-burgundy)]">
                  {reqFeedback}
                </p>
              )}

              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => setReqOpen(false)}
                  className="rounded-2xl border border-[var(--border-subtle)] px-4 py-2.5 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={reqSending || !reqText.trim()}
                  onClick={handleSendMessageRequest}
                  className="romantic-gradient flex-1 rounded-2xl py-2.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {reqSending ? "Sending..." : "Send 1 Message Request"}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ReportBlockModal
        open={reportOpen}
        targetUid={profile.uid}
        targetName={profile.firstName}
        onClose={() => setReportOpen(false)}
        onActionComplete={onRemoved}
      />
    </>
  );
}

function PhotoBlock({
  storagePath,
  alt,
  interactive,
  busy = false,
  onSkip,
  onLike,
}: {
  storagePath: string;
  alt: string;
  interactive: boolean;
  busy?: boolean;
  onSkip?: () => void;
  onLike: () => void;
}) {
  return (
    <div className="group relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-lavender)]/30">
      <img
        src={photoProxyUrl(storagePath)}
        alt={alt}
        className="aspect-[4/5] w-full object-cover transition duration-500 group-hover:scale-[1.015]"
      />
      {interactive && (
        <div className="absolute bottom-4 right-4 flex items-center gap-2">
          {onSkip && (
            <button
              type="button"
              disabled={busy}
              onClick={onSkip}
              aria-label="Pass on this profile"
              title="Pass on this profile"
              className="flex h-12 w-12 items-center justify-center rounded-full border border-white/70 bg-white/95 text-[#70445a] shadow-lg backdrop-blur-md transition hover:scale-110 hover:bg-white disabled:opacity-50"
            >
              <X className="h-6 w-6" />
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onLike}
            aria-label="Like this photo"
            title="Like this photo"
            className="romantic-gradient flex h-12 w-12 items-center justify-center rounded-full border border-white/50 text-white shadow-lg backdrop-blur-md transition hover:scale-110 disabled:opacity-50"
          >
            <Heart className="h-5 w-5 fill-current" />
          </button>
        </div>
      )}
    </div>
  );
}

function PromptBlock({
  item,
  interactive,
  onLike,
}: {
  item: PromptAnswer;
  interactive: boolean;
  onLike: () => void;
}) {
  return (
    <div className="relative rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-lavender)]/35 p-6">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
        {item.prompt}
      </p>
      {item.answerType === "photo" && item.mediaPath && (
        <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
          <img
            src={photoProxyUrl(item.mediaPath)}
            alt={item.prompt}
            className="max-h-60 w-full object-cover"
          />
        </div>
      )}
      {item.answerType === "voice" && item.mediaPath && (
        <audio
          controls
          src={photoProxyUrl(item.mediaPath)}
          className="mt-3 w-full"
        />
      )}
      <p className="font-display mt-2.5 pr-12 text-2xl font-medium leading-snug text-[var(--text-primary)]">
        &ldquo;{item.answer}&rdquo;
      </p>
      {interactive && (
        <button
          type="button"
          onClick={onLike}
          aria-label="Like this prompt answer"
          className="absolute bottom-5 right-5 flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-burgundy)] shadow-sm transition hover:scale-110"
        >
          <Heart className="h-4.5 w-4.5" />
        </button>
      )}
    </div>
  );
}
