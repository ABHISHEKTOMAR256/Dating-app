import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, getAdminStorage } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import { getSystemSubscriptionConfig } from "@/lib/server/subscription";
import type { CampusPlaceCategory, PublicProfile } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      requireAdmin: true,
      allowIncompleteOnboarding: true,
    });
    const db = getAdminDb();

    const [reportsSnap, placesSnap, verifSnap, subConfig] = await Promise.all([
      db.collection("reports").orderBy("createdAt", "desc").limit(50).get(),
      db
        .collection("campusLocations")
        .where("campusId", "==", auth.campusId)
        .get(),
      db
        .collection("verificationStatus")
        .where("status", "in", ["Manual Review Required", "Verification Pending"])
        .limit(30)
        .get(),
      getSystemSubscriptionConfig(),
    ]);

    const uids = new Set<string>();
    reportsSnap.forEach((doc) => {
      const d = doc.data();
      if (d.reporterUid) uids.add(String(d.reporterUid));
      if (d.reportedUid) uids.add(String(d.reportedUid));
    });
    verifSnap.forEach((doc) => uids.add(doc.id));

    const userMap = new Map<string, { suspended?: boolean; email?: string }>();
    const profileMap = new Map<string, PublicProfile>();

    if (uids.size > 0) {
      const idList = Array.from(uids);
      const [userSnaps, profileSnaps] = await Promise.all([
        db.getAll(...idList.map((id) => db.collection("users").doc(id))),
        db.getAll(...idList.map((id) => db.collection("profiles").doc(id))),
      ]);
      userSnaps.forEach((s) => {
        if (s.exists) userMap.set(s.id, s.data() as { suspended?: boolean; email?: string });
      });
      profileSnaps.forEach((s) => {
        if (s.exists) profileMap.set(s.id, s.data() as PublicProfile);
      });
    }

    const reports = reportsSnap.docs.map((doc) => {
      const d = doc.data();
      const reportedProfile = profileMap.get(String(d.reportedUid));
      const reportedUser = userMap.get(String(d.reportedUid));
      return {
        id: doc.id,
        reporterUid: d.reporterUid,
        reportedUid: d.reportedUid,
        campusId: d.campusId,
        reason: d.reason,
        details: d.details || "",
        status: d.status,
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || "",
        reportedName: reportedProfile?.firstName || "Student",
        reportedCourse: reportedProfile?.course || "",
        reportedSuspended: Boolean(reportedUser?.suspended),
      };
    });

    const verifications = verifSnap.docs.map((doc) => {
      const d = doc.data();
      const p = profileMap.get(doc.id);
      return {
        uid: doc.id,
        firstName: p?.firstName || "Student",
        course: p?.course || "",
        status: d.status,
        method: d.method,
        challengesCompleted: d.challengesCompleted || [],
        updatedAt: d.updatedAt || "",
      };
    });

    const places = placesSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        campusId: d.campusId,
        name: d.name,
        category: d.category,
        description: d.description,
        landmark: d.landmark || "",
        openHours: d.openHours || "",
        lat: Number(d.lat),
        lng: Number(d.lng),
        active: d.active !== false,
      };
    });

    return NextResponse.json({
      reports,
      places,
      verifications,
      subscriptionConfig: subConfig,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      requireAdmin: true,
      allowIncompleteOnboarding: true,
    });

    const body = (await req.json()) as {
      action:
        | "dismiss_report"
        | "suspend_user"
        | "unsuspend_user"
        | "upsert_place"
        | "delete_place"
        | "approve_verification"
        | "reject_verification"
        | "update_subscription_config";
      reportId?: string;
      targetUid?: string;
      reason?: string;
      place?: {
        id?: string;
        name: string;
        category: CampusPlaceCategory;
        description: string;
        landmark?: string;
        openHours?: string;
        lat: number;
        lng: number;
      };
      placeId?: string;
      subscriptionConfig?: {
        monthlyPriceInr: number;
        trialMonths: number;
        monthlyBoostAllowance: number;
        monthlySuperLikeAllowance: number;
        boostDurationMinutes: number;
        premiumFeaturesEnabled: boolean;
      };
    };

    const db = getAdminDb();

    if (body.action === "dismiss_report" && body.reportId) {
      await db.collection("reports").doc(body.reportId).update({
        status: "dismissed",
        reviewedBy: auth.uid,
        reviewedAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "suspend_user" && body.targetUid) {
      const batch = db.batch();
      batch.update(db.collection("users").doc(body.targetUid), {
        suspended: true,
        suspensionReason: (
          body.reason || "Violation of community standards"
        ).slice(0, 200),
        updatedAt: FieldValue.serverTimestamp(),
      });
      batch.set(
        db.collection("profiles").doc(body.targetUid),
        { active: false, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
      if (body.reportId) {
        batch.update(db.collection("reports").doc(body.reportId), {
          status: "action_taken",
          reviewedBy: auth.uid,
          reviewedAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
      return NextResponse.json({ ok: true });
    }

    if (body.action === "unsuspend_user" && body.targetUid) {
      const batch = db.batch();
      batch.update(db.collection("users").doc(body.targetUid), {
        suspended: false,
        suspensionReason: "",
        updatedAt: FieldValue.serverTimestamp(),
      });
      batch.set(
        db.collection("profiles").doc(body.targetUid),
        { active: true, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
      await batch.commit();
      return NextResponse.json({ ok: true });
    }

    if (
      (body.action === "approve_verification" ||
        body.action === "reject_verification") &&
      body.targetUid
    ) {
      const approved = body.action === "approve_verification";
      const nextStatus = approved ? "Verified" : "Verification Failed";

      await Promise.all([
        db.collection("verificationStatus").doc(body.targetUid).set(
          {
            uid: body.targetUid,
            status: nextStatus,
            reviewedBy: auth.uid,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        ),
        db.collection("profiles").doc(body.targetUid).set(
          {
            videoVerified: approved,
            verificationStatus: nextStatus,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        ),
      ]);

      // Delete temporary verification media per retention policy
      try {
        await getAdminStorage()
          .bucket()
          .deleteFiles({ prefix: `users/${body.targetUid}/verification/` });
      } catch {
        // Ignore in Spark mode
      }
      const tempMedia = await db
        .collection("media_objects")
        .where("ownerUid", "==", body.targetUid)
        .where("kind", "==", "verification")
        .get();
      if (!tempMedia.empty) {
        const b = db.batch();
        tempMedia.forEach((d) => b.delete(d.ref));
        await b.commit();
      }

      return NextResponse.json({ ok: true });
    }

    if (
      body.action === "update_subscription_config" &&
      body.subscriptionConfig
    ) {
      const c = body.subscriptionConfig;
      await db.collection("systemConfig").doc("subscription").set(
        {
          monthlyPriceInr: Math.max(0, Number(c.monthlyPriceInr || 99)),
          trialMonths: Math.max(0, Number(c.trialMonths || 3)),
          monthlyBoostAllowance: Math.max(
            0,
            Number(c.monthlyBoostAllowance || 3)
          ),
          monthlySuperLikeAllowance: Math.max(
            1,
            Number(c.monthlySuperLikeAllowance || 10)
          ),
          boostDurationMinutes: Math.max(
            15,
            Number(c.boostDurationMinutes || 45)
          ),
          premiumFeaturesEnabled: Boolean(c.premiumFeaturesEnabled),
          updatedAt: FieldValue.serverTimestamp(),
          updatedBy: auth.uid,
        },
        { merge: true }
      );
      return NextResponse.json({ ok: true });
    }

    if (body.action === "upsert_place" && body.place) {
      const p = body.place;
      if (!p.name || typeof p.lat !== "number" || typeof p.lng !== "number") {
        throw new ApiAuthError("Invalid campus place details.", 400, "VALIDATION_ERROR");
      }
      const ref = p.id
        ? db.collection("campusLocations").doc(p.id)
        : db.collection("campusLocations").doc();
      const payload = {
        id: ref.id,
        campusId: auth.campusId,
        name: p.name.trim().slice(0, 80),
        category: p.category,
        description: (p.description || "").trim().slice(0, 280),
        landmark: (p.landmark || "").trim().slice(0, 100),
        openHours: (p.openHours || "").trim().slice(0, 60),
        lat: p.lat,
        lng: p.lng,
        active: true,
        updatedAt: FieldValue.serverTimestamp(),
      };
      await Promise.all([
        ref.set(payload, { merge: true }),
        db.collection("campus_places").doc(ref.id).set(payload, { merge: true }),
      ]);
      return NextResponse.json({ ok: true, id: ref.id });
    }

    if (body.action === "delete_place" && body.placeId) {
      await Promise.all([
        db.collection("campusLocations").doc(body.placeId).delete(),
        db.collection("campus_places").doc(body.placeId).delete(),
      ]);
      return NextResponse.json({ ok: true });
    }

    throw new ApiAuthError("Unsupported moderation action.", 400, "INVALID_ACTION");
  } catch (err) {
    return handleApiError(err);
  }
}
