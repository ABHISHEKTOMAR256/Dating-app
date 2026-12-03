import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { LPU_DEFAULT_CAMPUS_PLACES } from "@/lib/campus-config";
import {
  ApiAuthError,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });

    const body = (await req.json()) as {
      onlineStatus?: "online" | "offline";
      checkedInPlaceId?: string | null;
      shareApproxRegion?: boolean;
    };

    const db = getAdminDb();
    const updates: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if (body.onlineStatus === "online" || body.onlineStatus === "offline") {
      updates.onlineStatus = body.onlineStatus;
      if (body.onlineStatus === "online") {
        updates.lastActiveAt = new Date().toISOString();
      } else {
        // Automatically clear public spot check-in when switching offline
        updates.checkedInPlaceId = null;
      }
    }

    if (body.checkedInPlaceId !== undefined) {
      if (body.checkedInPlaceId === null || body.checkedInPlaceId === "") {
        updates.checkedInPlaceId = null;
      } else {
        const placeId = String(body.checkedInPlaceId).trim();
        const [locSnap, legacySnap] = await Promise.all([
          db.collection("campusLocations").doc(placeId).get(),
          db.collection("campus_places").doc(placeId).get(),
        ]);
        const validDefault = LPU_DEFAULT_CAMPUS_PLACES.some(
          (p) => p.id === placeId
        );
        if (!locSnap.exists && !legacySnap.exists && !validDefault) {
          throw new ApiAuthError(
            "Only curated public campus locations can be selected.",
            400,
            "INVALID_CAMPUS_PLACE"
          );
        }
        updates.checkedInPlaceId = placeId;
        updates.onlineStatus = "online";
        updates.lastActiveAt = new Date().toISOString();
      }
    }

    if (typeof body.shareApproxRegion === "boolean") {
      if (!body.shareApproxRegion) {
        updates.approxRegion = "";
      } else {
        const latestSec = await db
          .collection("securityEvents")
          .where("uid", "==", auth.uid)
          .orderBy("createdAt", "desc")
          .limit(1)
          .get();
        if (!latestSec.empty) {
          const d = latestSec.docs[0].data();
          const region = [d.region, d.country].filter(Boolean).join(", ");
          updates.approxRegion = region || "Campus Region";
        } else {
          updates.approxRegion = "Campus Region";
        }
      }
    }

    await db.collection("profiles").doc(auth.uid).set(updates, { merge: true });
    const freshSnap = await db.collection("profiles").doc(auth.uid).get();

    return NextResponse.json({
      ok: true,
      profile: freshSnap.data(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
