"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Flame,
  Heart,
  Lock,
  MapPin,
  MessageCircleHeart,
  ShoppingBag,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";
import { useAuth } from "@/context/AuthContext";
import {
  getApprovedDomains,
  getDefaultCampus,
  isAnyEmailAllowed,
} from "@/lib/campus-config";

export default function LandingPage() {
  const { firebaseUser, session } = useAuth();
  const campus = getDefaultCampus();
  const approvedDomains = getApprovedDomains();
  const anyEmail = isAnyEmailAllowed();

  const primaryCtaHref = firebaseUser
    ? session?.onboardingComplete
      ? "/discover"
      : session?.emailVerified
      ? "/onboarding"
      : "/verify-email"
    : "/register";
  const streakCtaHref =
    firebaseUser && session?.onboardingComplete ? "/streaks" : primaryCtaHref;
  const giftCtaHref =
    firebaseUser && session?.onboardingComplete ? "/gifts" : primaryCtaHref;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Editorial Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-lg">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="romantic-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm">
              <Heart className="h-4 w-4 fill-current" />
            </div>
            <div>
              <span className="font-display block text-2xl font-semibold leading-none tracking-tight">
                VelvetCampus
              </span>
              <span className="text-[10px] font-medium uppercase tracking-widest text-[var(--text-muted)]">
                {campus.shortName}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <ThemeToggleButton />
            {firebaseUser ? (
              <Link
                href={primaryCtaHref}
                className="romantic-gradient rounded-full px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95"
              >
                Open App
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-lavender)]/40"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="romantic-gradient hidden rounded-full px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 sm:inline-flex"
                >
                  Join Campus
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="soft-wash border-b border-[var(--border-subtle)]">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 lg:grid-cols-[1.15fr_0.85fr] lg:py-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-4 py-1.5 text-xs font-semibold text-[var(--accent-burgundy)] shadow-sm">
              <BadgeCheck className="h-4 w-4" />
              Verified 18+ campus dating · {campus.name}
            </div>

            <h1 className="font-display mt-6 text-5xl font-semibold leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">
              Meet someone who makes campus feel like a love story.{" "}
              <span className="italic text-[var(--accent-burgundy)]">
                Soft hearts welcome.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              From the first butterflies to that “see you after class?” text, find
              your kind of connection with verified students at {campus.shortName}.
              Keep a little message streak, plan a campus date, and send a sweet
              gift idea when the moment feels right.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href={primaryCtaHref}
                className="romantic-gradient inline-flex items-center gap-2 rounded-2xl px-7 py-4 text-sm font-semibold text-white shadow-lg transition hover:opacity-95"
              >
                {firebaseUser ? "Back to your campus" : "Find your campus person"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href={firebaseUser ? "/map" : "/login"}
                className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-4 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-lavender)]/35"
              >
                {firebaseUser ? <><MapPin className="h-4 w-4 text-[var(--accent-burgundy)]" /> Plan a campus date</> : "Sign In"}
              </Link>
            </div>

            <p className="mt-5 text-xs text-[var(--text-muted)]">
              {anyEmail ? (
                "Open with any valid email address. Inclusive of straight and all LGBTQIA+ identities."
              ) : (
                <>
                  Approved student domains:{" "}
                  <span className="font-semibold text-[var(--text-secondary)]">
                    {approvedDomains.map((d) => `@${d}`).join(", ")}
                  </span>
                  . Inclusive of straight and all LGBTQIA+ identities.
                </>
              )}
            </p>
          </motion.div>

          {/* Editorial Preview Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="card-surface relative rounded-[2.25rem] p-6 sm:p-8"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
                  Made for the soft launch
                </span>
                <h2 className="font-display mt-1 text-3xl font-semibold">
                  Little moments, big butterflies
                </h2>
              </div>
              <div className="rounded-2xl bg-[var(--bg-soft-pink)] p-3 text-[var(--accent-burgundy)]">
                <Sparkles className="h-5 w-5" />
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-lavender)]/40 p-5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
                  My favourite place on campus is...
                </p>
                <p className="font-display mt-2 text-2xl font-medium">
                  &ldquo;Golden hour walks by the Botanical Garden followed by
                  iced coffee at Unipolis Plaza.&rdquo;
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4">
                  <Lock className="h-4 w-4 text-[var(--accent-burgundy)]" />
                  <p className="mt-2 text-xs font-semibold">Private Identity</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Choose whether gender, orientation &amp; pronouns show.
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4">
                  <MapPin className="h-4 w-4 text-[var(--accent-burgundy)]" />
                  <p className="mt-2 text-xs font-semibold">Public Meetup Map</p>
                  <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    Suggest curated campus cafés — never live student GPS.
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Core Pillars */}
      <section className="mx-auto max-w-6xl px-5 py-16">
        <div className="grid gap-6 md:grid-cols-3">
          <div className="card-surface rounded-3xl p-6">
            <div className="inline-flex rounded-2xl bg-[var(--bg-soft-pink)] p-3 text-[var(--accent-burgundy)]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="font-display mt-4 text-2xl font-semibold">
              Verified 18+ Campus Only
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Every account requires a verified university email and server-side
              age verification. Emails and birthdates remain strictly private.
            </p>
          </div>

          <div className="card-surface rounded-3xl p-6">
            <div className="inline-flex rounded-2xl bg-[var(--bg-lavender)] p-3 text-[var(--accent-burgundy)]">
              <Heart className="h-5 w-5" />
            </div>
            <h3 className="font-display mt-4 text-2xl font-semibold">
              Inclusive by Design
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Full LGBTQIA+ identity and orientation support with independent
              dating preferences and explicit public visibility controls.
            </p>
          </div>

          <div className="card-surface rounded-3xl p-6">
            <div className="inline-flex rounded-2xl bg-[var(--bg-soft-pink)] p-3 text-[var(--accent-burgundy)]">
              <MessageCircleHeart className="h-5 w-5" />
            </div>
            <h3 className="font-display mt-4 text-2xl font-semibold">
              Mutual Matching &amp; Chat
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              Like a specific photo or prompt with a note. Real-time messaging
              unlocks only when both students mutually match.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <div className="grid gap-5 lg:grid-cols-2">
          <article className="relative overflow-hidden rounded-[2rem] bg-[#401a31] p-7 text-white shadow-[0_24px_55px_-28px_rgba(75,20,48,0.62)] sm:p-9">
            <div className="absolute -right-12 -top-16 h-52 w-52 rounded-full bg-[#ef9bb1]/20 blur-2xl" />
            <div className="relative">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-[#ffb6c7]"><Flame className="h-6 w-6 fill-current" /></div>
              <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.22em] text-rose-200">A tiny daily ritual</p>
              <h2 className="font-display mt-2 max-w-md text-3xl font-semibold leading-tight sm:text-4xl">One sweet hello can keep the spark glowing.</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-white/70">Message each other once a day and watch your shared campus streak grow, one real moment at a time.</p>
              <Link href={streakCtaHref} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-[#742444] shadow-sm">See the streaks <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </article>

          <article className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#f7e3dd] via-[#f6e7ee] to-[#eae1f0] p-7 text-[#442237] shadow-[0_22px_50px_-30px_rgba(100,31,56,0.42)] dark:from-[#38252f] dark:via-[#342530] dark:to-[#30263a] dark:text-[var(--text-primary)] sm:p-9">
            <div className="absolute -bottom-16 -right-8 h-48 w-48 rounded-full border border-white/60 bg-white/25" />
            <div className="relative">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/55 text-[#a34f70] dark:bg-white/10 dark:text-[#f1a5bb]"><ShoppingBag className="h-6 w-6" /></div>
              <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.22em] text-[#8a4d67] dark:text-[#f2a6ba]">The gift shelf</p>
              <h2 className="font-display mt-2 max-w-md text-3xl font-semibold leading-tight sm:text-4xl">Flowers, soft teddies, and excuses for one more date.</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#684e60] dark:text-[var(--text-secondary)]">Pick a thoughtful idea, add a tiny note, and send it straight to your match’s chat.</p>
              <Link href={giftCtaHref} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#7c2948] px-4 py-2.5 text-xs font-bold text-white shadow-sm dark:bg-[#b74d70]">Browse the gift shelf <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </article>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-xs text-[var(--text-muted)] sm:flex-row">
          <p>
            © {new Date().getFullYear()} VelvetCampus · Campus-Exclusive Dating
            for Verified 18+ Students
          </p>
          <div className="flex items-center gap-5">
            <Link
              href="/legal/privacy"
              className="font-medium hover:text-[var(--accent-burgundy)]"
            >
              Privacy Policy
            </Link>
            <Link
              href="/legal/terms"
              className="font-medium hover:text-[var(--accent-burgundy)]"
            >
              Terms of Use
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
