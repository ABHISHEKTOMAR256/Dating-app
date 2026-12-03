"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Heart,
  Lock,
  MapPin,
  MessageCircleHeart,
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
              Verified 18+ University Students Only · {campus.name}
            </div>

            <h1 className="font-display mt-6 text-5xl font-semibold leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">
              Meaningful campus connections, designed with{" "}
              <span className="italic text-[var(--accent-burgundy)]">
                warmth &amp; trust.
              </span>
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              A private, inclusive space exclusively for verified students at{" "}
              {campus.shortName}. Discover people through thoughtful prompts,
              celebrate mutual matches, and meet safely at curated public campus
              spots.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href={primaryCtaHref}
                className="romantic-gradient inline-flex items-center gap-2 rounded-2xl px-7 py-4 text-sm font-semibold text-white shadow-lg transition hover:opacity-95"
              >
                {firebaseUser ? "Continue to VelvetCampus" : "Get Started"}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-4 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-lavender)]/35"
              >
                Sign In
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
                  Prompt-First Discovery
                </span>
                <h2 className="font-display mt-1 text-3xl font-semibold">
                  Real profiles, zero noise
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
