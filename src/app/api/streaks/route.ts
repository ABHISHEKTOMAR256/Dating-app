import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { handleApiError, verifyStudentRequest } from "@/lib/server/auth";
import {
  getBlockedUidSet,
  getSanitizedProfileMap,
} from "@/lib/server/match-helpers";
import {
  getCampusDayKey,
  hasCurrentSharedStreak,
  isPreviousCampusDay,
} from "@/lib/server/streaks";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();
    const [matchesSnapshot, blockedUids] = await Promise.all([
      db.collection("matches").where("users", "array-contains", auth.uid).get(),
      getBlockedUidSet(auth.uid),
    ]);
    const activeMatches = matchesSnapshot.docs
      .filter((doc) => doc.data()?.active === true)
      .map((doc) => {
        const data = doc.data();
        return {
          matchId: doc.id,
          conversationId: String(data.conversationId || doc.id),
          otherUid: ((data.users || []) as string[]).find(
            (uid) => uid !== auth.uid
          ) || "",
        };
      })
      .filter((match) => match.otherUid && !blockedUids.has(match.otherUid));

    const conversationItems = await Promise.all(
      activeMatches.map(async (match) => {
        const snapshot = await db
          .collection("conversations")
          .doc(match.conversationId)
          .get();
        const conversation = snapshot.data();
        const participants = (conversation?.participants || []) as string[];
        if (
          !snapshot.exists ||
          conversation?.active !== true ||
          conversation?.channel === "general" ||
          !participants.includes(auth.uid) ||
          !participants.includes(match.otherUid)
        ) {
          return null;
        }
        return { ...match, conversation: conversation as Record<string, unknown> };
      })
    );
    const availableItems = conversationItems.filter(
      (item): item is NonNullable<typeof item> => item !== null
    );
    const profileMap = await getSanitizedProfileMap(
      availableItems.map((item) => item.otherUid)
    );
    const today = getCampusDayKey();

    const streaks = availableItems
      .map((item) => {
        const otherProfile = profileMap.get(item.otherUid);
        if (!otherProfile) return null;
        const lastSharedDay = String(item.conversation.sharedStreakLastDay || "");
        const activity = item.conversation.lastMessageDayByUid as
          | Record<string, string>
          | undefined;
        const active = hasCurrentSharedStreak(lastSharedDay, today);
        return {
          matchId: item.matchId,
          conversationId: item.conversationId,
          otherProfile,
          days: active
            ? Math.max(0, Number(item.conversation.sharedStreakDays) || 0)
            : 0,
          active,
          lastSharedDay,
          youMessagedToday: activity?.[auth.uid] === today,
          partnerMessagedToday: activity?.[item.otherUid] === today,
          streakAtRisk:
            active && lastSharedDay !== today && isPreviousCampusDay(lastSharedDay, today),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.days - a.days || a.otherProfile.firstName.localeCompare(b.otherProfile.firstName));

    return NextResponse.json(
      { streaks, campusDay: today },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
