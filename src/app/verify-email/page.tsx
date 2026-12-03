"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sendEmailVerification } from "firebase/auth";
import { LogOut, MailCheck, RefreshCw } from "lucide-react";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";
import { useAuth } from "@/context/AuthContext";

export default function VerifyEmailPage() {
  const router = useRouter();
  const { firebaseUser, session, loading, syncSession, logout } = useAuth();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!firebaseUser) {
      router.replace("/login");
      return;
    }
    if (firebaseUser.emailVerified || session?.emailVerified) {
      router.replace(session?.onboardingComplete ? "/discover" : "/onboarding");
    }
  }, [loading, firebaseUser, session, router]);

  const handleResend = async () => {
    if (!firebaseUser) return;
    setSending(true);
    setNotice(null);
    setError(null);
    try {
      await sendEmailVerification(firebaseUser);
      setNotice(
        "Verification link sent! Please check your university inbox (and spam folder)."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Please wait a moment before requesting another email."
      );
    } finally {
      setSending(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!firebaseUser) return;
    setChecking(true);
    setError(null);
    try {
      await firebaseUser.reload();
      if (!firebaseUser.emailVerified) {
        setError(
          "Your email is not marked verified yet. Click the link in your university inbox first."
        );
        return;
      }
      const sess = await syncSession();
      router.replace(sess?.onboardingComplete ? "/discover" : "/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check status.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="soft-wash flex min-h-screen flex-col px-4 py-6">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-end gap-2">
        <ThemeToggleButton />
      </div>

      <div className="mx-auto my-auto w-full max-w-md py-10">
        <div className="card-surface rounded-[2rem] p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--bg-soft-pink)] text-[var(--accent-burgundy)]">
            <MailCheck className="h-7 w-7" />
          </div>

          <h1 className="font-display mt-5 text-4xl font-semibold">
            Verify your university email
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            We sent a verification link to{" "}
            <span className="font-semibold text-[var(--text-primary)]">
              {firebaseUser?.email}
            </span>
            . Unverified accounts cannot view student profiles.
          </p>

          {notice && (
            <p className="mt-4 rounded-2xl bg-[var(--bg-lavender)]/70 px-4 py-3 text-xs font-medium text-[var(--accent-burgundy)]">
              {notice}
            </p>
          )}
          {error && (
            <p className="mt-4 rounded-2xl bg-red-500/10 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={checking}
              onClick={handleCheckVerified}
              className="romantic-gradient inline-flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${checking ? "animate-spin" : ""}`}
              />
              {checking ? "Checking..." : "I've Verified My Email"}
            </button>

            <button
              type="button"
              disabled={sending}
              onClick={handleResend}
              className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-lavender)]/35 disabled:opacity-50"
            >
              {sending ? "Sending..." : "Resend Verification Email"}
            </button>

            <button
              type="button"
              onClick={async () => {
                await logout();
                router.replace("/login");
              }}
              className="inline-flex items-center justify-center gap-1.5 pt-2 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent-burgundy)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out &amp; switch account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
