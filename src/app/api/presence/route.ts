import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { LPU_DEFAULT_CAMPUS_PLACES } from "@/lib/campus-config";
import {
  ApiAuthError,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import { roundCoordForPrivacy } from "@/lib/server/geo";
import { toMillis } from "@/lib/server/match-helpers";

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });

    const body = (await req.json()) as {
      onlineStatus?: "online" | "offline";
      checkedInPlaceId?: string | null;
      shareApproxRegion?: boolean;
      shareLocation?: boolean;
      location?: { lat?: number; lng?: number } | null;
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
        // Clear public spot check-in and live device coordinates when going offline
        updates.checkedInPlaceId = null;
        updates.approxLocation = null;
        updates.locationShared = false;
      }
    }

    if (body.shareLocation === false || body.location === null) {
      updates.approxLocation = null;
      updates.locationShared = false;
    } else if (
      body.location &&
      typeof body.location.lat === "number" &&
      typeof body.location.lng === "number"
    ) {
      const { lat, lng } = body.location;
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        throw new ApiAuthError(
          "Invalid device location coordinates.",
          400,
          "INVALID_LOCATION"
        );
      }
      const nowIso = new Date().toISOString();
      updates.approxLocation = {
        lat: roundCoordForPrivacy(lat),
        lng: roundCoordForPrivacy(lng),
        updatedAt: nowIso,
      };
      updates.locationShared = true;
      updates.onlineStatus = "online";
      updates.lastActiveAt = nowIso;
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
          .get();
        if (!latestSec.empty) {
          const newest = [...latestSec.docs].sort(
            (a, b) => toMillis(b.data()?.createdAt) - toMillis(a.data()?.createdAt)
          )[0];
          const d = newest.data();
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
