import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { CURATED_MEMES } from "@/lib/memes-catalog";
import {
  ApiAuthError,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import { isBlockedBetween, toMillis } from "@/lib/server/match-helpers";
import {
  getCampusDayKey,
  updateSharedStreakForMessage,
} from "@/lib/server/streaks";
import type { MessageReplyPreview, SharedPlacePayload } from "@/lib/types";

export const dynamic = "force-dynamic";

async function markUnreadMessagesInConversation(
  db: FirebaseFirestore.Firestore,
  conversationId: string,
  readerUid: string
) {
  const prefsSnap = await db.collection("preferences").doc(readerUid).get();
  const allowReadReceipts = prefsSnap.data()?.showReadReceipts !== false;
  if (!allowReadReceipts) return;

  const unreadMsgs = await db
    .collection("messages")
    .where("conversationId", "==", conversationId)
    .get();

  const unreadDocs = unreadMsgs.docs.filter((doc) => {
    const readBy = (doc.data()?.readBy || []) as string[];
    return !readBy.includes(readerUid);
  });

  for (let i = 0; i < unreadDocs.length; i += 400) {
    const batch = db.batch();
    unreadDocs.slice(i, i + 400).forEach((doc) => {
      batch.update(doc.ref, {
        readBy: FieldValue.arrayUnion(readerUid),
      });
    });
    await batch.commit();
  }
}

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();
    const url = new URL(req.url);
    const conversationId = (url.searchParams.get("conversationId") || "").trim();

    if (!conversationId) {
      const convSnap = await db
        .collection("conversations")
        .where("participants", "array-contains", auth.uid)
        .get();

      const conversations = convSnap.docs
        .filter((doc) => doc.data()?.active === true)
        .sort(
          (a, b) => toMillis(b.data()?.updatedAt) - toMillis(a.data()?.updatedAt)
        )
        .map((doc) => {
          const d = doc.data();
          return {
            id: doc.id,
            matchId: String(d.matchId || doc.id),
            participants: d.participants as [string, string],
            campusId: String(d.campusId || ""),
            channel: d.channel || "primary",
            active: Boolean(d.active),
            aliases: d.aliases || {},
            identityRevealedBy: d.identityRevealedBy || [],
            lastMessageText: d.lastMessageText || "",
            lastMessageSenderId: d.lastMessageSenderId || "",
            lastMessageAt: d.lastMessageAt?.toDate?.()?.toISOString?.() || "",
            unreadCounts: d.unreadCounts || {},
            typing: d.typing || {},
            lastReadAt: d.lastReadAt || {},
            updatedAt: d.updatedAt?.toDate?.()?.toISOString?.() || "",
          };
        });

      return NextResponse.json({ conversations });
    }

    const [convSnap, msgSnap] = await Promise.all([
      db.collection("conversations").doc(conversationId).get(),
      db.collection("messages").where("conversationId", "==", conversationId).get(),
    ]);
    if (!convSnap.exists) {
      throw new ApiAuthError("Conversation not found.", 404, "NOT_FOUND");
    }
    const participants = (convSnap.data()?.participants || []) as string[];
    if (!participants.includes(auth.uid)) {
      throw new ApiAuthError("Access denied.", 403, "FORBIDDEN");
    }

    const messages = msgSnap.docs
      .sort(
        (a, b) => toMillis(a.data()?.createdAt) - toMillis(b.data()?.createdAt)
      )
      .map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          conversationId: d.conversationId,
          participants: d.participants,
          senderId: d.senderId,
          type: d.type || "text",
          text: d.text || "",
          mediaPath: d.mediaPath,
          memeId: d.memeId,
          placePayload: d.placePayload,
          replyTo: d.replyTo,
          reactions: d.reactions || {},
          deleted: Boolean(d.deleted),
          readBy: d.readBy || [],
          createdAt: d.createdAt?.toDate?.()?.toISOString?.() || "",
        };
      });

    return NextResponse.json(
      { messages },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);

    const body = (await req.json()) as {
      conversationId?: string;
      type?: "text" | "campus_place" | "image" | "voice" | "meme";
      text?: string;
      mediaPath?: string;
      memeId?: string;
      replyTo?: MessageReplyPreview;
      placePayload?: SharedPlacePayload;
    };

    const conversationId = (body.conversationId || "").trim();
    const msgType =
      body.type &&
      ["text", "campus_place", "image", "voice", "meme"].includes(body.type)
        ? body.type
        : "text";
    const text = (body.text || "").trim().slice(0, 1500);

    if (!conversationId) {
      throw new ApiAuthError("Conversation ID is required.", 400, "VALIDATION_ERROR");
    }

    if (msgType === "text" && !text) {
      throw new ApiAuthError("Message cannot be empty.", 400, "VALIDATION_ERROR");
    }

    if (
      (msgType === "image" || msgType === "voice") &&
      (!body.mediaPath || !body.mediaPath.startsWith(`chat/${conversationId}/`))
    ) {
      throw new ApiAuthError("Invalid chat media path.", 400, "VALIDATION_ERROR");
    }

    if (msgType === "meme") {
      const exists = CURATED_MEMES.some((m) => m.id === body.memeId);
      if (!exists) {
        throw new ApiAuthError("Invalid meme reference.", 400, "VALIDATION_ERROR");
      }
    }

    if (
      msgType === "campus_place" &&
      (!body.placePayload?.placeId ||
        !body.placePayload?.name ||
        typeof body.placePayload.lat !== "number" ||
        typeof body.placePayload.lng !== "number")
    ) {
      throw new ApiAuthError(
        "Invalid campus meeting spot payload.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const db = getAdminDb();
    const convRef = db.collection("conversations").doc(conversationId);
    const convSnap = await convRef.get();

    if (!convSnap.exists) {
      throw new ApiAuthError("Conversation not found.", 404, "NOT_FOUND");
    }

    const convData = convSnap.data()!;
    const participants = (convData.participants || []) as [string, string];

    if (!participants.includes(auth.uid) || convData.active !== true) {
      throw new ApiAuthError(
        "Only active conversation participants can send messages.",
        403,
        "FORBIDDEN"
      );
    }

    const recipientUid = participants.find((u) => u !== auth.uid) || "";
    if (!recipientUid || (await isBlockedBetween(auth.uid, recipientUid))) {
      throw new ApiAuthError("Messaging unavailable.", 403, "BLOCKED");
    }

    const memeObj =
      msgType === "meme"
        ? CURATED_MEMES.find((m) => m.id === body.memeId)
        : null;

    const previewText =
      msgType === "campus_place"
        ? `📍 Suggested spot: ${body.placePayload!.name}`
        : msgType === "image"
        ? text || "📷 Sent a photo"
        : msgType === "voice"
        ? "🎤 Voice message"
        : msgType === "meme"
        ? `😂 Shared meme: ${memeObj?.title || "Campus Meme"}`
        : text;

    const msgRef = db.collection("messages").doc();
    const nowIso = new Date().toISOString();
    const replyPayload = body.replyTo?.messageId
      ? {
          messageId: body.replyTo.messageId,
          senderId: body.replyTo.senderId,
          text: String(body.replyTo.text || "").slice(0, 120),
        }
      : undefined;

    const campusDay = getCampusDayKey();
    await db.runTransaction(async (transaction) => {
      const latestSnapshot = await transaction.get(convRef);
      const latestConversation = latestSnapshot.data();
      const latestParticipants = (latestConversation?.participants || []) as [
        string,
        string,
      ];
      if (
        !latestSnapshot.exists ||
        latestConversation?.active !== true ||
        !latestParticipants.includes(auth.uid) ||
        !latestParticipants.includes(recipientUid)
      ) {
        throw new ApiAuthError(
          "Only active conversation participants can send messages.",
          403,
          "FORBIDDEN"
        );
      }

      const sharedStreak =
        latestConversation.channel === "primary"
          ? updateSharedStreakForMessage(
              latestConversation,
              auth.uid,
              recipientUid,
              campusDay
            )
          : null;

      transaction.set(msgRef, {
        id: msgRef.id,
        conversationId,
        participants: latestParticipants,
        senderId: auth.uid,
        type: msgType,
        text: previewText,
        ...(body.mediaPath ? { mediaPath: body.mediaPath } : {}),
        ...(body.memeId ? { memeId: body.memeId } : {}),
        ...(msgType === "campus_place" ? { placePayload: body.placePayload } : {}),
        ...(replyPayload ? { replyTo: replyPayload } : {}),
        reactions: {},
        deleted: false,
        readBy: [auth.uid],
        createdAt: FieldValue.serverTimestamp(),
      });

      transaction.update(convRef, {
        lastMessageText: previewText.slice(0, 120),
        lastMessageSenderId: auth.uid,
        lastMessageAt: FieldValue.serverTimestamp(),
        [`unreadCounts.${recipientUid}`]: FieldValue.increment(1),
        [`unreadCounts.${auth.uid}`]: 0,
        [`typing.${auth.uid}`]: false,
        updatedAt: FieldValue.serverTimestamp(),
        ...(sharedStreak || {}),
      });
    });

    return NextResponse.json({
      ok: true,
      messageId: msgRef.id,
      message: {
        id: msgRef.id,
        conversationId,
        participants,
        senderId: auth.uid,
        type: msgType,
        text: previewText,
        ...(body.mediaPath ? { mediaPath: body.mediaPath } : {}),
        ...(body.memeId ? { memeId: body.memeId } : {}),
        ...(msgType === "campus_place" ? { placePayload: body.placePayload } : {}),
        ...(replyPayload ? { replyTo: replyPayload } : {}),
        reactions: {},
        deleted: false,
        readBy: [auth.uid],
        createdAt: nowIso,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const body = (await req.json()) as {
      conversationId?: string;
      markRead?: boolean;
      typing?: boolean;
      messageId?: string;
      reactionEmoji?: string | null;
      deleteMessage?: boolean;
      revealIdentity?: boolean;
      moveToPrimary?: boolean;
    };

    const conversationId = (body.conversationId || "").trim();
    if (!conversationId) {
      throw new ApiAuthError("Conversation ID is required.", 400, "VALIDATION_ERROR");
    }

    const db = getAdminDb();
    const convRef = db.collection("conversations").doc(conversationId);
    const convSnap = await convRef.get();

    if (!convSnap.exists) {
      throw new ApiAuthError("Conversation not found.", 404, "NOT_FOUND");
    }

    const convData = convSnap.data()!;
    const participants = (convData.participants || []) as string[];
    if (!participants.includes(auth.uid)) {
      throw new ApiAuthError("Access denied.", 403, "FORBIDDEN");
    }

    // Message-level actions: reaction or soft-delete own message
    if (body.messageId) {
      const msgRef = db.collection("messages").doc(body.messageId);
      const msgSnap = await msgRef.get();
      if (!msgSnap.exists || msgSnap.data()?.conversationId !== conversationId) {
        throw new ApiAuthError("Message not found.", 404, "NOT_FOUND");
      }

      if (body.deleteMessage) {
        if (msgSnap.data()?.senderId !== auth.uid) {
          throw new ApiAuthError(
            "You can only delete your own messages.",
            403,
            "FORBIDDEN"
          );
        }
        await msgRef.update({
          deleted: true,
          text: "Message deleted",
          mediaPath: FieldValue.delete(),
        });
        return NextResponse.json({ ok: true });
      }

      if (body.reactionEmoji !== undefined) {
        if (body.reactionEmoji === null || body.reactionEmoji === "") {
          await msgRef.update({
            [`reactions.${auth.uid}`]: FieldValue.delete(),
          });
        } else {
          await msgRef.update({
            [`reactions.${auth.uid}`]: String(body.reactionEmoji).slice(0, 8),
          });
        }
        return NextResponse.json({ ok: true });
      }
    }

    // General Incognito alias reveal (requires mutual consent)
    if (body.revealIdentity) {
      const revealed = Array.from(
        new Set([...(convData.identityRevealedBy || []), auth.uid])
      );
      const bothRevealed = participants.every((p) => revealed.includes(p));
      await convRef.update({
        identityRevealedBy: revealed,
        ...(bothRevealed ? { channel: "primary" } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({
        ok: true,
        identityRevealedBy: revealed,
        bothRevealed,
      });
    }

    if (body.moveToPrimary) {
      await convRef.update({
        channel: "primary",
        updatedAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ ok: true });
    }

    const updates: Record<string, unknown> = {};
    if (typeof body.typing === "boolean") {
      updates[`typing.${auth.uid}`] = body.typing;
    }

    if (body.markRead) {
      updates[`unreadCounts.${auth.uid}`] = 0;
      updates[`lastReadAt.${auth.uid}`] = FieldValue.serverTimestamp();
      await markUnreadMessagesInConversation(db, conversationId, auth.uid);
    }

    if (Object.keys(updates).length > 0) {
      await convRef.update(updates);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
