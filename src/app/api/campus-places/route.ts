import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  getCampusById,
  LPU_DEFAULT_CAMPUS_PLACES,
} from "@/lib/campus-config";
import { handleApiError, verifyStudentRequest } from "@/lib/server/auth";
import { getBlockedUidSet } from "@/lib/server/match-helpers";
import { toDiscoverableProfile } from "@/lib/server/sanitize";
import type { CampusPlace, PublicProfile } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();
    const campus = getCampusById(auth.campusId);

    const [locSnap, legacySnap, onlineProfilesSnap, blockedSet] =
      await Promise.all([
        db
          .collection("campusLocations")
          .where("campusId", "==", auth.campusId)
          .get(),
        db
          .collection("campus_places")
          .where("campusId", "==", auth.campusId)
          .get(),
        db
          .collection("profiles")
          .where("campusId", "==", auth.campusId)
          .where("active", "==", true)
          .where("paused", "==", false)
          .limit(100)
          .get(),
        getBlockedUidSet(auth.uid),
      ]);

    let places: CampusPlace[] = [];

    if (locSnap.empty && auth.campusId === "lpu-punjab") {
      const batch = db.batch();
      for (const place of LPU_DEFAULT_CAMPUS_PLACES) {
        const payload = {
          ...place,
          createdAt: FieldValue.serverTimestamp(),
        };
        batch.set(db.collection("campusLocations").doc(place.id), payload);
        batch.set(db.collection("campus_places").doc(place.id), payload);
      }
      await batch.commit();
      places = LPU_DEFAULT_CAMPUS_PLACES.map((p) => ({
        ...p,
        createdAt: new Date().toISOString(),
      }));
    } else {
      const sourceDocs = !locSnap.empty ? locSnap.docs : legacySnap.docs;
      places = sourceDocs
        .map((doc) => {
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
            createdAt: d.createdAt?.toDate?.()?.toISOString?.() || "",
          } as CampusPlace;
        })
        .filter((p) => p.active);
    }

    // Group ONLY online, non-incognito, unblocked students who opted in to check into a public spot.
    // Never exposes offline students, raw IPs, continuous GPS, or private addresses.
    const onlineByPlace: Record<
      string,
      { uid: string; firstName: string; age: number; course: string; approxRegion?: string }[]
    > = {};

    onlineProfilesSnap.forEach((doc) => {
      const raw = doc.data() as PublicProfile;
      if (blockedSet.has(raw.uid) || raw.incognitoMode) return;
      const sanitized = toDiscoverableProfile(raw);
      if (!sanitized.isOnline || !sanitized.checkedInPlaceId) return;

      const placeId = sanitized.checkedInPlaceId;
      if (!onlineByPlace[placeId]) onlineByPlace[placeId] = [];
      onlineByPlace[placeId].push({
        uid: sanitized.uid,
        firstName: sanitized.firstName,
        age: sanitized.age,
        course: sanitized.course,
        ...(sanitized.approxRegion ? { approxRegion: sanitized.approxRegion } : {}),
      });
    });

    return NextResponse.json(
      {
        campus,
        places,
        onlineByPlace,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
