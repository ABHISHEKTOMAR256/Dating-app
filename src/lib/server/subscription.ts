import { createHash } from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { DEFAULT_SUBSCRIPTION_CONFIG } from "@/lib/constants";
import { getAdminDb } from "@/lib/firebase/admin";
import type { SubscriptionRecord } from "@/lib/types";

export interface SystemSubscriptionConfig {
  trialMonths: number;
  monthlyPriceInr: number;
  monthlyBoostAllowance: number;
  monthlySuperLikeAllowance: number;
  boostDurationMinutes: number;
  premiumFeaturesEnabled: boolean;
}

export function hashEmailForTrialClaim(email: string): string {
  return createHash("sha256")
    .update(email.trim().toLowerCase())
    .digest("hex");
}

function addCalendarMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const targetMonth = d.getUTCMonth() + months;
  d.setUTCMonth(targetMonth);
  return d;
}

export async function getSystemSubscriptionConfig(): Promise<SystemSubscriptionConfig> {
  const db = getAdminDb();
  const snap = await db.collection("systemConfig").doc("subscription").get();
  if (!snap.exists) {
    return {
      ...DEFAULT_SUBSCRIPTION_CONFIG,
      premiumFeaturesEnabled: true,
    };
  }
  const d = snap.data()!;
  return {
    trialMonths: Number(d.trialMonths ?? DEFAULT_SUBSCRIPTION_CONFIG.trialMonths),
    monthlyPriceInr: Number(
      d.monthlyPriceInr ?? DEFAULT_SUBSCRIPTION_CONFIG.monthlyPriceInr
    ),
    monthlyBoostAllowance: Number(
      d.monthlyBoostAllowance ??
        DEFAULT_SUBSCRIPTION_CONFIG.monthlyBoostAllowance
    ),
    monthlySuperLikeAllowance: Number(
      d.monthlySuperLikeAllowance ??
        DEFAULT_SUBSCRIPTION_CONFIG.monthlySuperLikeAllowance
    ),
    boostDurationMinutes: Number(
      d.boostDurationMinutes ?? DEFAULT_SUBSCRIPTION_CONFIG.boostDurationMinutes
    ),
    premiumFeaturesEnabled: d.premiumFeaturesEnabled !== false,
  };
}

/**
 * Grants the first 3 calendar months of premium access free to newly registered users,
 * while preventing duplicate free trials across account deletion & re-registration.
 */
export async function ensureInitialSubscriptionTrial(
  uid: string,
  email: string
): Promise<SubscriptionRecord> {
  const db = getAdminDb();
  const subRef = db.collection("subscriptions").doc(uid);
  const existingSub = await subRef.get();
  if (existingSub.exists) {
    return existingSub.data() as SubscriptionRecord;
  }

  const config = await getSystemSubscriptionConfig();
  const emailHash = hashEmailForTrialClaim(email);
  const claimRef = db.collection("trialClaims").doc(emailHash);
  const claimSnap = await claimRef.get();

  const now = new Date();
  if (claimSnap.exists) {
    // Duplicate trial prevented — start expired so user must subscribe for ₹99/mo
    const expiredSub: SubscriptionRecord = {
      uid,
      status: "expired",
      planCode: `campus_premium_${config.monthlyPriceInr}`,
      monthlyPriceInr: config.monthlyPriceInr,
      trialStartAt: claimSnap.data()?.trialStartAt || now.toISOString(),
      trialEndAt: claimSnap.data()?.trialEndAt || now.toISOString(),
      boostsUsedThisPeriod: 0,
      superLikesUsedThisPeriod: 0,
      updatedAt: now.toISOString(),
    };
    await subRef.set(expiredSub);
    return expiredSub;
  }

  const trialEnd = addCalendarMonths(now, config.trialMonths);
  const newSub: SubscriptionRecord = {
    uid,
    status: "trial",
    planCode: `campus_premium_${config.monthlyPriceInr}`,
    monthlyPriceInr: config.monthlyPriceInr,
    trialStartAt: now.toISOString(),
    trialEndAt: trialEnd.toISOString(),
    nextBillingDate: trialEnd.toISOString(),
    autopayAuthorized: false,
    cancelAtPeriodEnd: false,
    boostsUsedThisPeriod: 0,
    superLikesUsedThisPeriod: 0,
    updatedAt: now.toISOString(),
  };

  const batch = db.batch();
  batch.set(claimRef, {
    emailHash,
    firstUid: uid,
    trialStartAt: newSub.trialStartAt,
    trialEndAt: newSub.trialEndAt,
    createdAt: FieldValue.serverTimestamp(),
  });
  batch.set(subRef, newSub);
  await batch.commit();

  return newSub;
}

export async function getEffectiveSubscription(
  uid: string,
  email?: string
): Promise<{
  isPremium: boolean;
  inTrial: boolean;
  trialDaysRemaining: number;
  daysUntilRenewal: number | null;
  subscription: SubscriptionRecord;
  config: SystemSubscriptionConfig;
}> {
  const db = getAdminDb();
  const config = await getSystemSubscriptionConfig();
  const subRef = db.collection("subscriptions").doc(uid);
  const snap = await subRef.get();

  let sub: SubscriptionRecord;
  if (!snap.exists) {
    if (email) {
      sub = await ensureInitialSubscriptionTrial(uid, email);
    } else {
      const nowIso = new Date().toISOString();
      sub = {
        uid,
        status: "expired",
        planCode: `campus_premium_${config.monthlyPriceInr}`,
        monthlyPriceInr: config.monthlyPriceInr,
        trialStartAt: nowIso,
        trialEndAt: nowIso,
        updatedAt: nowIso,
      };
    }
  } else {
    sub = snap.data() as SubscriptionRecord;
  }

  const nowMs = Date.now();
  const trialEndMs = new Date(sub.trialEndAt).getTime();
  const periodEndMs = sub.currentPeriodEnd
    ? new Date(sub.currentPeriodEnd).getTime()
    : 0;

  let status = sub.status;
  if (status === "trial" && nowMs > trialEndMs) {
    status = "expired";
    await subRef.update({ status: "expired", updatedAt: new Date().toISOString() });
  } else if (
    (status === "active" || status === "cancelled") &&
    periodEndMs > 0 &&
    nowMs > periodEndMs
  ) {
    status = "expired";
    await subRef.update({ status: "expired", updatedAt: new Date().toISOString() });
  }

  const inTrial = status === "trial" && trialEndMs > nowMs;
  const trialDaysRemaining = inTrial
    ? Math.max(0, Math.ceil((trialEndMs - nowMs) / (24 * 60 * 60 * 1000)))
    : 0;

  const activePaid =
    (status === "active" || status === "cancelled") && periodEndMs > nowMs;
  const daysUntilRenewal = activePaid
    ? Math.max(0, Math.ceil((periodEndMs - nowMs) / (24 * 60 * 60 * 1000)))
    : null;

  const isPremium = !config.premiumFeaturesEnabled || inTrial || activePaid;

  // Trigger pre-expiry reminder once when <= 7 days left
  if (inTrial && trialDaysRemaining <= 7) {
    const reminderRef = db
      .collection("notifications")
      .doc(`trial_expiry_${uid}_${sub.trialEndAt.slice(0, 10)}`);
    const existingReminder = await reminderRef.get();
    if (!existingReminder.exists) {
      await reminderRef.set({
        id: reminderRef.id,
        uid,
        type: "trial_expiry",
        neutralTitle: "Campus Premium Trial Reminder",
        personalizedTitle: `${trialDaysRemaining} days left in your free 3-month trial`,
        body: `Your free trial ends on ${sub.trialEndAt.slice(
          0,
          10
        )}. Subscribe for ₹${config.monthlyPriceInr}/month anytime to keep Priority Discovery, Likes You, Boosts, and Incognito.`,
        link: "/settings?tab=subscription",
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
  }

  return {
    isPremium,
    inTrial,
    trialDaysRemaining,
    daysUntilRenewal,
    subscription: { ...sub, status },
    config,
  };
}
