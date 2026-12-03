"use client";

import { useState } from "react";
import Link from "next/link";
import { sendPasswordResetEmail } from "firebase/auth";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";
import { useAuth } from "@/context/AuthContext";
import { getFirebaseAuth } from "@/lib/firebase/client";

export default function ForgotPasswordPage() {
  const { configured } = useAuth();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) {
      setError("Firebase is not configured.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const auth = getFirebaseAuth();
      await sendPasswordResetEmail(auth, email.trim().toLowerCase(), {
        url: `${window.location.origin}/reset-password`,
      });
      setSent(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send password reset email."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="soft-wash flex min-h-screen flex-col px-4 py-6">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link
          href="/login"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Sign In
        </Link>
        <ThemeToggleButton />
      </div>

      <div className="mx-auto my-auto w-full max-w-md py-10">
        <div className="card-surface rounded-[2rem] p-7 sm:p-9">
          <h1 className="font-display text-4xl font-semibold">
            Reset your password
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            Enter your university email address and we&apos;ll send a secure
            password reset link.
          </p>

          {sent ? (
            <div className="mt-6 rounded-2xl bg-[var(--bg-lavender)]/60 p-5 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[var(--accent-burgundy)]" />
              <p className="mt-3 text-sm font-semibold">Reset email sent</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Check your university inbox for instructions to set a new
                password.
              </p>
              <Link
                href="/login"
                className="romantic-gradient mt-5 inline-flex rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
              >
                Return to Sign In
              </Link>
            </div>
          ) : (
            <form onSubmit={handleReset} className="mt-6 space-y-4">
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] py-3 pl-10 pr-4 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                />
              </div>

              {error && (
                <p className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="romantic-gradient w-full rounded-2xl py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
              >
                {loading ? "Sending link..." : "Send Reset Link"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
