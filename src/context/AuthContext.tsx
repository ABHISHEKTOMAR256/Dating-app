"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { onIdTokenChanged, signOut, type User } from "firebase/auth";
import { getFirebaseAuth, isFirebaseConfigured } from "@/lib/firebase/client";
import type {
  PublicProfile,
  SubscriptionRecord,
  UserPreferences,
  VerificationStatusRecord,
} from "@/lib/types";
import { useTheme } from "./ThemeContext";

export interface SubscriptionSummary {
  isPremium: boolean;
  inTrial: boolean;
  trialDaysRemaining: number;
  daysUntilRenewal: number | null;
  subscription: SubscriptionRecord;
  config: {
    trialMonths: number;
    monthlyPriceInr: number;
    monthlyBoostAllowance: number;
    monthlySuperLikeAllowance: number;
    boostDurationMinutes: number;
    premiumFeaturesEnabled: boolean;
  };
}

export interface SessionState {
  authenticated: boolean;
  uid: string;
  email: string;
  emailVerified: boolean;
  campusId: string;
  campusName: string;
  isAdmin: boolean;
  onboardingComplete: boolean;
  suspended: boolean;
  profile: PublicProfile | null;
  preferences: UserPreferences | null;
  verification?: VerificationStatusRecord;
  subscriptionSummary?: SubscriptionSummary;
}

interface AuthContextValue {
  firebaseUser: User | null;
  session: SessionState | null;
  loading: boolean;
  configured: boolean;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  syncSession: (dob?: string) => Promise<SessionState | null>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isFirebaseConfigured();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<SessionState | null>(null);
  const [loading, setLoading] = useState(configured);
  const { hydrateFromPreferences, setAuthTokenGetter } = useTheme();

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!configured) return null;
    const auth = getFirebaseAuth();
    const current = auth.currentUser;
    if (!current) return null;
    return current.getIdToken();
  }, [configured]);

  useEffect(() => {
    setAuthTokenGetter(getToken);
  }, [getToken, setAuthTokenGetter]);

  const syncSession = useCallback(
    async (dob?: string): Promise<SessionState | null> => {
      if (!configured) {
        setSession(null);
        return null;
      }
      const auth = getFirebaseAuth();
      const current = auth.currentUser;
      if (!current) {
        setSession(null);
        return null;
      }

      const idToken = await current.getIdToken(true);
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken, ...(dob ? { dob } : {}) }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (res.status === 403) {
          await signOut(auth).catch(() => {});
          setSession(null);
        }
        throw new Error(data.error || "Unable to verify campus eligibility.");
      }

      const nextSession: SessionState = {
        authenticated: true,
        uid: data.uid,
        email: data.email,
        emailVerified: Boolean(data.emailVerified),
        campusId: data.profile?.campusId || "lpu-punjab",
        campusName:
          data.profile?.campusName || "Lovely Professional University, Punjab",
        isAdmin: Boolean(data.isAdmin),
        onboardingComplete: Boolean(data.onboardingComplete),
        suspended: false,
        profile: data.profile || null,
        preferences: data.preferences || null,
        verification: data.verification,
        subscriptionSummary: data.subscriptionSummary,
      };
      setSession(nextSession);
      if (data.preferences) {
        hydrateFromPreferences(data.preferences);
      }
      return nextSession;
    },
    [configured, hydrateFromPreferences]
  );

  useEffect(() => {
    if (!configured) {
      return;
    }

    const auth = getFirebaseAuth();
    const unsub = onIdTokenChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setSession(null);
        setLoading(false);
        return;
      }

      try {
        const token = await user.getIdToken();
        const res = await fetch("/api/auth/session", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (res.ok && data.authenticated) {
          setSession(data as SessionState);
          if (data.preferences) {
            hydrateFromPreferences(data.preferences);
          }
        } else {
          setSession(null);
        }
      } catch {
        setSession(null);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [configured, hydrateFromPreferences]);

  const apiFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const token = await getToken();
      const headers = new Headers(init.headers);
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      if (
        init.body &&
        !(init.body instanceof FormData) &&
        !headers.has("Content-Type")
      ) {
        headers.set("Content-Type", "application/json");
      }
      return fetch(url, {
        ...init,
        headers,
      });
    },
    [getToken]
  );

  const logout = useCallback(async () => {
    await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
    if (configured) {
      await signOut(getFirebaseAuth()).catch(() => {});
    }
    setSession(null);
    setFirebaseUser(null);
  }, [configured]);

  const value = useMemo(
    () => ({
      firebaseUser,
      session,
      loading,
      configured,
      apiFetch,
      syncSession,
      logout,
    }),
    [firebaseUser, session, loading, configured, apiFetch, syncSession, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
