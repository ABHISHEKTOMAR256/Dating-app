import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { handleApiError, verifyStudentRequest } from "@/lib/server/auth";
import {
  getBlockedUidSet,
  getSanitizedProfileMap,
  toMillis,
} from "@/lib/server/match-helpers";
import type { MatchRecord } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();

    const [matchesSnap, blockedSet] = await Promise.all([
      db
        .collection("matches")
        .where("users", "array-contains", auth.uid)
        .get(),
      getBlockedUidSet(auth.uid),
    ]);

    const rawMatches = matchesSnap.docs
      .filter((doc) => doc.data()?.active === true)
      .sort(
        (a, b) => toMillis(b.data()?.updatedAt) - toMillis(a.data()?.updatedAt)
      )
      .map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          users: d.users as [string, string],
          campusId: d.campusId as string,
          active: Boolean(d.active),
          conversationId: String(d.conversationId || doc.id),
          createdAt: d.createdAt?.toDate?.()?.toISOString?.() || "",
          updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || "",
        };
      })
      .filter((m) => {
        const otherUid = m.users.find((u) => u !== auth.uid);
        return otherUid && !blockedSet.has(otherUid);
      });

    const otherUids = rawMatches
      .map((m) => m.users.find((u) => u !== auth.uid) || "")
      .filter(Boolean);

    const profileMap = await getSanitizedProfileMap(otherUids);

    const matches: MatchRecord[] = rawMatches
      .map((m) => {
        const otherUid = m.users.find((u) => u !== auth.uid) || "";
        const otherProfile = profileMap.get(otherUid);
        if (!otherProfile) return null;
        return {
          ...m,
          otherProfile,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return NextResponse.json({ matches });
  } catch (err) {
    return handleApiError(err);
  }
}
