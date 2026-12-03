import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { pickMemeMatchNotification } from "@/lib/memes-catalog";
import type { PublicProfile } from "@/lib/types";
import { toDiscoverableProfile } from "./sanitize";

export function deterministicPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join("__");
}

export function toMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const fn = (value as { toDate?: () => Date }).toDate;
    if (typeof fn === "function") return fn.call(value).getTime();
  }
  if (typeof value === "string" || typeof value === "number") {
    const ms = new Date(value).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  return 0;
}

export async function isBlockedBetween(
  uidA: string,
  uidB: string
): Promise<boolean> {
  const db = getAdminDb();
  const [aToB, bToA] = await Promise.all([
    db.collection("blocks").doc(`${uidA}__${uidB}`).get(),
    db.collection("blocks").doc(`${uidB}__${uidA}`).get(),
  ]);
  return aToB.exists || bToA.exists;
}

export async function getBlockedUidSet(uid: string): Promise<Set<string>> {
  const db = getAdminDb();
  const [blockedByMe, blockedMe] = await Promise.all([
    db.collection("blocks").where("blockerUid", "==", uid).get(),
    db.collection("blocks").where("blockedUid", "==", uid).get(),
  ]);

  const set = new Set<string>();
  blockedByMe.forEach((doc) => {
    const target = doc.data()?.blockedUid;
    if (target) set.add(String(target));
  });
  blockedMe.forEach((doc) => {
    const blocker = doc.data()?.blockerUid;
    if (blocker) set.add(String(blocker));
  });
  return set;
}

export async function getSharedMemeContext(
  uidA: string,
  uidB: string
): Promise<{ sharedMemeIds: string[]; sharedCategories: string[] }> {
  const db = getAdminDb();
  const [snapA, snapB] = await Promise.all([
    db.collection("memeReactions").where("uid", "==", uidA).get(),
    db.collection("memeReactions").where("uid", "==", uidB).get(),
  ]);

  const mapA = new Map<string, string>();
  const catsA = new Set<string>();
  snapA.forEach((d) => {
    const data = d.data();
    if (data.memeId) mapA.set(String(data.memeId), String(data.category || ""));
    if (data.category) catsA.add(String(data.category));
  });

  const sharedMemeIds: string[] = [];
  const sharedCatsSet = new Set<string>();
  snapB.forEach((d) => {
    const data = d.data();
    const memeId = String(data.memeId || "");
    const cat = String(data.category || "");
    if (memeId && mapA.has(memeId)) sharedMemeIds.push(memeId);
    if (cat && catsA.has(cat)) sharedCatsSet.add(cat);
  });

  return {
    sharedMemeIds,
    sharedCategories: Array.from(sharedCatsSet),
  };
}

export async function createMutualMatchInTransaction(
  tx: Transaction,
  params: {
    uidA: string;
    uidB: string;
    campusId: string;
    memeMatchHeadline?: string;
    memeIllustrationTag?: string;
  }
): Promise<{
  matchId: string;
  conversationId: string;
  alreadyExisted: boolean;
  memeMatchHeadline: string;
  memeIllustrationTag: string;
}> {
  const db = getAdminDb();
  const sortedUsers = [params.uidA, params.uidB].sort() as [string, string];
  const matchId = sortedUsers.join("__");
  const matchRef = db.collection("matches").doc(matchId);
  const convRef = db.collection("conversations").doc(matchId);

  const [matchSnap, convSnap] = await Promise.all([
    tx.get(matchRef),
    tx.get(convRef),
  ]);

  const fallbackNotif = pickMemeMatchNotification({ seed: matchId });
  const headline = params.memeMatchHeadline || fallbackNotif.headline;
  const tag = params.memeIllustrationTag || fallbackNotif.illustrationTag;

  if (matchSnap.exists && matchSnap.data()?.active === true) {
    return {
      matchId,
      conversationId: matchId,
      alreadyExisted: true,
      memeMatchHeadline: String(matchSnap.data()?.memeMatchHeadline || headline),
      memeIllustrationTag: String(matchSnap.data()?.memeIllustrationTag || tag),
    };
  }

  tx.set(matchRef, {
    id: matchId,
    users: sortedUsers,
    campusId: params.campusId,
    active: true,
    conversationId: matchId,
    memeMatchHeadline: headline,
    memeIllustrationTag: tag,
    createdAt: matchSnap.exists
      ? matchSnap.data()?.createdAt || FieldValue.serverTimestamp()
      : FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  if (!convSnap.exists) {
    tx.set(convRef, {
      id: matchId,
      matchId,
      participants: sortedUsers,
      campusId: params.campusId,
      channel: "primary",
      active: true,
      lastMessageText: "",
      lastMessageSenderId: "",
      lastMessageAt: null,
      unreadCounts: {
        [sortedUsers[0]]: 0,
        [sortedUsers[1]]: 0,
      },
      typing: {
        [sortedUsers[0]]: false,
        [sortedUsers[1]]: false,
      },
      lastReadAt: {},
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  } else {
    tx.update(convRef, {
      active: true,
      channel: "primary",
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  return {
    matchId,
    conversationId: matchId,
    alreadyExisted: false,
    memeMatchHeadline: headline,
    memeIllustrationTag: tag,
  };
}

export async function dispatchMemeMatchNotifications(params: {
  uidA: string;
  uidB: string;
  nameA: string;
  nameB: string;
  conversationId: string;
  headline: string;
  illustrationTag: string;
}) {
  const db = getAdminDb();
  const [prefA, prefB] = await Promise.all([
    db.collection("preferences").doc(params.uidA).get(),
    db.collection("preferences").doc(params.uidB).get(),
  ]);

  const pairs = [
    { uid: params.uidA, otherName: params.nameB, prefs: prefA.data() },
    { uid: params.uidB, otherName: params.nameA, prefs: prefB.data() },
  ];

  const batch = db.batch();
  let writes = 0;
  for (const item of pairs) {
    if (item.prefs?.memeNotificationsEnabled === false) continue;
    const ref = db.collection("notifications").doc();
    batch.set(ref, {
      id: ref.id,
      uid: item.uid,
      type: "meme_match",
      neutralTitle: "New Campus Match",
      personalizedTitle: params.headline,
      body: `You and ${item.otherName} mutually matched! Jump into Primary chat.`,
      illustrationTag: params.illustrationTag,
      link: `/messages?chat=${encodeURIComponent(params.conversationId)}`,
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });
    writes++;
  }
  if (writes > 0) await batch.commit();
}

export async function getSanitizedProfileMap(
  uids: string[]
): Promise<Map<string, ReturnType<typeof toDiscoverableProfile>>> {
  const db = getAdminDb();
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const result = new Map<string, ReturnType<typeof toDiscoverableProfile>>();
  if (unique.length === 0) return result;

  const refs = unique.map((id) => db.collection("profiles").doc(id));
  const snaps = await db.getAll(...refs);
  snaps.forEach((snap) => {
    if (snap.exists) {
      const profile = snap.data() as PublicProfile;
      result.set(snap.id, toDiscoverableProfile(profile));
    }
  });
  return result;
}
