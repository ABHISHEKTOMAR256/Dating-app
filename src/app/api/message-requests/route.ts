import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  enforceRateLimit,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import {
  deterministicPairId,
  getBlockedUidSet,
  isBlockedBetween,
  toMillis,
} from "@/lib/server/match-helpers";
import { isMutualCandidate } from "@/lib/server/matching";
import { toAliasProfile, toDiscoverableProfile } from "@/lib/server/sanitize";
import type { PublicProfile, UserPreferences } from "@/lib/types";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();

    const [incomingSnap, blockedSet] = await Promise.all([
      db
        .collection("messageRequests")
        .where("toUid", "==", auth.uid)
        .get(),
      getBlockedUidSet(auth.uid),
    ]);

    const requests = incomingSnap.docs
      .filter((doc) => doc.data()?.status === "pending")
      .sort(
        (a, b) => toMillis(b.data()?.createdAt) - toMillis(a.data()?.createdAt)
      )
      .slice(0, 40)
      .map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          fromUid: String(d.fromUid),
          toUid: String(d.toUid),
          campusId: String(d.campusId),
          text: String(d.text || ""),
          viaIncognito: Boolean(d.viaIncognito),
          fromAlias: d.fromAlias ? String(d.fromAlias) : undefined,
          status: d.status,
          createdAt: d.createdAt?.toDate?.()?.toISOString?.() || "",
          updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || "",
        };
      })
      .filter((r) => !blockedSet.has(r.fromUid));

    if (requests.length === 0) {
      return NextResponse.json({ requests: [] });
    }

    const senderSnaps = await db.getAll(
      ...requests.map((r) => db.collection("profiles").doc(r.fromUid))
    );
    const profileMap = new Map<string, PublicProfile>();
    senderSnaps.forEach((s) => {
      if (s.exists) profileMap.set(s.id, s.data() as PublicProfile);
    });

    const enriched = requests
      .map((r) => {
        const profile = profileMap.get(r.fromUid);
        if (!profile || !profile.active || profile.campusId !== auth.campusId) {
          return null;
        }
        return {
          ...r,
          senderProfile: r.viaIncognito
            ? toAliasProfile(profile, r.fromAlias || "Campus Mystery")
            : toDiscoverableProfile(profile),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return NextResponse.json({ requests: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    await enforceRateLimit(auth.uid, "message_request", 10, 300);

    const body = (await req.json()) as {
      toUid?: string;
      text?: string;
      viaIncognito?: boolean;
    };

    const toUid = (body.toUid || "").trim();
    const text = (body.text || "").trim().slice(0, 600);

    if (!toUid || toUid === auth.uid || !text) {
      throw new ApiAuthError(
        "Please provide a valid recipient and message text.",
        400,
        "VALIDATION_ERROR"
      );
    }

    if (await isBlockedBetween(auth.uid, toUid)) {
      throw new ApiAuthError("Unable to send request.", 403, "BLOCKED");
    }

    const db = getAdminDb();
    const [senderProfileSnap, senderPrefsSnap, targetProfileSnap, targetPrefsSnap, targetUserSnap] =
      await Promise.all([
        db.collection("profiles").doc(auth.uid).get(),
        db.collection("preferences").doc(auth.uid).get(),
        db.collection("profiles").doc(toUid).get(),
        db.collection("preferences").doc(toUid).get(),
        db.collection("users").doc(toUid).get(),
      ]);

    if (!senderProfileSnap.exists || !targetProfileSnap.exists) {
      throw new ApiAuthError("Recipient profile not found.", 404, "NOT_FOUND");
    }

    const senderProfile = senderProfileSnap.data() as PublicProfile;
    const senderPrefs = senderPrefsSnap.data() as UserPreferences;
    const targetProfile = targetProfileSnap.data() as PublicProfile;
    const targetPrefs = targetPrefsSnap.data() as UserPreferences;

    if (targetUserSnap.data()?.suspended || targetPrefs?.allowMessageRequests === false) {
      throw new ApiAuthError(
        "This student is not accepting message requests.",
        403,
        "REQUESTS_DISABLED"
      );
    }

    // Respect mutual dating preferences, dealbreakers, and campus isolation
    const candidateClean = { ...targetProfile, incognitoMode: false };
    const senderClean = { ...senderProfile, incognitoMode: false };
    if (
      !isMutualCandidate(senderClean, senderPrefs, candidateClean, targetPrefs)
    ) {
      throw new ApiAuthError(
        "Message request does not meet mutual preference or campus criteria.",
        403,
        "PREFERENCE_MISMATCH"
      );
    }

    const reqId = `${auth.uid}__${toUid}`;
    const existingSnap = await db.collection("messageRequests").doc(reqId).get();
    if (existingSnap.exists) {
      const st = existingSnap.data()?.status;
      if (st === "pending") {
        throw new ApiAuthError(
          "You can only send one initial message request until they respond.",
          409,
          "ONE_MESSAGE_LIMIT"
        );
      }
      if (st === "declined" || st === "ignored") {
        // Do not disclose that recipient rejected; silently block repeat attempts
        return NextResponse.json({ ok: true, queued: true });
      }
    }

    const viaIncognito = Boolean(
      body.viaIncognito || senderProfile.incognitoMode
    );
    const alias =
      senderProfile.incognitoAlias ||
      `Campus Mystery #${auth.uid.slice(0, 4).toUpperCase()}`;

    await db.collection("messageRequests").doc(reqId).set({
      id: reqId,
      fromUid: auth.uid,
      toUid,
      campusId: auth.campusId,
      text,
      viaIncognito,
      ...(viaIncognito ? { fromAlias: alias } : {}),
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const body = (await req.json()) as {
      requestId?: string;
      action?: "accept" | "decline" | "ignore";
    };

    const requestId = (body.requestId || "").trim();
    const action = body.action;
    if (!requestId || !action || !["accept", "decline", "ignore"].includes(action)) {
      throw new ApiAuthError("Invalid action.", 400, "VALIDATION_ERROR");
    }

    const db = getAdminDb();
    const reqRef = db.collection("messageRequests").doc(requestId);
    const reqSnap = await reqRef.get();

    if (!reqSnap.exists || reqSnap.data()?.toUid !== auth.uid) {
      throw new ApiAuthError("Message request not found.", 404, "NOT_FOUND");
    }

    const reqData = reqSnap.data()!;
    if (action === "decline" || action === "ignore") {
      await reqRef.update({
        status: action === "decline" ? "declined" : "ignored",
        updatedAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ ok: true });
    }

    // Accept -> Create conversation in General (if Incognito alias) or Primary
    const senderUid = String(reqData.fromUid);
    const convId = deterministicPairId(auth.uid, senderUid);
    const sorted = [auth.uid, senderUid].sort() as [string, string];
    const channel = reqData.viaIncognito ? "general" : "primary";

    await db.runTransaction(async (tx) => {
      const convRef = db.collection("conversations").doc(convId);
      const convSnap = await tx.get(convRef);
      const msgRef = db.collection("messages").doc();

      tx.update(reqRef, {
        status: "accepted",
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (!convSnap.exists) {
        tx.set(convRef, {
          id: convId,
          matchId: convId,
          participants: sorted,
          campusId: auth.campusId,
          channel,
          active: true,
          ...(reqData.viaIncognito
            ? {
                aliases: {
                  [senderUid]: reqData.fromAlias || "Campus Mystery",
                },
                identityRevealedBy: [auth.uid],
              }
            : {}),
          lastMessageText: String(reqData.text || "").slice(0, 120),
          lastMessageSenderId: senderUid,
          lastMessageAt: FieldValue.serverTimestamp(),
          unreadCounts: { [auth.uid]: 0, [senderUid]: 0 },
          typing: { [auth.uid]: false, [senderUid]: false },
          lastReadAt: {},
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }

      tx.set(msgRef, {
        id: msgRef.id,
        conversationId: convId,
        participants: sorted,
        senderId: senderUid,
        type: "text",
        text: String(reqData.text || ""),
        reactions: {},
        deleted: false,
        readBy: [senderUid, auth.uid],
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    return NextResponse.json({ ok: true, conversationId: convId, channel });
  } catch (err) {
    return handleApiError(err);
  }
}
