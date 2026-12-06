"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Compass,
  EyeOff,
  Flame,
  Heart,
  LogOut,
  MapPin,
  MessageCircleHeart,
  ShoppingBag,
  Settings,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ThemeToggleButton } from "./ThemeToggleButton";

const NAV_ITEMS = [
  { href: "/discover", label: "Discover", icon: Compass },
  { href: "/vibes", label: "Vibes", icon: Flame },
  { href: "/matches", label: "Matches", icon: Sparkles },
  { href: "/messages", label: "Messages", icon: MessageCircleHeart },
  { href: "/streaks", label: "Streaks", icon: Flame },
  { href: "/gifts", label: "Gift shop", icon: ShoppingBag },
  { href: "/map", label: "Campus Map", icon: MapPin },
  { href: "/profile", label: "Profile", icon: User },
] as const;

const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) =>
  ["/discover", "/matches", "/messages", "/streaks", "/gifts", "/profile"].includes(item.href)
);

export function AppShell({
  children,
  requireOnboarding = true,
}: {
  children: React.ReactNode;
  requireOnboarding?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { firebaseUser, session, loading, logout } = useAuth();

  const handleLogout = async () => {
    await logout();
    router.replace("/login");
  };

  useEffect(() => {
    if (loading) return;
    if (!firebaseUser) {
      router.replace("/login");
      return;
    }
    if (session && !session.emailVerified && !firebaseUser.emailVerified) {
      router.replace("/verify-email");
      return;
    }
    if (requireOnboarding && session && !session.onboardingComplete) {
      router.replace("/onboarding");
    }
  }, [loading, firebaseUser, session, requireOnboarding, router]);

  if (loading || !firebaseUser || !session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)]">
        <div className="flex flex-col items-center gap-4">
          <div className="h-11 w-11 animate-spin rounded-full border-2 border-[var(--accent-rose)] border-t-[var(--accent-burgundy)]" />
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            Verifying campus session...
          </p>
        </div>
      </div>
    );
  }

  const inIncognito = Boolean(session.preferences?.incognitoMode);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-68 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-6 lg:flex">
        <div className="flex items-center justify-between">
          <Link href="/discover" className="group flex items-center gap-2.5">
            <div className="romantic-gradient flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm">
              <Heart className="h-4 w-4 fill-current" />
            </div>
            <div>
              <span className="font-display block text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                VelvetCampus
              </span>
              <span className="block text-[10px] font-medium uppercase tracking-widest text-[var(--text-muted)]">
                Verified Students
              </span>
            </div>
          </Link>
          <ThemeToggleButton />
        </div>

        <div className="mt-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-lavender)]/45 px-3.5 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
              Active Campus
            </p>
            {inIncognito && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-burgundy)]">
                <EyeOff className="h-3 w-3" />
                Incognito
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs font-medium text-[var(--text-primary)]">
            {session.campusName}
          </p>
        </div>

        <nav className="mt-6 flex flex-1 flex-col gap-1.5 overflow-y-auto" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              pathname.startsWith(`${item.href}/`) ||
              (item.href === "/matches" && pathname === "/likes");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3.5 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                  active
                    ? "bg-[var(--accent-burgundy)] text-white shadow-sm"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-soft-pink)]/55 hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-1 border-t border-[var(--border-subtle)] pt-4">
          <Link
            href="/notifications"
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
              pathname === "/notifications"
                ? "bg-[var(--bg-lavender)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-lavender)]/50"
            }`}
          >
            <Bell className="h-4 w-4" />
            <span>Notifications</span>
          </Link>

          <Link
            href="/settings"
            className={`flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
              pathname === "/settings"
                ? "bg-[var(--bg-lavender)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-lavender)]/50"
            }`}
          >
            <Settings className="h-4 w-4" />
            <span>Settings &amp; Premium</span>
          </Link>

          {session.isAdmin && (
            <Link
              href="/moderation"
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
                pathname === "/moderation"
                  ? "bg-[var(--bg-soft-pink)] text-[var(--accent-burgundy)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-soft-pink)]/50"
              }`}
            >
              <ShieldAlert className="h-4 w-4" />
              <span>Moderation</span>
            </Link>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-sm font-medium text-[var(--text-secondary)] transition hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
          >
            <LogOut className="h-4 w-4" />
            <span>Log Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-4 py-3 backdrop-blur-md lg:hidden">
        <Link href="/discover" className="flex items-center gap-2">
          <div className="romantic-gradient flex h-8 w-8 items-center justify-center rounded-xl text-white">
            <Heart className="h-4 w-4 fill-current" />
          </div>
          <div>
            <span className="font-display block text-xl font-semibold leading-none">
              VelvetCampus
            </span>
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              {inIncognito ? "Incognito Active" : "Verified Campus"}
            </span>
          </div>
        </Link>
        <div className="flex items-center gap-1.5">
          <Link
            href="/notifications"
            aria-label="Notifications"
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)]"
          >
            <Bell className="h-4 w-4" />
          </Link>
          <Link
            href="/settings"
            aria-label="Settings"
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)]"
          >
            <Settings className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Log Out"
            title="Log Out"
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] transition hover:border-red-500/40 hover:text-red-500"
          >
            <LogOut className="h-4 w-4" />
          </button>
          <ThemeToggleButton />
        </div>
      </header>

      {/* Main Content */}
      <main className="pb-24 lg:pl-68 lg:pb-10">
        <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 lg:px-10 lg:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation (6 Sections) */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-1.5 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] backdrop-blur-lg lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-6 gap-0.5">
          {MOBILE_NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href ||
              pathname.startsWith(`${item.href}/`) ||
              (item.href === "/matches" && pathname === "/likes");
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition ${
                  active
                    ? "bg-[var(--bg-soft-pink)]/80 text-[var(--accent-burgundy)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon
                  className={`h-4.5 w-4.5 ${
                    active ? "text-[var(--accent-burgundy)]" : ""
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
