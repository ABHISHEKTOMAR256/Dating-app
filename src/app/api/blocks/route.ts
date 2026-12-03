import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import {
  deterministicPairId,
  getSanitizedProfileMap,
} from "@/lib/server/match-helpers";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();
    const snap = await db
      .collection("blocks")
      .where("blockerUid", "==", auth.uid)
      .get();

    const blockedUids = snap.docs
      .map((d) => String(d.data()?.blockedUid || ""))
      .filter(Boolean);

    const profileMap = await getSanitizedProfileMap(blockedUids);
    const blocked = blockedUids.map((uid) => {
      const p = profileMap.get(uid);
      return {
        uid,
        firstName: p?.firstName || "Student",
        age: p?.age || null,
        photo: p?.photos?.[0] || null,
      };
    });

    return NextResponse.json({ blocked });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const body = (await req.json()) as { targetUid?: string };
    const targetUid = (body.targetUid || "").trim();

    if (!targetUid || targetUid === auth.uid) {
      throw new ApiAuthError("Invalid user to block.", 400, "VALIDATION_ERROR");
    }

    const db = getAdminDb();
    const docId = `${auth.uid}__${targetUid}`;
    const blockRef = db.collection("blocks").doc(docId);
    const blockedUsersRef = db.collection("blockedUsers").doc(docId);
    const matchId = deterministicPairId(auth.uid, targetUid);

    await db.runTransaction(async (tx) => {
      const matchRef = db.collection("matches").doc(matchId);
      const convRef = db.collection("conversations").doc(matchId);
      const likeAB = db.collection("likes").doc(`${auth.uid}__${targetUid}`);
      const likeBA = db.collection("likes").doc(`${targetUid}__${auth.uid}`);

      const [matchSnap, convSnap, likeABSnap, likeBASnap] = await Promise.all([
        tx.get(matchRef),
        tx.get(convRef),
        tx.get(likeAB),
        tx.get(likeBA),
      ]);

      const payload = {
        id: docId,
        blockerUid: auth.uid,
        blockedUid: targetUid,
        createdAt: FieldValue.serverTimestamp(),
      };
      tx.set(blockRef, payload);
      tx.set(blockedUsersRef, payload);

      if (matchSnap.exists) {
        tx.update(matchRef, {
          active: false,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      if (convSnap.exists) {
        tx.update(convRef, {
          active: false,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      if (likeABSnap.exists && likeABSnap.data()?.status === "pending") {
        tx.update(likeAB, {
          status: "declined",
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      if (likeBASnap.exists && likeBASnap.data()?.status === "pending") {
        tx.update(likeBA, {
          status: "declined",
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const url = new URL(req.url);
    const targetUid = (url.searchParams.get("targetUid") || "").trim();

    if (!targetUid) {
      throw new ApiAuthError("Missing targetUid.", 400, "VALIDATION_ERROR");
    }

    const db = getAdminDb();
    const docId = `${auth.uid}__${targetUid}`;
    await Promise.all([
      db.collection("blocks").doc(docId).delete(),
      db.collection("blockedUsers").doc(docId).delete(),
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
