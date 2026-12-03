import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-8 text-[var(--text-primary)]">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to VelvetCampus
          </Link>
          <ThemeToggleButton />
        </div>

        <article className="card-surface mt-6 space-y-6 rounded-[2rem] p-7 sm:p-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
              Legal &amp; Trust
            </p>
            <h1 className="font-display mt-1 text-4xl font-semibold">
              Privacy Policy
            </h1>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Effective Date: December 2026
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              1. Verified 18+ Campus Access Only
            </h2>
            <p>
              VelvetCampus strictly verifies university email domains and
              requires every member to be at least 18 years of age. Your
              university email address and exact date of birth are stored in
              private account records and are never displayed to other students.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              2. Identity Consent &amp; LGBTQIA+ Privacy
            </h2>
            <p>
              Gender identity, sexual orientation, and pronouns are never
              displayed publicly unless you explicitly opt in to display them.
              Your dating preferences are kept strictly private and used solely
              for mutual campus matching.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              3. Zero Live Location Tracking
            </h2>
            <p>
              Our interactive Campus Map displays only manually curated public
              campus locations (cafés, food courts, gardens, and study plazas).
              We never collect continuous GPS data or expose hostel rooms,
              private addresses, or individual student locations.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              4. Private Photograph Storage &amp; Data Deletion
            </h2>
            <p>
              Profile photographs are stored in access-controlled Google Cloud
              Storage and served only to authenticated, verified students on
              your campus who are not blocked. You may pause your profile or
              permanently delete your account and associated data at any time in
              Settings.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
