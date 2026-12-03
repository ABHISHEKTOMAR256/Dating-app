import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import {
  extractEmailDomain,
  isAdult18Plus,
  isApprovedUniversityEmail,
  resolveCampusForEmail,
} from "@/lib/campus-config";
import {
  ApiAuthError,
  buildBaseUserRecord,
  handleApiError,
  SESSION_COOKIE_NAME,
  verifyStudentRequest,
} from "@/lib/server/auth";
import { recordSecurityLoginEvent } from "@/lib/server/ip-security";
import {
  ensureInitialSubscriptionTrial,
  getEffectiveSubscription,
} from "@/lib/server/subscription";
import type { PublicProfile, UserPreferences } from "@/lib/types";

const SESSION_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000;

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowUnverified: true,
      allowIncompleteOnboarding: true,
    });

    const db = getAdminDb();
    const [profileSnap, prefsSnap, verifSnap, subSummary] = await Promise.all([
      db.collection("profiles").doc(auth.uid).get(),
      db.collection("preferences").doc(auth.uid).get(),
      db.collection("verificationStatus").doc(auth.uid).get(),
      getEffectiveSubscription(auth.uid, auth.email),
    ]);

    // Update subtle lastActiveAt only if user allows activity status & not incognito
    const prefs = prefsSnap.exists
      ? (prefsSnap.data() as UserPreferences)
      : null;
    if (
      profileSnap.exists &&
      prefs?.showActivityStatus !== false &&
      !prefs?.incognitoMode &&
      profileSnap.data()?.onlineStatus !== "offline"
    ) {
      db.collection("profiles")
        .doc(auth.uid)
        .update({ lastActiveAt: new Date().toISOString() })
        .catch(() => {});
    }

    return NextResponse.json({
      authenticated: true,
      uid: auth.uid,
      email: auth.email,
      emailVerified: auth.emailVerified,
      campusId: auth.campusId,
      campusName: auth.campusName,
      isAdmin: auth.isAdmin,
      onboardingComplete: Boolean(auth.userRecord?.onboardingComplete),
      suspended: Boolean(auth.userRecord?.suspended),
      profile: profileSnap.exists ? (profileSnap.data() as PublicProfile) : null,
      preferences: prefs,
      verification: verifSnap.exists
        ? verifSnap.data()
        : { uid: auth.uid, status: "Not Verified" },
      subscriptionSummary: subSummary,
    });
  } catch (err) {
    if (err instanceof ApiAuthError && err.status === 401) {
      return NextResponse.json({ authenticated: false }, { status: 200 });
    }
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      idToken?: string;
      dob?: string;
    };

    if (!body.idToken) {
      throw new ApiAuthError("Missing Firebase ID token.", 400, "MISSING_TOKEN");
    }

    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifyIdToken(body.idToken, true);
    const email = (decoded.email || "").toLowerCase();

    if (!email || !isApprovedUniversityEmail(email)) {
      const adminDb = getAdminDb();
      const existing = await adminDb.collection("users").doc(decoded.uid).get();
      if (!existing.exists) {
        await adminAuth.deleteUser(decoded.uid).catch(() => {});
      }
      throw new ApiAuthError(
        "Only approved university email accounts can register or sign in.",
        403,
        "UNAPPROVED_DOMAIN"
      );
    }

    if (body.dob && !isAdult18Plus(body.dob)) {
      const adminDb = getAdminDb();
      const existing = await adminDb.collection("users").doc(decoded.uid).get();
      if (!existing.exists) {
        await adminAuth.deleteUser(decoded.uid).catch(() => {});
      }
      throw new ApiAuthError(
        "You must be 18 years or older to join this campus community.",
        403,
        "UNDERAGE"
      );
    }

    const adminDb = getAdminDb();
    const userRef = adminDb.collection("users").doc(decoded.uid);
    const userSnap = await userRef.get();

    if (userSnap.exists) {
      const data = userSnap.data();
      if (data?.suspended) {
        throw new ApiAuthError(
          "This account has been suspended.",
          403,
          "ACCOUNT_SUSPENDED"
        );
      }
    } else {
      const campus = resolveCampusForEmail(email);
      const base = buildBaseUserRecord({
        uid: decoded.uid,
        email,
        dob: body.dob,
      });
      await userRef.set({
        ...base,
        emailDomain: extractEmailDomain(email),
        campusId: campus?.id || "lpu-punjab",
        campusName: campus?.name || "Lovely Professional University, Punjab",
        onboardingComplete: false,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const prefsRef = adminDb.collection("preferences").doc(decoded.uid);
    const prefsSnap = await prefsRef.get();
    if (!prefsSnap.exists) {
      await prefsRef.set({
        uid: decoded.uid,
        interestedInGenders: [],
        openToAllGenders: true,
        ageRange: { min: 18, max: 28 },
        academicYears: [],
        courses: [],
        departments: [],
        interests: [],
        relationshipIntentions: [],
        preferredPersonality: [],
        preferredLoveLanguages: [],
        preferredLifestyle: [],
        dealbreakers: { ageRange: true, gender: true },
        incognitoMode: false,
        allowMessageRequests: true,
        showReadReceipts: true,
        showActivityStatus: true,
        memeNotificationsEnabled: true,
        lockScreenPersonalizedPreview: false,
        theme: "system",
        mapTheme: "light",
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    await ensureInitialSubscriptionTrial(decoded.uid, email);
    void recordSecurityLoginEvent(req, decoded.uid);

    let sessionCookie: string | null = null;
    try {
      sessionCookie = await adminAuth.createSessionCookie(body.idToken, {
        expiresIn: SESSION_MAX_AGE_MS,
      });
    } catch {
      sessionCookie = null;
    }

    const freshUser = (await userRef.get()).data();
    const [profileSnap, freshPrefsSnap, verifSnap, subSummary] =
      await Promise.all([
        adminDb.collection("profiles").doc(decoded.uid).get(),
        prefsRef.get(),
        adminDb.collection("verificationStatus").doc(decoded.uid).get(),
        getEffectiveSubscription(decoded.uid, email),
      ]);

    const res = NextResponse.json({
      authenticated: true,
      uid: decoded.uid,
      email,
      emailVerified: Boolean(decoded.email_verified),
      onboardingComplete: Boolean(freshUser?.onboardingComplete),
      isAdmin: Boolean(freshUser?.isAdmin),
      profile: profileSnap.exists ? profileSnap.data() : null,
      preferences: freshPrefsSnap.exists ? freshPrefsSnap.data() : null,
      verification: verifSnap.exists
        ? verifSnap.data()
        : { uid: decoded.uid, status: "Not Verified" },
      subscriptionSummary: subSummary,
    });

    if (sessionCookie) {
      res.cookies.set(SESSION_COOKIE_NAME, sessionCookie, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: SESSION_MAX_AGE_MS / 1000,
      });
    }

    return res;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowUnverified: true,
      allowIncompleteOnboarding: true,
    });
    await getAdminDb()
      .collection("profiles")
      .doc(auth.uid)
      .set(
        {
          onlineStatus: "offline",
          checkedInPlaceId: null,
          approxLocation: null,
          locationShared: false,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      )
      .catch(() => {});
  } catch {
    // Ignore if already signed out
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
