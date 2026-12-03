import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";

export default function TermsOfUsePage() {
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
              Community Guidelines
            </p>
            <h1 className="font-display mt-1 text-4xl font-semibold">
              Terms of Use
            </h1>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Effective Date: December 2026
            </p>
          </div>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              1. Eligibility &amp; Authentic Representation
            </h2>
            <p>
              You must be an enrolled or authorized student with a verified
              university email address and aged 18 or above. Impersonation,
              automated scraping, or sharing access with non-students is
              strictly prohibited.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              2. Respect &amp; Inclusivity
            </h2>
            <p>
              VelvetCampus welcomes straight and all LGBTQIA+ individuals.
              Harassment, hate speech, discrimination, non-consensual sharing of
              private conversations or photographs, and spam will result in
              immediate suspension.
            </p>
          </section>

          <section className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              3. Safe Campus Meetups
            </h2>
            <p>
              Always prioritize personal safety when meeting someone offline.
              Use the public campus meeting spots suggested on the Campus Map
              for initial conversations and let a trusted friend know your
              plans.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
