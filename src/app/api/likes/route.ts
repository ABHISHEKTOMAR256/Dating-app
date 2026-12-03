import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { pickMemeMatchNotification } from "@/lib/memes-catalog";
import {
  ApiAuthError,
  enforceRateLimit,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import {
  createMutualMatchInTransaction,
  deterministicPairId,
  dispatchMemeMatchNotifications,
  getBlockedUidSet,
  getSharedMemeContext,
  isBlockedBetween,
  toMillis,
} from "@/lib/server/match-helpers";
import { toDiscoverableProfile } from "@/lib/server/sanitize";
import { getEffectiveSubscription } from "@/lib/server/subscription";
import type {
  IncomingLikeItem,
  LikeKind,
  LikeRecord,
  LikeTargetType,
  PublicProfile,
} from "@/lib/types";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();

    const [likesSnap, blockedSet, subSummary] = await Promise.all([
      db
        .collection("likes")
        .where("toUid", "==", auth.uid)
        .get(),
      getBlockedUidSet(auth.uid),
      getEffectiveSubscription(auth.uid, auth.email),
    ]);

    const pendingLikes = likesSnap.docs
      .filter((doc) => doc.data()?.status === "pending")
      .sort(
        (a, b) => toMillis(b.data()?.createdAt) - toMillis(a.data()?.createdAt)
      )
      .slice(0, 50)
      .map((doc) => {
        const data = doc.data();
        return {
          ...data,
          id: doc.id,
          createdAt: data.createdAt?.toDate?.()?.toISOString?.() || "",
          updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || "",
        } as LikeRecord;
      })
      .filter((like) => !blockedSet.has(like.fromUid));

    if (!subSummary.isPremium) {
      return NextResponse.json({
        locked: true,
        totalCount: pendingLikes.length,
        likes: [],
        subscriptionSummary: subSummary,
      });
    }

    if (pendingLikes.length === 0) {
      return NextResponse.json({
        locked: false,
        totalCount: 0,
        likes: [],
        subscriptionSummary: subSummary,
      });
    }

    const senderUids = Array.from(new Set(pendingLikes.map((l) => l.fromUid)));
    const [profileSnaps, userSnaps] = await Promise.all([
      db.getAll(...senderUids.map((id) => db.collection("profiles").doc(id))),
      db.getAll(...senderUids.map((id) => db.collection("users").doc(id))),
    ]);

    const suspendedSet = new Set<string>();
    userSnaps.forEach((s) => {
      if (s.exists && s.data()?.suspended) suspendedSet.add(s.id);
    });

    const profileMap = new Map<string, PublicProfile>();
    profileSnaps.forEach((s) => {
      if (s.exists) profileMap.set(s.id, s.data() as PublicProfile);
    });

    const items: IncomingLikeItem[] = [];
    for (const like of pendingLikes) {
      if (suspendedSet.has(like.fromUid)) continue;
      const sender = profileMap.get(like.fromUid);
      if (!sender || !sender.active || sender.campusId !== auth.campusId) {
        continue;
      }
      items.push({
        like,
        sender: toDiscoverableProfile(sender),
      });
    }

    return NextResponse.json({
      locked: false,
      totalCount: items.length,
      likes: items,
      subscriptionSummary: subSummary,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    await enforceRateLimit(auth.uid, "like", 40, 60);

    const body = (await req.json()) as {
      toUid?: string;
      targetType?: LikeTargetType;
      likeKind?: LikeKind;
      targetPhotoId?: string;
      targetPromptIndex?: number;
      targetMemeId?: string;
      reactionStyle?: string;
      comment?: string;
    };

    const toUid = (body.toUid || "").trim();
    if (!toUid || toUid === auth.uid) {
      throw new ApiAuthError("Invalid like recipient.", 400, "VALIDATION_ERROR");
    }

    const targetType: LikeTargetType =
      body.targetType &&
      ["profile", "photo", "prompt", "meme", "voice_prompt"].includes(
        body.targetType
      )
        ? body.targetType
        : "profile";

    const likeKind: LikeKind =
      body.likeKind && ["like", "super_like", "crush"].includes(body.likeKind)
        ? body.likeKind
        : "like";

    const reactionStyle = (body.reactionStyle || "").trim().slice(0, 120);
    const comment = (body.comment || "").trim().slice(0, 240);

    if (await isBlockedBetween(auth.uid, toUid)) {
      throw new ApiAuthError("Unable to interact with this user.", 403, "BLOCKED");
    }

    const db = getAdminDb();

    if (likeKind === "super_like") {
      const subSummary = await getEffectiveSubscription(auth.uid, auth.email);
      const allowance = subSummary.isPremium
        ? subSummary.config.monthlySuperLikeAllowance
        : 1;
      const used = Number(subSummary.subscription.superLikesUsedThisPeriod || 0);
      if (used >= allowance) {
        throw new ApiAuthError(
          `You have used all ${allowance} Super Likes for this period.`,
          403,
          "SUPER_LIKE_LIMIT"
        );
      }
      await db
        .collection("subscriptions")
        .doc(auth.uid)
        .set(
          { superLikesUsedThisPeriod: used + 1, updatedAt: new Date().toISOString() },
          { merge: true }
        );
    }

    const [viewerProfileSnap, targetUserSnap, targetProfileSnap, memeCtx] =
      await Promise.all([
        db.collection("profiles").doc(auth.uid).get(),
        db.collection("users").doc(toUid).get(),
        db.collection("profiles").doc(toUid).get(),
        getSharedMemeContext(auth.uid, toUid),
      ]);

    if (!targetUserSnap.exists || !targetProfileSnap.exists) {
      throw new ApiAuthError("Student profile not found.", 404, "NOT_FOUND");
    }

    const targetUser = targetUserSnap.data();
    const targetProfile = targetProfileSnap.data() as PublicProfile;
    const viewerProfile = viewerProfileSnap.data() as PublicProfile | undefined;

    if (targetUser?.suspended || !targetProfile.active || targetProfile.paused) {
      throw new ApiAuthError(
        "This profile is currently unavailable.",
        403,
        "UNAVAILABLE"
      );
    }

    if (targetProfile.campusId !== auth.campusId) {
      throw new ApiAuthError(
        "Cross-campus likes are not permitted.",
        403,
        "CAMPUS_FORBIDDEN"
      );
    }

    let targetPromptQuestion: string | undefined;
    let targetPromptAnswer: string | undefined;
    if (
      (targetType === "prompt" || targetType === "voice_prompt") &&
      typeof body.targetPromptIndex === "number" &&
      targetProfile.prompts?.[body.targetPromptIndex]
    ) {
      targetPromptQuestion =
        targetProfile.prompts[body.targetPromptIndex].prompt;
      targetPromptAnswer = targetProfile.prompts[body.targetPromptIndex].answer;
    }

    const likeId = `${auth.uid}__${toUid}`;
    const reverseLikeId = `${toUid}__${auth.uid}`;
    const pairMatchId = deterministicPairId(auth.uid, toUid);
    const memeNotif = pickMemeMatchNotification({
      sharedMemeCategories: memeCtx.sharedCategories,
      seed: pairMatchId,
    });

    const result = await db.runTransaction(async (tx) => {
      const likeRef = db.collection("likes").doc(likeId);
      const reverseRef = db.collection("likes").doc(reverseLikeId);
      const matchRef = db.collection("matches").doc(pairMatchId);

      const [existingLikeSnap, reverseSnap, matchSnap] = await Promise.all([
        tx.get(likeRef),
        tx.get(reverseRef),
        tx.get(matchRef),
      ]);

      if (matchSnap.exists && matchSnap.data()?.active === true) {
        throw new ApiAuthError(
          "You are already matched with this student.",
          409,
          "ALREADY_MATCHED"
        );
      }

      if (existingLikeSnap.exists && existingLikeSnap.data()?.status === "pending") {
        throw new ApiAuthError(
          "You have already sent a like to this student.",
          409,
          "DUPLICATE_LIKE"
        );
      }

      if (reverseSnap.exists && reverseSnap.data()?.status === "pending") {
        const matchInfo = await createMutualMatchInTransaction(tx, {
          uidA: auth.uid,
          uidB: toUid,
          campusId: auth.campusId,
          memeMatchHeadline: memeNotif.headline,
          memeIllustrationTag: memeNotif.illustrationTag,
        });

        tx.set(likeRef, {
          id: likeId,
          fromUid: auth.uid,
          toUid,
          campusId: auth.campusId,
          targetType,
          likeKind,
          ...(body.targetPhotoId ? { targetPhotoId: body.targetPhotoId } : {}),
          ...(body.targetMemeId ? { targetMemeId: body.targetMemeId } : {}),
          ...(typeof body.targetPromptIndex === "number"
            ? {
                targetPromptIndex: body.targetPromptIndex,
                targetPromptQuestion: targetPromptQuestion || "",
                targetPromptAnswer: targetPromptAnswer || "",
              }
            : {}),
          ...(reactionStyle ? { reactionStyle } : {}),
          ...(comment ? { comment } : {}),
          status: "accepted",
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        tx.update(reverseRef, {
          status: "accepted",
          updatedAt: FieldValue.serverTimestamp(),
        });

        return {
          matched: true,
          matchId: matchInfo.matchId,
          conversationId: matchInfo.conversationId,
          memeMatchHeadline: matchInfo.memeMatchHeadline,
          memeIllustrationTag: matchInfo.memeIllustrationTag,
          otherProfile: toDiscoverableProfile(targetProfile),
        };
      }

      tx.set(likeRef, {
        id: likeId,
        fromUid: auth.uid,
        toUid,
        campusId: auth.campusId,
        targetType,
        likeKind,
        ...(body.targetPhotoId ? { targetPhotoId: body.targetPhotoId } : {}),
        ...(body.targetMemeId ? { targetMemeId: body.targetMemeId } : {}),
        ...(typeof body.targetPromptIndex === "number"
          ? {
              targetPromptIndex: body.targetPromptIndex,
              targetPromptQuestion: targetPromptQuestion || "",
              targetPromptAnswer: targetPromptAnswer || "",
            }
          : {}),
        ...(reactionStyle ? { reactionStyle } : {}),
        ...(comment ? { comment } : {}),
        status: "pending",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });

      return { matched: false };
    });

    // If recipient has an active boost, increment likesGenerated
    if (
      targetProfile.activeBoostUntil &&
      new Date(targetProfile.activeBoostUntil).getTime() > Date.now()
    ) {
      db.collection("profileBoosts")
        .where("uid", "==", toUid)
        .get()
        .then((snap) => {
          const batch = db.batch();
          let updates = 0;
          snap.forEach((doc) => {
            if (doc.data()?.active === true) {
              batch.update(doc.ref, { likesGenerated: FieldValue.increment(1) });
              updates++;
            }
          });
          if (updates > 0) return batch.commit();
        })
        .catch(() => {});
    }

    if (result.matched && result.conversationId) {
      void dispatchMemeMatchNotifications({
        uidA: auth.uid,
        uidB: toUid,
        nameA: viewerProfile?.firstName || "A student",
        nameB: targetProfile.firstName,
        conversationId: result.conversationId,
        headline: result.memeMatchHeadline!,
        illustrationTag: result.memeIllustrationTag!,
      });
    }

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return handleApiError(err);
  }
}
