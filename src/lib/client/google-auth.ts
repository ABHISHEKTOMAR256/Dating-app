"use client";

import {
  getRedirectResult,
  GoogleAuthProvider,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  signInWithPopup,
  signInWithRedirect,
  type Auth,
  type User,
  type UserCredential,
} from "firebase/auth";

const PENDING_GOOGLE_DOB_KEY = "velvetcampus:pending-google-dob";
const PENDING_GOOGLE_ORIGIN_KEY = "velvetcampus:pending-google-origin";
const PENDING_DELETE_REAUTH_KEY = "velvetcampus:pending-delete-reauth";

export type GoogleAuthOrigin = "login" | "register";

export interface GoogleRedirectOutcome {
  credential: UserCredential;
  dob?: string;
  origin?: string;
}

const POPUP_FALLBACK_CODES = new Set([
  "auth/popup-blocked",
  "auth/operation-not-supported-in-this-environment",
]);

let cachedRedirectOutcomePromise: Promise<GoogleRedirectOutcome | null> | null = null;
let cachedDeleteReauthPromise: Promise<boolean> | null = null;

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

export function getFirebaseErrorCode(err: unknown): string {
  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    typeof (err as { code?: unknown }).code === "string"
  ) {
    return (err as { code: string }).code;
  }
  if (err instanceof Error) {
    const match = /\((auth\/[a-z0-9-]+)\)/i.exec(err.message);
    if (match) return match[1].toLowerCase();
  }
  return "";
}

export function formatFirebaseAuthError(
  err: unknown,
  fallbackMessage: string
): string {
  const code = getFirebaseErrorCode(err);
  switch (code) {
    case "auth/popup-blocked":
      return "Your browser blocked the Google sign-in popup. Please allow popups for this site or try again to use same-tab redirect.";
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed before completing. Please try again.";
    case "auth/cancelled-popup-request":
      return "Google sign-in was cancelled. Please try again.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized for Firebase sign-in. Add it in Firebase Console → Authentication → Settings → Authorized domains.";
    case "auth/operation-not-supported-in-this-environment":
      return "Popup sign-in is not supported in this browser environment.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password. Please check your credentials and try again.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try signing in instead.";
    case "auth/too-many-requests":
      return "Too many sign-in attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error while contacting authentication service. Please check your connection.";
    default:
      return err instanceof Error ? err.message : fallbackMessage;
  }
}

function readStorageItem(key: string): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.sessionStorage.getItem(key) || undefined;
  } catch {
    return undefined;
  }
}

function writeStorageItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage failures in restricted browsing modes
  }
}

function removeStorageItem(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // Ignore storage failures in restricted browsing modes
  }
}

/**
 * Attempts Google sign-in via popup first, and falls back to same-tab redirect
 * when the browser blocks popups (`auth/popup-blocked`) or doesn't support them.
 * Returns `null` when a full-page redirect has been initiated.
 */
export async function startGoogleSignIn(
  auth: Auth,
  options?: { origin?: GoogleAuthOrigin; dob?: string }
): Promise<UserCredential | null> {
  const provider = createGoogleProvider();
  try {
    return await signInWithPopup(auth, provider);
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (!POPUP_FALLBACK_CODES.has(code)) {
      throw err;
    }

    if (options?.origin) {
      writeStorageItem(PENDING_GOOGLE_ORIGIN_KEY, options.origin);
    }
    if (options?.dob) {
      writeStorageItem(PENDING_GOOGLE_DOB_KEY, options.dob);
    }

    await signInWithRedirect(auth, createGoogleProvider());
    return null;
  }
}

/**
 * Resolves any pending Google OAuth redirect result once per page load
 * (safe across React StrictMode double-invocations).
 */
export function consumePendingGoogleRedirect(
  auth: Auth
): Promise<GoogleRedirectOutcome | null> {
  if (!cachedRedirectOutcomePromise) {
    cachedRedirectOutcomePromise = (async () => {
      const dob = readStorageItem(PENDING_GOOGLE_DOB_KEY);
      const origin = readStorageItem(PENDING_GOOGLE_ORIGIN_KEY);
      const credential = await getRedirectResult(auth);

      if (!credential) {
        return null;
      }

      removeStorageItem(PENDING_GOOGLE_DOB_KEY);
      removeStorageItem(PENDING_GOOGLE_ORIGIN_KEY);
      return { credential, dob, origin };
    })();
  }

  return cachedRedirectOutcomePromise;
}

/**
 * Re-authenticates an existing Google user via popup, falling back to redirect
 * if the browser blocks popups. Returns `false` when a redirect was triggered.
 */
export async function reauthenticateGoogleUser(user: User): Promise<boolean> {
  try {
    await reauthenticateWithPopup(user, createGoogleProvider());
    return true;
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (!POPUP_FALLBACK_CODES.has(code)) {
      throw err;
    }
    writeStorageItem(PENDING_DELETE_REAUTH_KEY, "1");
    await reauthenticateWithRedirect(user, createGoogleProvider());
    return false;
  }
}

export function consumePendingDeleteReauth(auth: Auth): Promise<boolean> {
  if (!cachedDeleteReauthPromise) {
    cachedDeleteReauthPromise = (async () => {
      const wasPending = readStorageItem(PENDING_DELETE_REAUTH_KEY) === "1";
      if (!wasPending) return false;
      removeStorageItem(PENDING_DELETE_REAUTH_KEY);
      try {
        const result = await getRedirectResult(auth);
        return Boolean(result);
      } catch {
        return false;
      }
    })();
  }
  return cachedDeleteReauthPromise;
}
