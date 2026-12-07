"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  type User,
} from "firebase/auth";
import { ArrowLeft, Calendar, Heart, Mail } from "lucide-react";
import { PasswordInput } from "@/components/PasswordInput";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";
import { useAuth } from "@/context/AuthContext";
import {
  getApprovedDomains,
  isAdult18Plus,
  isAnyEmailAllowed,
  isApprovedUniversityEmail,
} from "@/lib/campus-config";
import {
  consumePendingGoogleRedirect,
  formatFirebaseAuthError,
  startGoogleSignIn,
} from "@/lib/client/google-auth";
import { getFirebaseAuth } from "@/lib/firebase/client";

export default function RegisterPage() {
  const router = useRouter();
  const { syncSession, configured } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [dob, setDob] = useState("");
  const [agreedLegal, setAgreedLegal] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const domains = getApprovedDomains();
  const anyEmail = isAnyEmailAllowed();

  const validatePreSubmit = (targetEmail?: string) => {
    if (!agreedLegal) {
      return "Please agree to the Privacy Policy and Terms of Use.";
    }
    if (!dob || !isAdult18Plus(dob)) {
      return "You must be 18 years or older to register.";
    }
    if (targetEmail && !isApprovedUniversityEmail(targetEmail)) {
      return `Registration is restricted to approved university emails (${domains
        .map((d) => `@${d}`)
        .join(", ")}).`;
    }
    if (password && password.length < 8) {
      return "Password must be at least 8 characters.";
    }
    return null;
  };

  const completeGoogleRegister = useCallback(
    async (user: User, activeDob: string) => {
      const auth = getFirebaseAuth();
      const userEmail = (user.email || "").toLowerCase();

      if (!isApprovedUniversityEmail(userEmail)) {
        await signOut(auth);
        setError(
          `Only approved university Google accounts (${domains
            .map((d) => `@${d}`)
            .join(", ")}) are permitted.`
        );
        return;
      }

      const sess = await syncSession(activeDob);
      if (sess?.onboardingComplete) {
        router.replace("/discover");
      } else if (sess?.emailVerified || user.emailVerified) {
        router.replace("/onboarding");
      } else {
        router.replace("/verify-email");
      }
    },
    [domains, router, syncSession]
  );

  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    const auth = getFirebaseAuth();
    consumePendingGoogleRedirect(auth)
      .then(async (outcome) => {
        if (cancelled || !outcome) return;
        const activeDob = outcome.dob || "";
        if (!activeDob || !isAdult18Plus(activeDob)) {
          await signOut(auth).catch(() => {});
          if (!cancelled) {
            setError(
              "Please enter your date of birth confirming you are 18+ first."
            );
          }
          return;
        }
        setDob(activeDob);
        setAgreedLegal(true);
        setLoading(true);
        setError(null);
        try {
          await completeGoogleRegister(outcome.credential.user, activeDob);
        } catch (err) {
          if (!cancelled) {
            setError(formatFirebaseAuthError(err, "Google Sign-In failed."));
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(formatFirebaseAuthError(err, "Google Sign-In failed."));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [configured, completeGoogleRegister]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) {
      setError("Firebase is not configured. Check your .env.local file.");
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const validationErr = validatePreSubmit(cleanEmail);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const auth = getFirebaseAuth();
      const cred = await createUserWithEmailAndPassword(
        auth,
        cleanEmail,
        password
      );
      await sendEmailVerification(cred.user);
      await syncSession(dob);
      router.replace("/verify-email");
    } catch (err) {
      setError(
        formatFirebaseAuthError(err, "Could not complete registration.")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRegister = async () => {
    if (!configured) {
      setError("Firebase is not configured. Check your .env.local file.");
      return;
    }

    if (!agreedLegal) {
      setError("Please agree to the Privacy Policy and Terms of Use first.");
      return;
    }
    if (!dob || !isAdult18Plus(dob)) {
      setError("Please enter your date of birth confirming you are 18+ first.");
      return;
    }

    setLoading(true);
    setError(null);
    const auth = getFirebaseAuth();
    let redirected = false;
    try {
      const cred = await startGoogleSignIn(auth, { origin: "register", dob });
      if (!cred) {
        redirected = true;
        return;
      }
      await completeGoogleRegister(cred.user, dob);
    } catch (err) {
      setError(formatFirebaseAuthError(err, "Google Sign-In failed."));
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

      <div className="mx-auto my-auto w-full max-w-md py-8">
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
            {anyEmail ? "Create your account" : "Verify your campus"}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
            {anyEmail ? (
              "Join with any valid email address (18+ required)."
            ) : (
              <>
                Exclusive to verified university students aged 18+. Approved
                domains:{" "}
                <span className="font-semibold">
                  {domains.map((d) => `@${d}`).join(", ")}
                </span>
              </>
            )}
          </p>

          <form onSubmit={handleRegister} className="mt-6 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Date of Birth (18+ required, kept private)
              </label>
              <div className="relative">
                <Calendar className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
                <input
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] py-3 pl-10 pr-4 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                />
              </div>
            </div>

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
                    anyEmail
                      ? "you@example.com"
                      : `yourname@${domains[0] || "lpu.in"}`
                  }
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] py-3 pl-10 pr-4 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Password (min 8 characters)
              </label>
              <PasswordInput
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={agreedLegal}
                onChange={(e) => setAgreedLegal(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[var(--accent-burgundy)]"
              />
              <span>
                I confirm I am a current university student aged 18+ and agree
                to the{" "}
                <Link
                  href="/legal/privacy"
                  className="font-semibold text-[var(--accent-burgundy)] underline"
                >
                  Privacy Policy
                </Link>{" "}
                and{" "}
                <Link
                  href="/legal/terms"
                  className="font-semibold text-[var(--accent-burgundy)] underline"
                >
                  Terms of Use
                </Link>
                .
              </span>
            </label>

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
              {loading ? "Creating account..." : "Create Account"}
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
            onClick={handleGoogleRegister}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-3 text-sm font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-lavender)]/35 disabled:opacity-50"
          >
            Sign up with Google
          </button>

          <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
            Already registered?{" "}
            <Link
              href="/login"
              className="font-semibold text-[var(--accent-burgundy)] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
