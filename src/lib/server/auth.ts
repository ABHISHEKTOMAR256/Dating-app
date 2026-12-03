import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import {
  extractEmailDomain,
  isAdult18Plus,
  isApprovedUniversityEmail,
  resolveCampusForEmail,
} from "@/lib/campus-config";
import type { PrivateUserRecord } from "@/lib/types";

export const SESSION_COOKIE_NAME = "__session";

export interface AuthenticatedStudent {
  uid: string;
  email: string;
  emailVerified: boolean;
  campusId: string;
  campusName: string;
  isAdmin: boolean;
  userRecord: PrivateUserRecord | null;
}

export class ApiAuthError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 401, code = "UNAUTHORIZED") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function isConfiguredAdminEmail(email: string): boolean {
  const raw = process.env.ADMIN_EMAILS || "";
  const list = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

async function extractToken(req?: Request): Promise<{
  token: string;
  isSessionCookie: boolean;
} | null> {
  if (req) {
    const authHeader = req.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) return { token, isSessionCookie: false };
    }
  }

  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (sessionCookie) {
      return { token: sessionCookie, isSessionCookie: true };
    }
  } catch {
    // cookies() unavailable outside request scope
  }

  return null;
}

export async function verifyStudentRequest(
  req?: Request,
  options: {
    allowUnverified?: boolean;
    allowIncompleteOnboarding?: boolean;
    requireAdmin?: boolean;
    checkRevoked?: boolean;
  } = {}
): Promise<AuthenticatedStudent> {
  const extracted = await extractToken(req);
  if (!extracted) {
    throw new ApiAuthError("Authentication required.", 401, "NO_TOKEN");
  }

  const adminAuth = getAdminAuth();
  const checkRevoked = options.checkRevoked === true;
  let decoded;
  try {
    decoded = extracted.isSessionCookie
      ? await adminAuth.verifySessionCookie(extracted.token, checkRevoked)
      : await adminAuth.verifyIdToken(extracted.token, checkRevoked);
  } catch {
    throw new ApiAuthError(
      "Your session is invalid or expired. Please sign in again.",
      401,
      "INVALID_TOKEN"
    );
  }

  const email = (decoded.email || "").toLowerCase();
  if (!email || !isApprovedUniversityEmail(email)) {
    throw new ApiAuthError(
      "Only verified university email accounts are permitted on this campus platform.",
      403,
      "UNAPPROVED_DOMAIN"
    );
  }

  const emailVerified = Boolean(decoded.email_verified);
  if (!options.allowUnverified && !emailVerified) {
    throw new ApiAuthError(
      "Please verify your university email address before accessing student profiles.",
      403,
      "EMAIL_NOT_VERIFIED"
    );
  }

  const campus = resolveCampusForEmail(email);
  if (!campus) {
    throw new ApiAuthError(
      "Your university domain is not mapped to an active campus.",
      403,
      "CAMPUS_UNAVAILABLE"
    );
  }

  const adminDb = getAdminDb();
  const userSnap = await adminDb.collection("users").doc(decoded.uid).get();
  const userRecord = userSnap.exists
    ? (userSnap.data() as PrivateUserRecord)
    : null;

  if (userRecord?.suspended) {
    throw new ApiAuthError(
      "This account has been suspended for violating campus community guidelines.",
      403,
      "ACCOUNT_SUSPENDED"
    );
  }

  if (userRecord && userRecord.dob && !isAdult18Plus(userRecord.dob)) {
    throw new ApiAuthError(
      "You must be at least 18 years old to use this platform.",
      403,
      "UNDERAGE"
    );
  }

  if (
    !options.allowIncompleteOnboarding &&
    (!userRecord || !userRecord.onboardingComplete)
  ) {
    throw new ApiAuthError(
      "Please complete your student profile onboarding first.",
      403,
      "ONBOARDING_REQUIRED"
    );
  }

  const isAdmin =
    Boolean(decoded.admin) ||
    Boolean(userRecord?.isAdmin) ||
    isConfiguredAdminEmail(email);

  if (options.requireAdmin && !isAdmin) {
    throw new ApiAuthError(
      "Moderator privileges are required to access this resource.",
      403,
      "FORBIDDEN"
    );
  }

  return {
    uid: decoded.uid,
    email,
    emailVerified,
    campusId: userRecord?.campusId || campus.id,
    campusName: userRecord?.campusName || campus.name,
    isAdmin,
    userRecord,
  };
}

export async function enforceRateLimit(
  uid: string,
  action: string,
  maxRequests: number,
  windowSeconds: number
): Promise<void> {
  const adminDb = getAdminDb();
  const nowMs = Date.now();
  const windowMs = windowSeconds * 1000;
  const bucketRef = adminDb.collection("rate_limits").doc(`${uid}_${action}`);

  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(bucketRef);
    const data = snap.data() as
      | { count: number; windowStartMs: number }
      | undefined;

    if (!data || nowMs - data.windowStartMs > windowMs) {
      tx.set(bucketRef, {
        uid,
        action,
        count: 1,
        windowStartMs: nowMs,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return;
    }

    if (data.count >= maxRequests) {
      throw new ApiAuthError(
        "You are sending requests too quickly. Please pause for a moment and try again.",
        429,
        "RATE_LIMITED"
      );
    }

    tx.update(bucketRef, {
      count: data.count + 1,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
}

export function handleApiError(err: unknown) {
  if (err instanceof ApiAuthError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  console.error("API error:", err);
  return NextResponse.json(
    { error: "An unexpected server error occurred.", code: "INTERNAL_ERROR" },
    { status: 500 }
  );
}

export function buildBaseUserRecord(params: {
  uid: string;
  email: string;
  dob?: string;
}): Partial<PrivateUserRecord> {
  const campus = resolveCampusForEmail(params.email);
  const domain = extractEmailDomain(params.email);
  return {
    uid: params.uid,
    email: params.email.toLowerCase(),
    emailDomain: domain,
    campusId: campus?.id || "lpu-punjab",
    campusName: campus?.name || "Lovely Professional University, Punjab",
    ...(params.dob ? { dob: params.dob, ageVerified18Plus: isAdult18Plus(params.dob) } : {}),
    isAdmin: isConfiguredAdminEmail(params.email),
    suspended: false,
  };
}
