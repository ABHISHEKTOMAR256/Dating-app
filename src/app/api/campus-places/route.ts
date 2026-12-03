import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  getCampusById,
  LPU_DEFAULT_CAMPUS_PLACES,
} from "@/lib/campus-config";
import { handleApiError, verifyStudentRequest } from "@/lib/server/auth";
import {
  computeDistanceMeters,
  formatPrivacyDistance,
} from "@/lib/server/geo";
import { getBlockedUidSet } from "@/lib/server/match-helpers";
import { toDiscoverableProfile } from "@/lib/server/sanitize";
import type { CampusPlace, PublicProfile } from "@/lib/types";

export const dynamic = "force-dynamic";

export interface CampusOnlinePerson {
  uid: string;
  firstName: string;
  age: number;
  course: string;
  photoPath?: string;
  approxRegion?: string;
  checkedInPlaceId?: string | null;
  checkedInPlaceName?: string;
  distanceMeters?: number;
  distanceLabel?: string;
}

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();
    const campus = getCampusById(auth.campusId);

    const url = new URL(req.url);
    const qLat = Number(url.searchParams.get("lat"));
    const qLng = Number(url.searchParams.get("lng"));
    const hasQueryCoords =
      url.searchParams.has("lat") &&
      url.searchParams.has("lng") &&
      Number.isFinite(qLat) &&
      Number.isFinite(qLng);

    const [locSnap, legacySnap, onlineProfilesSnap, viewerProfileSnap, blockedSet] =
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
        db.collection("profiles").doc(auth.uid).get(),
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

    const placeById = new Map<string, CampusPlace>(
      places.map((p) => [p.id, p])
    );

    const viewerData = viewerProfileSnap.exists
      ? (viewerProfileSnap.data() as PublicProfile)
      : null;

    const viewerCoords = hasQueryCoords
      ? { lat: qLat, lng: qLng }
      : viewerData?.approxLocation &&
        typeof viewerData.approxLocation.lat === "number" &&
        typeof viewerData.approxLocation.lng === "number"
      ? viewerData.approxLocation
      : viewerData?.checkedInPlaceId && placeById.has(viewerData.checkedInPlaceId)
      ? {
          lat: placeById.get(viewerData.checkedInPlaceId)!.lat,
          lng: placeById.get(viewerData.checkedInPlaceId)!.lng,
        }
      : null;

    const placesWithDistance = places.map((place) => {
      if (!viewerCoords) return place;
      const dist = formatPrivacyDistance(
        computeDistanceMeters(
          viewerCoords.lat,
          viewerCoords.lng,
          place.lat,
          place.lng
        )
      );
      return {
        ...place,
        distanceMeters: dist.distanceMeters,
        distanceLabel: dist.distanceLabel,
      };
    });

    // Collect online, non-incognito, unblocked students (with safe device-to-device distance only).
    const onlineByPlace: Record<string, CampusOnlinePerson[]> = {};
    const nearbyOnline: CampusOnlinePerson[] = [];

    onlineProfilesSnap.forEach((doc) => {
      const raw = doc.data() as PublicProfile;
      if (raw.uid === auth.uid || blockedSet.has(raw.uid) || raw.incognitoMode) {
        return;
      }
      const sanitized = toDiscoverableProfile(raw);
      if (!sanitized.isOnline) return;

      const checkedPlace = sanitized.checkedInPlaceId
        ? placeById.get(sanitized.checkedInPlaceId) || null
        : null;

      const targetCoords =
        raw.approxLocation &&
        typeof raw.approxLocation.lat === "number" &&
        typeof raw.approxLocation.lng === "number"
          ? raw.approxLocation
          : checkedPlace
          ? { lat: checkedPlace.lat, lng: checkedPlace.lng }
          : null;

      const dist =
        viewerCoords && targetCoords
          ? formatPrivacyDistance(
              computeDistanceMeters(
                viewerCoords.lat,
                viewerCoords.lng,
                targetCoords.lat,
                targetCoords.lng
              )
            )
          : null;

      const person: CampusOnlinePerson = {
        uid: sanitized.uid,
        firstName: sanitized.firstName,
        age: sanitized.age,
        course: sanitized.course,
        photoPath: sanitized.photos?.[0]?.storagePath,
        ...(sanitized.approxRegion ? { approxRegion: sanitized.approxRegion } : {}),
        checkedInPlaceId: sanitized.checkedInPlaceId || null,
        ...(checkedPlace ? { checkedInPlaceName: checkedPlace.name } : {}),
        ...(dist
          ? {
              distanceMeters: dist.distanceMeters,
              distanceLabel: dist.distanceLabel,
            }
          : {}),
      };

      nearbyOnline.push(person);

      if (sanitized.checkedInPlaceId) {
        const placeId = sanitized.checkedInPlaceId;
        if (!onlineByPlace[placeId]) onlineByPlace[placeId] = [];
        onlineByPlace[placeId].push(person);
      }
    });

    nearbyOnline.sort(
      (a, b) => (a.distanceMeters ?? 999999) - (b.distanceMeters ?? 999999)
    );

    return NextResponse.json(
      {
        campus,
        places: placesWithDistance,
        onlineByPlace,
        nearbyOnline,
        viewerLocationShared: Boolean(viewerData?.locationShared || hasQueryCoords),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
