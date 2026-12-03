"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ShieldAlert, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  illustrationTag?: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

interface SecurityEventItem {
  id: string;
  eventType: string;
  country: string;
  region: string;
  userAgent: string;
  createdAt: string;
}

export default function NotificationsPage() {
  const { apiFetch, session } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [securityEvents, setSecurityEvents] = useState<SecurityEventItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session?.authenticated) return;
    let cancelled = false;
    apiFetch("/api/notifications")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setNotifications(data.notifications || []);
        setSecurityEvents(data.securityEvents || []);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.authenticated, apiFetch]);

  const markAllRead = async () => {
    await apiFetch("/api/notifications", {
      method: "PATCH",
      body: JSON.stringify({ markAllRead: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <AppShell requireOnboarding={false}>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
              Alerts &amp; Activity
            </p>
            <h1 className="font-display text-3xl font-semibold sm:text-4xl">
              Notifications
            </h1>
          </div>
          {notifications.some((n) => !n.read) && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--accent-burgundy)]"
            >
              <CheckCheck className="h-4 w-4" />
              Mark All Read
            </button>
          )}
        </div>

        <section className="card-surface space-y-3 rounded-[2rem] p-6">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--accent-burgundy)]" />
            <h2 className="font-display text-2xl font-semibold">
              Match &amp; Account Alerts
            </h2>
          </div>

          {loading ? (
            <p className="text-xs text-[var(--text-muted)]">Loading...</p>
          ) : notifications.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              You&apos;re all caught up! Meme match notifications and trial
              reminders appear here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-2xl border p-4 ${
                    n.read
                      ? "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]"
                      : "border-[var(--accent-burgundy)]/50 bg-[var(--bg-lavender)]/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-sm font-semibold">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-burgundy)]" />
                      {n.title}
                    </p>
                    {n.illustrationTag && (
                      <span className="rounded-full bg-[var(--bg-soft-pink)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-burgundy)]">
                        {n.illustrationTag}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {n.body}
                  </p>
                  {n.link && (
                    <Link
                      href={n.link}
                      className="mt-2 inline-block text-xs font-semibold text-[var(--accent-burgundy)] hover:underline"
                    >
                      Open →
                    </Link>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card-surface space-y-3 rounded-[2rem] p-6">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-[var(--accent-burgundy)]" />
            <h2 className="font-display text-2xl font-semibold">
              Recent Security Logins (Approximate Region)
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            IP lookups run server-side for suspicious login protection only —
            exact locations and raw IPs are never exposed.
          </p>
          <div className="space-y-2">
            {securityEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-semibold">
                    {ev.eventType === "suspicious_login"
                      ? "Unusual Region Sign-In"
                      : "Verified Sign-In"}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {ev.region}, {ev.country}
                  </p>
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">
                  {ev.createdAt ? new Date(ev.createdAt).toLocaleDateString() : ""}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
