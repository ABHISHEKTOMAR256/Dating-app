import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { LPU_DEFAULT_CAMPUS_PLACES } from "@/lib/campus-config";
import {
  enforceRateLimit,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import {
  computeDistanceMeters,
  formatPrivacyDistance,
} from "@/lib/server/geo";
import { getBlockedUidSet } from "@/lib/server/match-helpers";
import { computeCompatibility, isMutualCandidate } from "@/lib/server/matching";
import { toDiscoverableProfile } from "@/lib/server/sanitize";
import type { PublicProfile, UserPreferences } from "@/lib/types";

const MAX_DISCOVERY_BATCH = 20;

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    await enforceRateLimit(auth.uid, "discover", 60, 60);

    const url = new URL(req.url);
    const onlineOnly = url.searchParams.get("onlineOnly") === "true";
    const verifiedOnly = url.searchParams.get("verifiedOnly") === "true";

    const db = getAdminDb();
    const [
      viewerProfileSnap,
      viewerPrefsSnap,
      blockedSet,
      sentLikesSnap,
      passesSnap,
      matchesSnap,
      candidatesSnap,
      viewerMemeSnap,
    ] = await Promise.all([
      db.collection("profiles").doc(auth.uid).get(),
      db.collection("preferences").doc(auth.uid).get(),
      getBlockedUidSet(auth.uid),
      db.collection("likes").where("fromUid", "==", auth.uid).get(),
      db.collection("passes").where("fromUid", "==", auth.uid).get(),
      db
        .collection("matches")
        .where("users", "array-contains", auth.uid)
        .get(),
      db
        .collection("profiles")
        .where("campusId", "==", auth.campusId)
        .where("active", "==", true)
        .where("paused", "==", false)
        .limit(100)
        .get(),
      db.collection("memeReactions").where("uid", "==", auth.uid).get(),
    ]);

    if (!viewerProfileSnap.exists) {
      return NextResponse.json({ profiles: [] });
    }

    const viewerProfile = viewerProfileSnap.data() as PublicProfile;
    const viewerPrefs: UserPreferences = viewerPrefsSnap.exists
      ? (viewerPrefsSnap.data() as UserPreferences)
      : {
          uid: auth.uid,
          interestedInGenders: [],
          openToAllGenders: true,
          ageRange: { min: 18, max: 35 },
          academicYears: [],
          courses: [],
          interests: [],
          relationshipIntentions: [],
          theme: "system",
          mapTheme: "light",
          updatedAt: "",
        };

    const viewerMemes = new Map<string, string>();
    const viewerMemeCats = new Set<string>();
    viewerMemeSnap.forEach((doc) => {
      const d = doc.data();
      if (d.memeId) viewerMemes.set(String(d.memeId), String(d.category || ""));
      if (d.category) viewerMemeCats.add(String(d.category));
    });

    const excluded = new Set<string>([auth.uid, ...blockedSet]);

    sentLikesSnap.forEach((doc) => {
      const toUid = doc.data()?.toUid;
      if (toUid) excluded.add(String(toUid));
    });

    passesSnap.forEach((doc) => {
      const toUid = doc.data()?.toUid;
      if (toUid) excluded.add(String(toUid));
    });

    matchesSnap.forEach((doc) => {
      if (doc.data()?.active !== true) return;
      const users = (doc.data()?.users || []) as string[];
      users.forEach((u) => {
        if (u !== auth.uid) excluded.add(u);
      });
    });

    const filteredCandidates = candidatesSnap.docs
      .map((d) => d.data() as PublicProfile)
      .filter((p) => !excluded.has(p.uid));

    if (filteredCandidates.length === 0) {
      return NextResponse.json({ profiles: [] });
    }

    const candidateUserRefs = filteredCandidates.map((p) =>
      db.collection("users").doc(p.uid)
    );
    const candidatePrefRefs = filteredCandidates.map((p) =>
      db.collection("preferences").doc(p.uid)
    );

    const [candidateUsers, candidatePrefs] = await Promise.all([
      db.getAll(...candidateUserRefs),
      db.getAll(...candidatePrefRefs),
    ]);

    const userMap = new Map<string, { suspended?: boolean }>();
    candidateUsers.forEach((s) => {
      if (s.exists) userMap.set(s.id, s.data() as { suspended?: boolean });
    });

    const prefMap = new Map<string, UserPreferences>();
    candidatePrefs.forEach((s) => {
      if (s.exists) prefMap.set(s.id, s.data() as UserPreferences);
    });

    const eligible = filteredCandidates.filter((candidate) => {
      const userRecord = userMap.get(candidate.uid);
      if (userRecord?.suspended) return false;

      const cPrefs = prefMap.get(candidate.uid) || {
        uid: candidate.uid,
        interestedInGenders: [],
        openToAllGenders: true,
        ageRange: { min: 18, max: 35 },
        academicYears: [],
        courses: [],
        interests: [],
        relationshipIntentions: [],
        theme: "system",
        mapTheme: "light",
        updatedAt: "",
      };

      return isMutualCandidate(viewerProfile, viewerPrefs, candidate, cPrefs);
    });

    // Fetch meme reactions for eligible candidates (for meme-based compatibility)
    const candidateMemeMap = new Map<
      string,
      { sharedMemeIds: string[]; sharedCategories: string[] }
    >();
    if (viewerMemes.size > 0 && eligible.length > 0) {
      const eligibleUids = eligible.slice(0, 30).map((c) => c.uid);
      const memeSnaps = await db
        .collection("memeReactions")
        .where("uid", "in", eligibleUids)
        .get();

      memeSnaps.forEach((doc) => {
        const d = doc.data();
        const uid = String(d.uid || "");
        const memeId = String(d.memeId || "");
        const cat = String(d.category || "");
        if (!uid) return;
        const entry = candidateMemeMap.get(uid) || {
          sharedMemeIds: [],
          sharedCategories: [],
        };
        if (memeId && viewerMemes.has(memeId)) {
          entry.sharedMemeIds.push(memeId);
        }
        if (cat && viewerMemeCats.has(cat) && !entry.sharedCategories.includes(cat)) {
          entry.sharedCategories.push(cat);
        }
        candidateMemeMap.set(uid, entry);
      });
    }

    const nowMs = Date.now();
    const viewerCoords =
      viewerProfile.approxLocation &&
      typeof viewerProfile.approxLocation.lat === "number" &&
      typeof viewerProfile.approxLocation.lng === "number"
        ? viewerProfile.approxLocation
        : viewerProfile.checkedInPlaceId
        ? LPU_DEFAULT_CAMPUS_PLACES.find(
            (p) => p.id === viewerProfile.checkedInPlaceId
          ) || null
        : null;

    const ranked = eligible
      .map((candidate) => {
        const memeInfo = candidateMemeMap.get(candidate.uid);
        const compatibility = computeCompatibility(
          viewerProfile,
          candidate,
          memeInfo
        );
        const boosted = Boolean(
          candidate.activeBoostUntil &&
            new Date(candidate.activeBoostUntil).getTime() > nowMs
        );
        const priorityScore = compatibility.score + (boosted ? 20 : 0);

        const candidateCoords =
          candidate.approxLocation &&
          typeof candidate.approxLocation.lat === "number" &&
          typeof candidate.approxLocation.lng === "number"
            ? candidate.approxLocation
            : candidate.checkedInPlaceId
            ? LPU_DEFAULT_CAMPUS_PLACES.find(
                (p) => p.id === candidate.checkedInPlaceId
              ) || null
            : null;

        const distance =
          viewerCoords && candidateCoords
            ? formatPrivacyDistance(
                computeDistanceMeters(
                  viewerCoords.lat,
                  viewerCoords.lng,
                  candidateCoords.lat,
                  candidateCoords.lng
                )
              )
            : null;

        return {
          profile: toDiscoverableProfile(candidate, compatibility, distance),
          priorityScore,
          boosted,
        };
      })
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .filter((item) => {
        if (onlineOnly && !item.profile.isOnline) return false;
        if (verifiedOnly && !item.profile.videoVerified) return false;
        return true;
      })
      .slice(0, MAX_DISCOVERY_BATCH);

    // Record boost impressions for visible boosted profiles (never bypasses prefs/blocks)
    const boostedUids = ranked
      .filter((r) => r.boosted)
      .map((r) => r.profile.uid);
    if (boostedUids.length > 0) {
      db.collection("profileBoosts")
        .where("uid", "in", boostedUids.slice(0, 10))
        .get()
        .then((snap) => {
          const batch = db.batch();
          let updates = 0;
          snap.forEach((doc) => {
            if (doc.data()?.active === true) {
              batch.update(doc.ref, {
                impressions: FieldValue.increment(1),
              });
              updates++;
            }
          });
          if (updates > 0) return batch.commit();
        })
        .catch(() => {});
    }

    return NextResponse.json(
      { profiles: ranked.map((r) => r.profile) },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
