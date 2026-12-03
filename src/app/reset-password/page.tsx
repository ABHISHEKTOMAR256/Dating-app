"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  applyActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from "firebase/auth";
import { CheckCircle2, Lock } from "lucide-react";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";
import { useAuth } from "@/context/AuthContext";
import { getFirebaseAuth } from "@/lib/firebase/client";

function ResetPasswordContent() {
  const params = useSearchParams();
  const { configured } = useAuth();
  const oobCode = params.get("oobCode") || "";
  const mode = params.get("mode") || "resetPassword";

  const hasValidParams = Boolean(configured && oobCode);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [status, setStatus] = useState<"verifying" | "ready" | "done" | "error">(
    hasValidParams ? "verifying" : "error"
  );
  const [message, setMessage] = useState(
    hasValidParams
      ? ""
      : "Missing or invalid reset link. Request a fresh link from Forgot Password."
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hasValidParams) return;

    const auth = getFirebaseAuth();
    if (mode === "verifyEmail") {
      applyActionCode(auth, oobCode)
        .then(() => {
          setStatus("done");
          setMessage("Your university email has been verified! You can continue.");
        })
        .catch(() => {
          setStatus("error");
          setMessage("This verification link is invalid or has expired.");
        });
      return;
    }

    verifyPasswordResetCode(auth, oobCode)
      .then(() => setStatus("ready"))
      .catch(() => {
        setStatus("error");
        setMessage("This password reset link is invalid or has expired.");
      });
  }, [hasValidParams, oobCode, mode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setMessage("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPass) {
      setMessage("Passwords do not match.");
      return;
    }

    setLoading(true);
    setMessage("");
    try {
      const auth = getFirebaseAuth();
      await confirmPasswordReset(auth, oobCode, newPassword);
      setStatus("done");
      setMessage("Password updated successfully. You may now sign in.");
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : "Could not reset password."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="soft-wash flex min-h-screen flex-col px-4 py-6">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-end">
        <ThemeToggleButton />
      </div>

      <div className="mx-auto my-auto w-full max-w-md py-10">
        <div className="card-surface rounded-[2rem] p-8">
          <h1 className="font-display text-4xl font-semibold">
            {mode === "verifyEmail" ? "Email Verification" : "Set New Password"}
          </h1>

          {status === "verifying" && (
            <p className="mt-4 text-sm text-[var(--text-secondary)]">
              Validating your secure link...
            </p>
          )}

          {status === "ready" && (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 8 chars)"
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] py-3 pl-10 pr-4 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                />
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] py-3 pl-10 pr-4 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                />
              </div>

              {message && (
                <p className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
                  {message}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="romantic-gradient w-full rounded-2xl py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
              >
                {loading ? "Updating..." : "Update Password"}
              </button>
            </form>
          )}

          {status === "done" && (
            <div className="mt-6 rounded-2xl bg-[var(--bg-lavender)]/60 p-5 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-[var(--accent-burgundy)]" />
              <p className="mt-3 text-sm font-medium">{message}</p>
              <Link
                href="/login"
                className="romantic-gradient mt-4 inline-flex rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
              >
                Continue to Sign In
              </Link>
            </div>
          )}

          {status === "error" && (
            <div className="mt-5 space-y-4">
              <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-400">
                {message}
              </p>
              <Link
                href="/forgot-password"
                className="inline-flex rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold"
              >
                Request a new link
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)]">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--accent-rose)] border-t-[var(--accent-burgundy)]" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
