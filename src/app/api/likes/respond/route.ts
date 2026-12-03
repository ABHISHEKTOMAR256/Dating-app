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
  getSharedMemeContext,
  isBlockedBetween,
} from "@/lib/server/match-helpers";
import { toDiscoverableProfile } from "@/lib/server/sanitize";
import type { PublicProfile } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    await enforceRateLimit(auth.uid, "like_respond", 50, 60);

    const body = (await req.json()) as {
      likeId?: string;
      action?: "accept" | "decline";
    };

    const likeId = (body.likeId || "").trim();
    const action = body.action;

    if (!likeId || (action !== "accept" && action !== "decline")) {
      throw new ApiAuthError("Invalid response payload.", 400, "VALIDATION_ERROR");
    }

    const db = getAdminDb();
    const likeRef = db.collection("likes").doc(likeId);
    const preSnap = await likeRef.get();
    if (!preSnap.exists) {
      throw new ApiAuthError("Like record not found.", 404, "NOT_FOUND");
    }
    const preSenderUid = String(preSnap.data()?.fromUid || "");
    const [memeCtx, viewerProfileSnap] = await Promise.all([
      getSharedMemeContext(auth.uid, preSenderUid),
      db.collection("profiles").doc(auth.uid).get(),
    ]);
    const memeNotif = pickMemeMatchNotification({
      sharedMemeCategories: memeCtx.sharedCategories,
      seed: deterministicPairId(auth.uid, preSenderUid),
    });

    const result = await db.runTransaction(async (tx) => {
      const likeSnap = await tx.get(likeRef);
      if (!likeSnap.exists) {
        throw new ApiAuthError("Like record not found.", 404, "NOT_FOUND");
      }

      const likeData = likeSnap.data()!;
      if (likeData.toUid !== auth.uid) {
        throw new ApiAuthError(
          "You are not authorized to respond to this like.",
          403,
          "FORBIDDEN"
        );
      }

      if (likeData.status !== "pending") {
        throw new ApiAuthError(
          "This like has already been responded to.",
          409,
          "ALREADY_HANDLED"
        );
      }

      const senderUid = String(likeData.fromUid);
      if (await isBlockedBetween(auth.uid, senderUid)) {
        throw new ApiAuthError("Interaction unavailable.", 403, "BLOCKED");
      }

      if (action === "decline") {
        tx.update(likeRef, {
          status: "declined",
          updatedAt: FieldValue.serverTimestamp(),
        });

        const passRef = db.collection("passes").doc(`${auth.uid}__${senderUid}`);
        tx.set(passRef, {
          fromUid: auth.uid,
          toUid: senderUid,
          campusId: auth.campusId,
          createdAt: FieldValue.serverTimestamp(),
        });

        return { matched: false, action: "declined" };
      }

      const [senderUserSnap, senderProfileSnap] = await Promise.all([
        tx.get(db.collection("users").doc(senderUid)),
        tx.get(db.collection("profiles").doc(senderUid)),
      ]);

      if (!senderUserSnap.exists || !senderProfileSnap.exists) {
        throw new ApiAuthError("Student profile no longer exists.", 404, "NOT_FOUND");
      }

      const senderUser = senderUserSnap.data();
      const senderProfile = senderProfileSnap.data() as PublicProfile;

      if (
        senderUser?.suspended ||
        !senderProfile.active ||
        senderProfile.campusId !== auth.campusId
      ) {
        throw new ApiAuthError(
          "Unable to match with this account.",
          403,
          "UNAVAILABLE"
        );
      }

      const matchInfo = await createMutualMatchInTransaction(tx, {
        uidA: auth.uid,
        uidB: senderUid,
        campusId: auth.campusId,
        memeMatchHeadline: memeNotif.headline,
        memeIllustrationTag: memeNotif.illustrationTag,
      });

      tx.update(likeRef, {
        status: "accepted",
        updatedAt: FieldValue.serverTimestamp(),
      });

      const reverseLikeRef = db
        .collection("likes")
        .doc(`${auth.uid}__${senderUid}`);
      const reverseSnap = await tx.get(reverseLikeRef);
      if (reverseSnap.exists && reverseSnap.data()?.status === "pending") {
        tx.update(reverseLikeRef, {
          status: "accepted",
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      return {
        matched: true,
        action: "accepted",
        senderUid,
        matchId: matchInfo.matchId,
        conversationId: matchInfo.conversationId,
        memeMatchHeadline: matchInfo.memeMatchHeadline,
        memeIllustrationTag: matchInfo.memeIllustrationTag,
        otherProfile: toDiscoverableProfile(senderProfile),
      };
    });

    if (result.matched && result.conversationId && result.otherProfile) {
      const viewerProfile = viewerProfileSnap.data() as PublicProfile | undefined;
      void dispatchMemeMatchNotifications({
        uidA: auth.uid,
        uidB: result.otherProfile.uid,
        nameA: viewerProfile?.firstName || "A student",
        nameB: result.otherProfile.firstName,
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
