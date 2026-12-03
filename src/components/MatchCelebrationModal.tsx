"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Heart, MessageCircleHeart, Sparkles, X } from "lucide-react";
import { photoProxyUrl } from "@/lib/server/sanitize";
import type { DiscoverableProfile, PublicProfile } from "@/lib/types";

export function MatchCelebrationModal({
  open,
  myProfile,
  otherProfile,
  conversationId,
  memeHeadline,
  memeTag,
  onClose,
}: {
  open: boolean;
  myProfile: PublicProfile | null;
  otherProfile: DiscoverableProfile | null;
  conversationId: string | null;
  memeHeadline?: string;
  memeTag?: string;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {open && otherProfile && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.88, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.92, y: 16, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            className="card-surface relative w-full max-w-md overflow-hidden rounded-[2rem] p-7 text-center"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close match modal"
              className="absolute right-4 top-4 rounded-full p-2 text-[var(--text-muted)] hover:bg-[var(--bg-lavender)]/40"
            >
              <X className="h-4 w-4" />
            </button>

            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.15, type: "spring" }}
              className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-soft-pink)] px-3.5 py-1 text-xs font-semibold text-[var(--accent-burgundy)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {memeTag || "Mutual Campus Match"}
            </motion.div>

            <h2 className="font-display text-4xl font-semibold tracking-tight text-[var(--text-primary)]">
              It&apos;s a Match!
            </h2>
            <p className="mt-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-lavender)]/50 px-4 py-2.5 text-sm font-semibold text-[var(--accent-burgundy)]">
              {memeHeadline || "Plot twist: They liked you back."}
            </p>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
              You and {otherProfile.firstName} are unlocked in Primary Messages.
            </p>

            <div className="my-6 flex items-center justify-center">
              <motion.div
                initial={{ x: -24, rotate: -6, opacity: 0 }}
                animate={{ x: 10, rotate: -6, opacity: 1 }}
                transition={{ delay: 0.15 }}
                className="h-28 w-28 overflow-hidden rounded-3xl border-4 border-[var(--bg-surface)] bg-[var(--bg-lavender)] shadow-lg"
              >
                {myProfile?.photos?.[0] ? (
                  <img
                    src={photoProxyUrl(myProfile.photos[0].storagePath)}
                    alt={myProfile.firstName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-3xl">
                    {myProfile?.firstName?.[0] || "Y"}
                  </div>
                )}
              </motion.div>

              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 0.25, type: "spring" }}
                className="romantic-gradient z-10 flex h-11 w-11 items-center justify-center rounded-full border-4 border-[var(--bg-surface)] text-white shadow-md"
              >
                <Heart className="h-5 w-5 fill-current" />
              </motion.div>

              <motion.div
                initial={{ x: 24, rotate: 6, opacity: 0 }}
                animate={{ x: -10, rotate: 6, opacity: 1 }}
                transition={{ delay: 0.15 }}
                className="h-28 w-28 overflow-hidden rounded-3xl border-4 border-[var(--bg-surface)] bg-[var(--bg-soft-pink)] shadow-lg"
              >
                {otherProfile.photos?.[0] ? (
                  <img
                    src={photoProxyUrl(otherProfile.photos[0].storagePath)}
                    alt={otherProfile.firstName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-3xl">
                    {otherProfile.firstName[0]}
                  </div>
                )}
              </motion.div>
            </div>

            <div className="flex flex-col gap-2.5">
              {conversationId && (
                <Link
                  href={`/messages?chat=${encodeURIComponent(conversationId)}`}
                  onClick={onClose}
                  className="romantic-gradient inline-flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
                >
                  <MessageCircleHeart className="h-4 w-4" />
                  Message {otherProfile.firstName} in Primary
                </Link>
              )}
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 text-sm font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-lavender)]/35"
              >
                Keep Discovering
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
