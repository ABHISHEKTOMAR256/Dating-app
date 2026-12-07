"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import { ArrowLeft, Heart, Mail } from "lucide-react";
import { PasswordInput } from "@/components/PasswordInput";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";
import { useAuth } from "@/context/AuthContext";
import {
  getApprovedDomains,
  isAnyEmailAllowed,
  isApprovedUniversityEmail,
} from "@/lib/campus-config";
import {
  consumePendingGoogleRedirect,
  formatFirebaseAuthError,
  startGoogleSignIn,
} from "@/lib/client/google-auth";
import { getFirebaseAuth } from "@/lib/firebase/client";

export default function LoginPage() {
  const router = useRouter();
  const { syncSession, configured } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const routeAfterSession = useCallback(
    (emailVerified: boolean, onboardingComplete: boolean) => {
      if (!emailVerified) {
        router.replace("/verify-email");
      } else if (!onboardingComplete) {
        router.replace("/onboarding");
      } else {
        router.replace("/discover");
      }
    },
    [router]
  );

  const completeGoogleUser = useCallback(
    async (user: User) => {
      const auth = getFirebaseAuth();
      const userEmail = (user.email || "").toLowerCase();

      if (!isApprovedUniversityEmail(userEmail)) {
        await signOut(auth);
        setError(
          `Only approved university Google accounts (${getApprovedDomains()
            .map((d) => `@${d}`)
            .join(", ")}) are allowed.`
        );
        return;
      }

      const sess = await syncSession();
      routeAfterSession(
        Boolean(sess?.emailVerified || user.emailVerified),
        Boolean(sess?.onboardingComplete)
      );
    },
    [routeAfterSession, syncSession]
  );

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    const auth = getFirebaseAuth();
    consumePendingGoogleRedirect(auth)
      .then(async (outcome) => {
        if (cancelled || !outcome) return;
        setLoading(true);
        setError(null);
        try {
          await completeGoogleUser(outcome.credential.user);
        } catch (err) {
          if (!cancelled) {
            setError(
              formatFirebaseAuthError(err, "Google Sign-In could not complete.")
            );
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            formatFirebaseAuthError(err, "Google Sign-In could not complete.")
          );
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [configured, completeGoogleUser]);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) {
      setError("Firebase is not configured. Check your .env.local file.");
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!isApprovedUniversityEmail(cleanEmail)) {
      setError(
        `Please sign in with an approved university email (${getApprovedDomains()
          .map((d) => `@${d}`)
          .join(", ")}).`
      );
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const auth = getFirebaseAuth();
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const sess = await syncSession();
      routeAfterSession(
        Boolean(sess?.emailVerified || cred.user.emailVerified),
        Boolean(sess?.onboardingComplete)
      );
    } catch (err) {
      setError(
        formatFirebaseAuthError(err, "Invalid university email or password.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!configured) {
      setError("Firebase is not configured. Check your .env.local file.");
      return;
    }

    setLoading(true);
    setError(null);
    const auth = getFirebaseAuth();
    let redirected = false;
    try {
      const cred = await startGoogleSignIn(auth, { origin: "login" });
      if (!cred) {
        redirected = true;
        return;
      }
      await completeGoogleUser(cred.user);
    } catch (err) {
      setError(
        formatFirebaseAuthError(err, "Google Sign-In could not complete.")
      );
    } finally {
      if (!redirected) {
        setLoading(false);
      }
    }
  };

  return (
    <div className="soft-wash flex min-h-screen flex-col px-4 py-6">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
        <ThemeToggleButton />
      </div>

      <div className="mx-auto my-auto w-full max-w-md py-10">
        <div className="card-surface rounded-[2rem] p-7 sm:p-9">
          <div className="flex items-center gap-2.5">
            <div className="romantic-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white">
              <Heart className="h-4 w-4 fill-current" />
            </div>
            <span className="font-display text-2xl font-semibold">
              VelvetCampus
            </span>
          </div>

          <h1 className="font-display mt-5 text-4xl font-semibold">
            Welcome back
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {isAnyEmailAllowed()
              ? "Sign in to your account."
              : "Sign in with your verified university account."}
          </p>

          <form onSubmit={handleEmailLogin} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    isAnyEmailAllowed()
                      ? "you@example.com"
                      : `student@${getApprovedDomains()[0] || "lpu.in"}`
                  }
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] py-3 pl-10 pr-4 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-[var(--accent-burgundy)] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </div>

            {error && (
              <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="romantic-gradient w-full rounded-2xl py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              or
            </span>
            <div className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-lavender)]/35 disabled:opacity-50"
          >
            Continue with Google
          </button>

          <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
            New to campus?{" "}
            <Link
              href="/register"
              className="font-semibold text-[var(--accent-burgundy)] hover:underline"
            >
              Create a verified student account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
