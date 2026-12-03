import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  enforceRateLimit,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import { toMillis } from "@/lib/server/match-helpers";
import { getEffectiveSubscription } from "@/lib/server/subscription";

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    await enforceRateLimit(auth.uid, "pass", 80, 60);

    const body = (await req.json()) as { targetUid?: string };
    const targetUid = (body.targetUid || "").trim();

    if (!targetUid || targetUid === auth.uid) {
      throw new ApiAuthError("Invalid target profile.", 400, "VALIDATION_ERROR");
    }

    const db = getAdminDb();
    await db
      .collection("passes")
      .doc(`${auth.uid}__${targetUid}`)
      .set({
        fromUid: auth.uid,
        toUid: targetUid,
        campusId: auth.campusId,
        createdAt: FieldValue.serverTimestamp(),
      });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Undo Skip (Reconsider skipped profiles) - Premium feature.
 */
export async function DELETE(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const sub = await getEffectiveSubscription(auth.uid, auth.email);
    if (!sub.isPremium) {
      throw new ApiAuthError(
        "Reconsidering skipped profiles requires Campus Premium.",
        403,
        "PREMIUM_REQUIRED"
      );
    }

    const url = new URL(req.url);
    const targetUid = (url.searchParams.get("targetUid") || "").trim();
    const db = getAdminDb();

    if (targetUid) {
      await db.collection("passes").doc(`${auth.uid}__${targetUid}`).delete();
      return NextResponse.json({ ok: true, cleared: 1 });
    }

    // Undo most recent skipped profile
    const snap = await db
      .collection("passes")
      .where("fromUid", "==", auth.uid)
      .get();

    if (snap.empty) {
      return NextResponse.json({ ok: true, cleared: 0 });
    }

    const doc = [...snap.docs].sort(
      (a, b) => toMillis(b.data()?.createdAt) - toMillis(a.data()?.createdAt)
    )[0];
    const restoredUid = doc.data()?.toUid;
    await doc.ref.delete();

    return NextResponse.json({ ok: true, cleared: 1, restoredUid });
  } catch (err) {
    return handleApiError(err);
  }
}
