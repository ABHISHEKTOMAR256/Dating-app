"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
} from "firebase/auth";
import {
  consumePendingDeleteReauth,
  formatFirebaseAuthError,
  reauthenticateGoogleUser,
} from "@/lib/client/google-auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import {
  Ban,
  Bell,
  Check,
  Crown,
  EyeOff,
  LogOut,
  Monitor,
  Moon,
  PauseCircle,
  PlayCircle,
  Receipt,
  ShieldCheck,
  Sun,
  Trash2,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PasswordInput } from "@/components/PasswordInput";
import { useAuth, type SessionState } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { DATING_PREFERENCE_IDENTITIES } from "@/lib/constants";
import type {
  MapThemeMode,
  PaymentRecord,
  ProfileBoostRecord,
  ThemeMode,
} from "@/lib/types";

interface BlockedItem {
  uid: string;
  firstName: string;
  age: number | null;
}

function SettingsContent({ session }: { session: SessionState }) {
  const router = useRouter();
  const { firebaseUser, apiFetch, syncSession, logout } = useAuth();
  const { themeMode, setThemeMode, mapTheme, setMapTheme } = useTheme();

  // Preferences & Privacy
  const [openToAllGenders, setOpenToAllGenders] = useState(
    Boolean(session.preferences?.openToAllGenders ?? true)
  );
  const [interestedInGenders, setInterestedInGenders] = useState<string[]>(
    session.preferences?.interestedInGenders || []
  );
  const [minAge, setMinAge] = useState(session.preferences?.ageRange?.min || 18);
  const [maxAge, setMaxAge] = useState(session.preferences?.ageRange?.max || 28);
  const [incognitoMode, setIncognitoMode] = useState(
    Boolean(session.preferences?.incognitoMode)
  );
  const [allowMessageRequests, setAllowMessageRequests] = useState(
    session.preferences?.allowMessageRequests !== false
  );
  const [showReadReceipts, setShowReadReceipts] = useState(
    session.preferences?.showReadReceipts !== false
  );
  const [showActivityStatus, setShowActivityStatus] = useState(
    session.preferences?.showActivityStatus !== false
  );
  const [memeNotificationsEnabled, setMemeNotificationsEnabled] = useState(
    session.preferences?.memeNotificationsEnabled !== false
  );
  const [lockScreenPersonalizedPreview, setLockScreenPersonalizedPreview] =
    useState(Boolean(session.preferences?.lockScreenPersonalizedPreview));
  const [paused, setPaused] = useState(Boolean(session.profile?.paused));

  // Subscription & Boosts
  const [subDetails, setSubDetails] = useState<{
    receipts: PaymentRecord[];
    sandboxMode: boolean;
  }>({ receipts: [], sandboxMode: true });
  const [autopayConsent, setAutopayConsent] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"upi_autopay" | "card">(
    "upi_autopay"
  );
  const [paying, setPaying] = useState(false);

  const [boostData, setBoostData] = useState<{
    activeBoost: ProfileBoostRecord | null;
    history: ProfileBoostRecord[];
    remainingBoosts: number;
    durationMinutes: number;
  } | null>(null);
  const [boosting, setBoosting] = useState(false);

  const [blocked, setBlocked] = useState<BlockedItem[]>([]);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [togglingPause, setTogglingPause] = useState(false);

  // Permanent Deletion with recent auth check
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [reauthPassword, setReauthPassword] = useState("");
  const [deleteFinalConfirm, setDeleteFinalConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    consumePendingDeleteReauth(getFirebaseAuth())
      .then((refreshed) => {
        if (!cancelled && refreshed) {
          setDeleteModalOpen(true);
          setNotice(
            "Google re-authentication completed. Confirm permanent deletion below to finish."
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!session.onboardingComplete) return;
    let cancelled = false;
    Promise.all([
      apiFetch("/api/blocks").then((r) => r.json()),
      apiFetch("/api/subscription").then((r) => r.json()),
      apiFetch("/api/boosts").then((r) => r.json()),
    ])
      .then(([bData, sData, boostRes]) => {
        if (cancelled) return;
        if (bData?.blocked) setBlocked(bData.blocked);
        if (sData) {
          setSubDetails({
            receipts: sData.receipts || [],
            sandboxMode: Boolean(sData.sandboxMode),
          });
        }
        if (boostRes) setBoostData(boostRes);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [session.onboardingComplete, apiFetch]);

  const sub = session.subscriptionSummary;

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiFetch("/api/preferences", {
        method: "PUT",
        body: JSON.stringify({
          openToAllGenders,
          interestedInGenders: openToAllGenders ? [] : interestedInGenders,
          ageRange: { min: minAge, max: maxAge },
          incognitoMode,
          allowMessageRequests,
          showReadReceipts,
          showActivityStatus,
          memeNotificationsEnabled,
          lockScreenPersonalizedPreview,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save preferences.");
      await syncSession();
      setNotice("Preferences & privacy settings saved.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSubscribe = async () => {
    setError(null);
    setNotice(null);
    if (!autopayConsent) {
      setError(
        "Please check the explicit authorization box before initiating recurring UPI AutoPay or card billing."
      );
      return;
    }

    setPaying(true);
    try {
      const res = await apiFetch("/api/subscription", {
        method: "POST",
        body: JSON.stringify({
          autopayAuthorized: true,
          paymentMethod,
        }),
      });
      const order = await res.json();
      if (!res.ok) throw new Error(order.error || "Checkout failed.");

      if (order.sandboxMode) {
        const verifyRes = await apiFetch("/api/subscription", {
          method: "PUT",
          body: JSON.stringify({
            orderId: order.orderId,
            paymentMethod,
            sandboxConfirm: true,
          }),
        });
        if (!verifyRes.ok) throw new Error("Sandbox verification failed.");
        await syncSession();
        const refreshed = await apiFetch("/api/subscription").then((r) =>
          r.json()
        );
        setSubDetails({
          receipts: refreshed.receipts || [],
          sandboxMode: Boolean(refreshed.sandboxMode),
        });
        setNotice("Sandbox subscription activated! Receipt added below.");
      } else {
        setNotice(
          `Razorpay Order ${order.orderId} created (₹${order.amountInr}). Complete checkout via Razorpay modal.`
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed.");
    } finally {
      setPaying(false);
    }
  };

  const handleCancelSubscription = async () => {
    const res = await apiFetch("/api/subscription", { method: "DELETE" });
    if (res.ok) {
      await syncSession();
      setNotice("Auto-renewal cancelled. Access remains until period end.");
    }
  };

  const handleBoost = async () => {
    setBoosting(true);
    setError(null);
    try {
      const res = await apiFetch("/api/boosts", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start boost.");
      const updated = await apiFetch("/api/boosts").then((r) => r.json());
      setBoostData(updated);
      setNotice("Profile Promotion activated!");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Boost failed.");
    } finally {
      setBoosting(false);
    }
  };

  const handleTogglePause = async () => {
    if (!session.profile) return;
    setTogglingPause(true);
    setNotice(null);
    const nextPaused = !paused;
    try {
      const p = session.profile;
      const res = await apiFetch("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          firstName: p.firstName,
          course: p.course,
          academicYear: p.academicYear,
          genderIdentity: p.genderIdentity,
          genderSelfDescribe: p.genderSelfDescribe,
          sexualOrientation: p.sexualOrientation,
          pronouns: p.pronouns,
          showGenderIdentity: p.showGenderIdentity,
          showSexualOrientation: p.showSexualOrientation,
          showPronouns: p.showPronouns,
          relationshipIntention: p.relationshipIntention,
          interests: p.interests,
          bio: p.bio,
          photos: p.photos,
          prompts: p.prompts,
          paused: nextPaused,
        }),
      });
      if (res.ok) {
        setPaused(nextPaused);
        await syncSession();
        setNotice(
          nextPaused
            ? "Profile paused and hidden from Discover."
            : "Profile active in Discover again."
        );
      }
    } finally {
      setTogglingPause(false);
    }
  };

  const handleUnblock = async (targetUid: string) => {
    await apiFetch(`/api/blocks?targetUid=${encodeURIComponent(targetUid)}`, {
      method: "DELETE",
    });
    setBlocked((prev) => prev.filter((b) => b.uid !== targetUid));
  };

  const handlePermanentDelete = async () => {
    if (!firebaseUser || !deleteFinalConfirm) return;
    setDeleting(true);
    setError(null);
    let redirected = false;
    try {
      const usesPassword = firebaseUser.providerData.some(
        (p) => p.providerId === "password"
      );
      if (usesPassword) {
        if (!reauthPassword) {
          throw new Error(
            "Enter your current password to verify recent authentication."
          );
        }
        const cred = EmailAuthProvider.credential(
          firebaseUser.email || "",
          reauthPassword
        );
        await reauthenticateWithCredential(firebaseUser, cred);
      } else {
        const completed = await reauthenticateGoogleUser(firebaseUser);
        if (!completed) {
          redirected = true;
          return;
        }
      }

      const res = await apiFetch("/api/account", { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "Could not delete account.");
      }
      await logout();
      router.replace("/");
    } catch (e) {
      setError(
        formatFirebaseAuthError(
          e,
          "Re-authentication failed. Please sign in again and retry."
        )
      );
    } finally {
      if (!redirected) {
        setDeleting(false);
      }
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
            Account, Premium &amp; Safety
          </p>
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">
            Settings &amp; Privacy
          </h1>
        </div>
        <div className="flex gap-2">
          <Link
            href="/profile"
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold"
          >
            Edit Profile
          </Link>
          <Link
            href="/verification"
            className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-lavender)] px-4 py-2 text-xs font-semibold text-[var(--accent-burgundy)]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Verification
          </Link>
        </div>
      </div>

      {notice && (
        <div className="rounded-2xl bg-[var(--bg-lavender)] px-4 py-3 text-xs font-semibold text-[var(--accent-burgundy)]">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-2xl bg-red-500/10 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {/* 1. Subscription & Razorpay (3 Months Free Trial -> ₹99/month) */}
      <section className="card-surface space-y-4 rounded-[2rem] p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-soft-pink)] px-3 py-1 text-xs font-semibold text-[var(--accent-burgundy)]">
              <Crown className="h-3.5 w-3.5" />
              Campus Premium · ₹{sub?.config.monthlyPriceInr ?? 99}/month
            </div>
            <h2 className="font-display mt-2 text-2xl font-semibold">
              {sub?.inTrial
                ? `3-Month Free Trial (${sub.trialDaysRemaining} days left)`
                : sub?.isPremium
                ? "Premium Subscription Active"
                : "Trial Ended — Basic Free Tier"}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {sub?.subscription.nextBillingDate
                ? `Trial/Period ends: ${sub.subscription.nextBillingDate.slice(0, 10)}`
                : "Includes Likes You, Profile Promotion, Incognito Mode, Super Likes & Undo Skip."}
            </p>
          </div>
          {subDetails.sandboxMode && (
            <span className="rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
              Razorpay Sandbox
            </span>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPaymentMethod("upi_autopay")}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                paymentMethod === "upi_autopay"
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "border border-[var(--border-subtle)]"
              }`}
            >
              UPI AutoPay
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod("card")}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold ${
                paymentMethod === "card"
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "border border-[var(--border-subtle)]"
              }`}
            >
              Debit / Credit Card
            </button>
          </div>

          <label className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={autopayConsent}
              onChange={(e) => setAutopayConsent(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[var(--accent-burgundy)]"
            />
            <span>
              I explicitly authorize ₹{sub?.config.monthlyPriceInr ?? 99}/month
              recurring billing after my free trial via Razorpay (cancel
              anytime).
            </span>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={paying}
              onClick={handleSubscribe}
              className="romantic-gradient rounded-2xl px-5 py-2.5 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
            >
              {paying
                ? "Processing..."
                : `Subscribe ₹${sub?.config.monthlyPriceInr ?? 99}/month`}
            </button>
            {sub?.subscription.status === "active" && (
              <button
                type="button"
                onClick={handleCancelSubscription}
                className="rounded-2xl border border-[var(--border-subtle)] px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)]"
              >
                Cancel Auto-Renewal
              </button>
            )}
          </div>
        </div>

        {subDetails.receipts.length > 0 && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Receipt className="h-3.5 w-3.5" />
              Payment Receipts
            </p>
            {subDetails.receipts.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs"
              >
                <span>
                  {r.receiptNumber} · ₹{r.amountInr} ({r.method})
                </span>
                <span className="font-semibold uppercase text-[var(--accent-burgundy)]">
                  {r.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Promote Profile */}
      <section className="card-surface space-y-3 rounded-[2rem] p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold">
              Promote My Profile
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {boostData?.durationMinutes ?? 45}-minute priority placement in
              eligible campus discovery ({boostData?.remainingBoosts ?? 0}{" "}
              remaining). Never bypasses mutual preferences or blocks.
            </p>
          </div>
          <button
            type="button"
            disabled={boosting}
            onClick={handleBoost}
            className="romantic-gradient inline-flex items-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
          >
            <Zap className="h-4 w-4" />
            {boosting ? "Boosting..." : "Promote"}
          </button>
        </div>

        {boostData?.history && boostData.history.length > 0 && (
          <div className="space-y-1.5 pt-2">
            {boostData.history.slice(0, 3).map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2 text-xs"
              >
                <span>
                  {b.active ? "Active Boost" : "Completed Boost"} ·{" "}
                  {b.impressions} impressions · {b.likesGenerated} likes
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
                  {new Date(b.startedAt).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Incognito Mode, Notifications & Privacy */}
      <section className="card-surface space-y-4 rounded-[2rem] p-6">
        <div className="flex items-center gap-2">
          <EyeOff className="h-4 w-4 text-[var(--accent-burgundy)]" />
          <h2 className="font-display text-2xl font-semibold">
            Incognito, Messaging &amp; Notifications
          </h2>
        </div>

        <div className="space-y-2.5 text-xs text-[var(--text-secondary)]">
          <label className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
            <span>
              <strong className="block text-[var(--text-primary)]">
                Incognito Mode (Premium)
              </strong>
              Hide profile from discovery &amp; communicate using alias in
              General tab
            </span>
            <input
              type="checkbox"
              checked={incognitoMode}
              onChange={(e) => setIncognitoMode(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-burgundy)]"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
            <span>
              <strong className="block text-[var(--text-primary)]">
                Allow Message Requests
              </strong>
              Receive 1 text-only intro message in Requests tab
            </span>
            <input
              type="checkbox"
              checked={allowMessageRequests}
              onChange={(e) => setAllowMessageRequests(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-burgundy)]"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
            <span>
              <strong className="block text-[var(--text-primary)]">
                Read Receipts &amp; Activity Status
              </strong>
              Show when messages are read and recent online presence
            </span>
            <input
              type="checkbox"
              checked={showReadReceipts && showActivityStatus}
              onChange={(e) => {
                setShowReadReceipts(e.target.checked);
                setShowActivityStatus(e.target.checked);
              }}
              className="h-4 w-4 accent-[var(--accent-burgundy)]"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
            <span className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-[var(--accent-burgundy)]" />
              <span>
                <strong className="block text-[var(--text-primary)]">
                  Meme Match Notifications
                </strong>
                Receive fun meme headlines when you mutually match
              </span>
            </span>
            <input
              type="checkbox"
              checked={memeNotificationsEnabled}
              onChange={(e) => setMemeNotificationsEnabled(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-burgundy)]"
            />
          </label>

          <label className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3.5">
            <span>
              <strong className="block text-[var(--text-primary)]">
                Personalized Notification Previews
              </strong>
              Off by default (neutral lock-screen previews when disabled)
            </span>
            <input
              type="checkbox"
              checked={lockScreenPersonalizedPreview}
              onChange={(e) =>
                setLockScreenPersonalizedPreview(e.target.checked)
              }
              className="h-4 w-4 accent-[var(--accent-burgundy)]"
            />
          </label>
        </div>

        {/* Dating Prefs quick edit */}
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Private Dating Preferences
          </p>
          <button
            type="button"
            onClick={() => {
              setOpenToAllGenders(true);
              setInterestedInGenders([]);
            }}
            className={`w-full rounded-2xl border px-4 py-2 text-left text-xs font-semibold ${
              openToAllGenders
                ? "border-[var(--accent-burgundy)] bg-[var(--bg-soft-pink)]/60 text-[var(--accent-burgundy)]"
                : "border-[var(--border-subtle)]"
            }`}
          >
            Everyone (All Genders)
          </button>
          <div className="flex flex-wrap gap-1.5">
            {DATING_PREFERENCE_IDENTITIES.map((g) => {
              const selected =
                !openToAllGenders && interestedInGenders.includes(g);
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setOpenToAllGenders(false);
                    setInterestedInGenders((prev) =>
                      prev.includes(g)
                        ? prev.filter((x) => x !== g)
                        : [...prev, g]
                    );
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    selected
                      ? "bg-[var(--accent-burgundy)] text-white"
                      : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  {g}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min={18}
              max={60}
              value={minAge}
              onChange={(e) =>
                setMinAge(Math.max(18, Number(e.target.value) || 18))
              }
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={minAge}
              max={65}
              value={maxAge}
              onChange={(e) =>
                setMaxAge(Math.max(minAge, Number(e.target.value) || minAge))
              }
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={savingPrefs}
          onClick={handleSavePreferences}
          className="romantic-gradient inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
        >
          <Check className="h-4 w-4" />
          {savingPrefs ? "Saving..." : "Save Privacy & Preferences"}
        </button>
      </section>

      {/* 4. Theme Settings */}
      <section className="card-surface space-y-4 rounded-[2rem] p-6">
        <h2 className="font-display text-2xl font-semibold">
          Website &amp; Campus Map Theme
        </h2>
        <div className="grid grid-cols-3 gap-2.5">
          {(
            [
              { id: "light", label: "Light", icon: Sun },
              { id: "dark", label: "Dark", icon: Moon },
              { id: "system", label: "System", icon: Monitor },
            ] as { id: ThemeMode; label: string; icon: typeof Sun }[]
          ).map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setThemeMode(opt.id)}
                className={`flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-semibold ${
                  themeMode === opt.id
                    ? "border-[var(--accent-burgundy)] bg-[var(--accent-burgundy)] text-white"
                    : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {opt.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {(
            [
              { id: "light", label: "Light Map Style" },
              { id: "dark", label: "Dark Map Style" },
            ] as { id: MapThemeMode; label: string }[]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setMapTheme(opt.id)}
              className={`rounded-2xl border px-3 py-2.5 text-xs font-semibold ${
                mapTheme === opt.id
                  ? "border-[var(--accent-burgundy)] bg-[var(--bg-soft-pink)]/70 text-[var(--accent-burgundy)]"
                  : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {/* 5. Pause Visibility & Blocked Accounts */}
      <section className="card-surface flex items-center justify-between gap-4 rounded-[2rem] p-6">
        <div>
          <h2 className="font-display text-2xl font-semibold">
            {paused ? "Profile Paused" : "Profile Active"}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Hides you from Discover without deleting matches or chats.
          </p>
        </div>
        <button
          type="button"
          disabled={togglingPause}
          onClick={handleTogglePause}
          className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] px-4 py-2.5 text-xs font-semibold"
        >
          {paused ? (
            <>
              <PlayCircle className="h-4 w-4 text-emerald-500" />
              Resume
            </>
          ) : (
            <>
              <PauseCircle className="h-4 w-4 text-[var(--accent-burgundy)]" />
              Pause
            </>
          )}
        </button>
      </section>

      <section className="card-surface space-y-3 rounded-[2rem] p-6">
        <div className="flex items-center gap-2">
          <Ban className="h-4 w-4 text-[var(--accent-burgundy)]" />
          <h2 className="font-display text-2xl font-semibold">
            Blocked Accounts
          </h2>
        </div>
        {blocked.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            No blocked accounts.
          </p>
        ) : (
          blocked.map((b) => (
            <div
              key={b.uid}
              className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] px-4 py-2.5 text-sm"
            >
              <span>
                {b.firstName}
                {b.age ? `, ${b.age}` : ""}
              </span>
              <button
                type="button"
                onClick={() => handleUnblock(b.uid)}
                className="text-xs font-semibold text-[var(--accent-burgundy)]"
              >
                Unblock
              </button>
            </div>
          ))
        )}
      </section>

      {/* 6. Logout & Permanent Account Deletion */}
      <section className="card-surface space-y-4 rounded-[2rem] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={async () => {
              await logout();
              router.replace("/login");
            }}
            className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] px-5 py-3 text-xs font-semibold"
          >
            <LogOut className="h-4 w-4" />
            Log Out
          </button>

          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-3 text-xs font-semibold text-red-600 dark:text-red-400"
          >
            <Trash2 className="h-4 w-4" />
            Delete Account Permanently
          </button>
        </div>

        {deleteModalOpen && (
          <div className="space-y-3 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-xs">
            <p className="font-semibold text-red-600 dark:text-red-400">
              Permanent Account Deletion Disclosure
            </p>
            <p className="leading-relaxed text-[var(--text-secondary)]">
              Deleting your account immediately hides you from discovery,
              cancels any active subscription, deletes your Firebase Auth
              account, profile, photos, voice notes, verification files,
              preferences, and personal likes, and anonymizes your identifier
              in shared message records. Limited anonymized payment receipts
              and safety audit logs may be retained as required for legal and
              anti-abuse compliance.
            </p>

            {firebaseUser?.providerData.some(
              (p) => p.providerId === "password"
            ) && (
              <PasswordInput
                showLeadingLock={false}
                value={reauthPassword}
                onChange={(e) => setReauthPassword(e.target.value)}
                placeholder="Confirm your password (recent authentication required)"
                inputClassName="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-3 pr-10 text-xs focus:border-[var(--accent-burgundy)] focus:outline-none"
              />
            )}

            <label className="flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={deleteFinalConfirm}
                onChange={(e) => setDeleteFinalConfirm(e.target.checked)}
                className="h-4 w-4 accent-red-600"
              />
              I understand this action is permanent and cannot be undone.
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={deleting || !deleteFinalConfirm}
                onClick={handlePermanentDelete}
                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {deleting ? "Deleting Everything..." : "Confirm Permanent Delete"}
              </button>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <div className="flex gap-4 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-muted)]">
          <Link href="/legal/privacy" className="hover:underline">
            Privacy Policy
          </Link>
          <Link href="/legal/terms" className="hover:underline">
            Terms of Use
          </Link>
        </div>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  const { session } = useAuth();
  return (
    <AppShell>
      {session && <SettingsContent key={session.uid} session={session} />}
    </AppShell>
  );
}
