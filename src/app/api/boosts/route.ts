import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  enforceRateLimit,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import { toMillis } from "@/lib/server/match-helpers";
import { getEffectiveSubscription } from "@/lib/server/subscription";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();

    const [subSummary, boostsSnap] = await Promise.all([
      getEffectiveSubscription(auth.uid, auth.email),
      db
        .collection("profileBoosts")
        .where("uid", "==", auth.uid)
        .get(),
    ]);

    const nowMs = Date.now();
    const history = boostsSnap.docs
      .sort(
        (a, b) => toMillis(b.data()?.startedAt) - toMillis(a.data()?.startedAt)
      )
      .slice(0, 15)
      .map((doc) => {
      const d = doc.data();
      const expiresAtMs = d.expiresAt ? new Date(d.expiresAt).getTime() : 0;
      const active = Boolean(d.active && expiresAtMs > nowMs);
      return {
        id: doc.id,
        startedAt: d.startedAt,
        expiresAt: d.expiresAt,
        durationMinutes: Number(d.durationMinutes || 45),
        impressions: Number(d.impressions || 0),
        likesGenerated: Number(d.likesGenerated || 0),
        active,
      };
    });

    const activeBoost = history.find((b) => b.active) || null;
    const allowance = subSummary.isPremium
      ? subSummary.config.monthlyBoostAllowance
      : 0;
    const used = Number(subSummary.subscription.boostsUsedThisPeriod || 0);

    return NextResponse.json({
      isPremium: subSummary.isPremium,
      allowance,
      used,
      remainingBoosts: Math.max(0, allowance - used),
      durationMinutes: subSummary.config.boostDurationMinutes,
      activeBoost,
      history,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    await enforceRateLimit(auth.uid, "boost_activate", 5, 300);

    const subSummary = await getEffectiveSubscription(auth.uid, auth.email);
    if (!subSummary.isPremium) {
      throw new ApiAuthError(
        "Profile Promotion requires Campus Premium (3-month free trial or ₹99/month).",
        403,
        "PREMIUM_REQUIRED"
      );
    }

    const allowance = subSummary.config.monthlyBoostAllowance;
    const used = Number(subSummary.subscription.boostsUsedThisPeriod || 0);
    if (used >= allowance) {
      throw new ApiAuthError(
        `You have used all ${allowance} profile promotions for this billing cycle.`,
        403,
        "BOOST_LIMIT"
      );
    }

    const db = getAdminDb();
    const profileSnap = await db.collection("profiles").doc(auth.uid).get();
    const profile = profileSnap.data();
    if (profile?.incognitoMode || profile?.paused) {
      throw new ApiAuthError(
        "Disable Incognito Mode and unpause your profile before boosting.",
        400,
        "BOOST_INELIGIBLE"
      );
    }

    const now = new Date();
    const durationMinutes = subSummary.config.boostDurationMinutes;
    const expiresAt = new Date(now.getTime() + durationMinutes * 60 * 1000);
    const boostRef = db.collection("profileBoosts").doc();

    await db.runTransaction(async (tx) => {
      tx.set(boostRef, {
        id: boostRef.id,
        uid: auth.uid,
        campusId: auth.campusId,
        startedAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
        durationMinutes,
        impressions: 0,
        likesGenerated: 0,
        active: true,
        createdAt: FieldValue.serverTimestamp(),
      });

      tx.update(db.collection("profiles").doc(auth.uid), {
        activeBoostUntil: expiresAt.toISOString(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.set(
        db.collection("subscriptions").doc(auth.uid),
        {
          boostsUsedThisPeriod: used + 1,
          updatedAt: now.toISOString(),
        },
        { merge: true }
      );
    });

    return NextResponse.json({
      ok: true,
      boost: {
        id: boostRef.id,
        startedAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
        durationMinutes,
        impressions: 0,
        likesGenerated: 0,
        active: true,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
