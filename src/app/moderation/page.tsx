"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Crown,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { CAMPUS_PLACE_CATEGORIES } from "@/lib/constants";
import type { CampusPlace, CampusPlaceCategory } from "@/lib/types";

interface ModerationReport {
  id: string;
  reporterUid: string;
  reportedUid: string;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
  reportedName: string;
  reportedCourse: string;
  reportedSuspended: boolean;
}

interface PendingVerification {
  uid: string;
  firstName: string;
  course: string;
  status: string;
  method: string;
  challengesCompleted: string[];
}

export default function ModerationPage() {
  const { session, apiFetch } = useAuth();
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [verifications, setVerifications] = useState<PendingVerification[]>([]);
  const [subConfig, setSubConfig] = useState({
    monthlyPriceInr: 99,
    trialMonths: 3,
    monthlyBoostAllowance: 3,
    monthlySuperLikeAllowance: 10,
    boostDurationMinutes: 45,
    premiumFeaturesEnabled: true,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [placeName, setPlaceName] = useState("");
  const [placeCategory, setPlaceCategory] =
    useState<CampusPlaceCategory>("cafe");
  const [placeLandmark, setPlaceLandmark] = useState("");
  const [placeDesc, setPlaceDesc] = useState("");
  const [placeLat, setPlaceLat] = useState("31.2554");
  const [placeLng, setPlaceLng] = useState("75.7049");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch("/api/moderation");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Access denied.");
      setReports(data.reports || []);
      setPlaces(data.places || []);
      setVerifications(data.verifications || []);
      if (data.subscriptionConfig) setSubConfig(data.subscriptionConfig);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Moderator access is required to view this page."
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    if (!session?.isAdmin) return;
    let cancelled = false;
    apiFetch("/api/moderation")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Access denied.");
        if (cancelled) return;
        setReports(data.reports || []);
        setPlaces(data.places || []);
        setVerifications(data.verifications || []);
        if (data.subscriptionConfig) setSubConfig(data.subscriptionConfig);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Moderator access is required to view this page."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.isAdmin, apiFetch]);

  const accessDenied = Boolean(session && !session.isAdmin);
  const effectiveLoading = accessDenied ? false : loading;
  const effectiveError = accessDenied
    ? "Restricted: Campus moderator privileges are required."
    : error;

  const runAction = async (payload: Record<string, unknown>, msg?: string) => {
    const res = await apiFetch("/api/moderation", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      if (msg) setNotice(msg);
      await loadData();
    }
  };

  const handleAddPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(
      {
        action: "upsert_place",
        place: {
          name: placeName,
          category: placeCategory,
          landmark: placeLandmark,
          description: placeDesc,
          lat: Number(placeLat),
          lng: Number(placeLng),
        },
      },
      "Campus place added."
    );
    setPlaceName("");
    setPlaceLandmark("");
    setPlaceDesc("");
  };

  return (
    <AppShell requireOnboarding={false}>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-[var(--bg-soft-pink)] p-3 text-[var(--accent-burgundy)]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
              Restricted Access
            </p>
            <h1 className="font-display text-3xl font-semibold">
              Campus Safety, Verification &amp; Plan Admin
            </h1>
          </div>
        </div>

        {notice && (
          <div className="rounded-2xl bg-[var(--bg-lavender)] px-4 py-3 text-xs font-semibold text-[var(--accent-burgundy)]">
            {notice}
          </div>
        )}

        {effectiveLoading ? (
          <p className="text-sm text-[var(--text-secondary)]">
            Loading moderation queue...
          </p>
        ) : effectiveError ? (
          <div className="card-surface rounded-3xl p-8 text-center">
            <p className="text-sm font-medium text-red-600 dark:text-red-400">
              {effectiveError}
            </p>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Reports Queue */}
            <section className="card-surface space-y-4 rounded-[2rem] p-6">
              <h2 className="font-display text-2xl font-semibold">
                Safety Reports ({reports.length})
              </h2>
              {reports.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No reports in queue.
                </p>
              ) : (
                <div className="space-y-3">
                  {reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {rep.reportedName}{" "}
                          <span className="text-xs font-normal text-[var(--text-muted)]">
                            ({rep.reportedCourse || "Student"})
                          </span>
                        </span>
                        <span className="rounded-full bg-[var(--bg-lavender)] px-2.5 py-0.5 text-[10px] font-semibold uppercase">
                          {rep.status}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-[var(--accent-burgundy)]">
                        {rep.reason}
                      </p>
                      {rep.details && (
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {rep.details}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {rep.reportedSuspended ? (
                          <button
                            type="button"
                            onClick={() =>
                              runAction({
                                action: "unsuspend_user",
                                targetUid: rep.reportedUid,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-600"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            Unsuspend
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              runAction({
                                action: "suspend_user",
                                targetUid: rep.reportedUid,
                                reportId: rep.id,
                                reason: rep.reason,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            <UserX className="h-3.5 w-3.5" />
                            Suspend Account
                          </button>
                        )}
                        {rep.status === "open" && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction({
                                action: "dismiss_report",
                                reportId: rep.id,
                              })
                            }
                            className="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)]"
                          >
                            Dismiss
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Verification Reviews */}
            <section className="card-surface space-y-4 rounded-[2rem] p-6">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-burgundy)]" />
                <h2 className="font-display text-2xl font-semibold">
                  Pending Video Verifications ({verifications.length})
                </h2>
              </div>
              {verifications.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No pending verification reviews.
                </p>
              ) : (
                <div className="space-y-3">
                  {verifications.map((v) => (
                    <div
                      key={v.uid}
                      className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 text-xs"
                    >
                      <p className="font-semibold">
                        {v.firstName} · {v.course}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Method: {v.method} · Status: {v.status}
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              {
                                action: "approve_verification",
                                targetUid: v.uid,
                              },
                              "Verification approved & temporary media cleared."
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              {
                                action: "reject_verification",
                                targetUid: v.uid,
                              },
                              "Verification rejected & temporary media cleared."
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 px-3 py-1.5 font-semibold text-red-600"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Subscription Config */}
            <section className="card-surface space-y-3 rounded-[2rem] p-6">
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-[var(--accent-burgundy)]" />
                <h2 className="font-display text-2xl font-semibold">
                  Subscription &amp; Boost Config
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span>Monthly Price (₹)</span>
                  <input
                    type="number"
                    value={subConfig.monthlyPriceInr}
                    onChange={(e) =>
                      setSubConfig({
                        ...subConfig,
                        monthlyPriceInr: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span>Free Trial (Months)</span>
                  <input
                    type="number"
                    value={subConfig.trialMonths}
                    onChange={(e) =>
                      setSubConfig({
                        ...subConfig,
                        trialMonths: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span>Boost Allowance / Mo</span>
                  <input
                    type="number"
                    value={subConfig.monthlyBoostAllowance}
                    onChange={(e) =>
                      setSubConfig({
                        ...subConfig,
                        monthlyBoostAllowance: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2"
                  />
                </label>
                <label className="space-y-1">
                  <span>Boost Duration (Min)</span>
                  <input
                    type="number"
                    value={subConfig.boostDurationMinutes}
                    onChange={(e) =>
                      setSubConfig({
                        ...subConfig,
                        boostDurationMinutes: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2"
                  />
                </label>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={subConfig.premiumFeaturesEnabled}
                  onChange={(e) =>
                    setSubConfig({
                      ...subConfig,
                      premiumFeaturesEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[var(--accent-burgundy)]"
                />
                Enforce Premium Feature Gating After Free Trial
              </label>
              <button
                type="button"
                onClick={() =>
                  runAction(
                    {
                      action: "update_subscription_config",
                      subscriptionConfig: subConfig,
                    },
                    "Subscription config saved."
                  )
                }
                className="romantic-gradient w-full rounded-xl py-2.5 text-xs font-semibold text-white"
              >
                Save Pricing &amp; Allowances
              </button>
            </section>

            {/* Curated Campus Places Manager */}
            <section className="card-surface space-y-4 rounded-[2rem] p-6">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[var(--accent-burgundy)]" />
                <h2 className="font-display text-2xl font-semibold">
                  Curated Campus Locations
                </h2>
              </div>

              <form onSubmit={handleAddPlace} className="space-y-3">
                <input
                  type="text"
                  required
                  value={placeName}
                  onChange={(e) => setPlaceName(e.target.value)}
                  placeholder="Public spot name (e.g. UniMall Café)"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={placeCategory}
                    onChange={(e) =>
                      setPlaceCategory(e.target.value as CampusPlaceCategory)
                    }
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs"
                  >
                    {CAMPUS_PLACE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={placeLandmark}
                    onChange={(e) => setPlaceLandmark(e.target.value)}
                    placeholder="Public landmark"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={placeDesc}
                  onChange={(e) => setPlaceDesc(e.target.value)}
                  placeholder="Short public description..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="any"
                    required
                    value={placeLat}
                    onChange={(e) => setPlaceLat(e.target.value)}
                    placeholder="Latitude"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs"
                  />
                  <input
                    type="number"
                    step="any"
                    required
                    value={placeLng}
                    onChange={(e) => setPlaceLng(e.target.value)}
                    placeholder="Longitude"
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="romantic-gradient w-full rounded-xl py-2.5 text-xs font-semibold text-white"
                >
                  Add Public Campus Location
                </button>
              </form>

              <div className="max-h-56 space-y-2 overflow-y-auto pt-2">
                {places.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="truncate text-[10px] text-[var(--text-muted)]">
                        {p.category} · {p.lat}, {p.lng}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        runAction({ action: "delete_place", placeId: p.id })
                      }
                      className="rounded-lg p-1.5 text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
