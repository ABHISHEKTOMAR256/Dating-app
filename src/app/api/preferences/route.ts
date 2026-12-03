import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import { getEffectiveSubscription } from "@/lib/server/subscription";
import type { MapThemeMode, PreferenceDealbreakers, ThemeMode } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const db = getAdminDb();
    const snap = await db.collection("preferences").doc(auth.uid).get();
    return NextResponse.json({
      preferences: snap.exists ? snap.data() : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });

    const body = (await req.json()) as {
      interestedInGenders?: string[];
      openToAllGenders?: boolean;
      ageRange?: { min: number; max: number };
      academicYears?: string[];
      courses?: string[];
      departments?: string[];
      interests?: string[];
      relationshipIntentions?: string[];
      preferredPersonality?: string[];
      preferredLoveLanguages?: string[];
      preferredLifestyle?: string[];
      preferredMusic?: string[];
      preferredMovies?: string[];
      preferredHumour?: string[];
      preferredDates?: string[];
      dealbreakers?: PreferenceDealbreakers;
      incognitoMode?: boolean;
      allowMessageRequests?: boolean;
      showReadReceipts?: boolean;
      showActivityStatus?: boolean;
      memeNotificationsEnabled?: boolean;
      lockScreenPersonalizedPreview?: boolean;
      theme?: ThemeMode;
      mapTheme?: MapThemeMode;
    };

    if (body.incognitoMode === true) {
      const sub = await getEffectiveSubscription(auth.uid, auth.email);
      if (!sub.isPremium) {
        throw new ApiAuthError(
          "Incognito Mode is available with Campus Premium (3-month free trial or ₹99/mo).",
          403,
          "PREMIUM_REQUIRED"
        );
      }
    }

    const updateData: Record<string, unknown> = {
      uid: auth.uid,
      updatedAt: FieldValue.serverTimestamp(),
    };

    const arrayFields: [keyof typeof body, number][] = [
      ["interestedInGenders", 12],
      ["academicYears", 8],
      ["courses", 10],
      ["departments", 10],
      ["interests", 15],
      ["relationshipIntentions", 10],
      ["preferredPersonality", 14],
      ["preferredLoveLanguages", 5],
      ["preferredLifestyle", 17],
      ["preferredMusic", 10],
      ["preferredMovies", 10],
      ["preferredHumour", 8],
      ["preferredDates", 8],
    ];

    for (const [key, limit] of arrayFields) {
      const val = body[key];
      if (Array.isArray(val)) {
        updateData[key] = val
          .map((v) => String(v).trim())
          .filter(Boolean)
          .slice(0, limit);
      }
    }

    if (typeof body.openToAllGenders === "boolean") {
      updateData.openToAllGenders = body.openToAllGenders;
    }
    if (body.ageRange) {
      const min = Math.max(18, Math.min(60, Number(body.ageRange.min || 18)));
      const max = Math.max(min, Math.min(65, Number(body.ageRange.max || 30)));
      updateData.ageRange = { min, max };
    }
    if (body.dealbreakers && typeof body.dealbreakers === "object") {
      updateData.dealbreakers = body.dealbreakers;
    }

    const boolKeys = [
      "incognitoMode",
      "allowMessageRequests",
      "showReadReceipts",
      "showActivityStatus",
      "memeNotificationsEnabled",
      "lockScreenPersonalizedPreview",
    ] as const;

    for (const key of boolKeys) {
      if (typeof body[key] === "boolean") {
        updateData[key] = body[key];
      }
    }

    if (body.theme) {
      if (!["light", "dark", "system"].includes(body.theme)) {
        throw new ApiAuthError("Invalid theme mode.", 400, "VALIDATION_ERROR");
      }
      updateData.theme = body.theme;
    }
    if (body.mapTheme) {
      if (!["light", "dark"].includes(body.mapTheme)) {
        throw new ApiAuthError("Invalid map theme mode.", 400, "VALIDATION_ERROR");
      }
      updateData.mapTheme = body.mapTheme;
    }

    const db = getAdminDb();
    const ref = db.collection("preferences").doc(auth.uid);
    await ref.set(updateData, { merge: true });

    // Mirror incognitoMode & activity status onto profile for discovery filtering
    const profilePatch: Record<string, unknown> = {};
    if (typeof body.incognitoMode === "boolean") {
      profilePatch.incognitoMode = body.incognitoMode;
      if (body.incognitoMode) {
        profilePatch.incognitoAlias = `Campus Mystery #${auth.uid
          .slice(0, 4)
          .toUpperCase()}`;
      }
    }
    if (typeof body.showActivityStatus === "boolean") {
      profilePatch.showActivityStatus = body.showActivityStatus;
    }
    if (Object.keys(profilePatch).length > 0) {
      await db.collection("profiles").doc(auth.uid).set(profilePatch, { merge: true });
    }

    const snap = await ref.get();
    return NextResponse.json({ ok: true, preferences: snap.data() });
  } catch (err) {
    return handleApiError(err);
  }
}
