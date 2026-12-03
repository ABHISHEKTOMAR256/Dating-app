import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ matchId: string }> }
) {
  try {
    const auth = await verifyStudentRequest(req);
    const { matchId } = await context.params;
    const db = getAdminDb();

    const matchRef = db.collection("matches").doc(matchId);
    const convRef = db.collection("conversations").doc(matchId);

    await db.runTransaction(async (tx) => {
      const matchSnap = await tx.get(matchRef);
      if (!matchSnap.exists) {
        throw new ApiAuthError("Match not found.", 404, "NOT_FOUND");
      }

      const users = (matchSnap.data()?.users || []) as string[];
      if (!users.includes(auth.uid)) {
        throw new ApiAuthError("Not authorized to unmatch.", 403, "FORBIDDEN");
      }

      const otherUid = users.find((u) => u !== auth.uid);

      tx.update(matchRef, {
        active: false,
        unmatchedBy: auth.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });

      tx.set(
        convRef,
        {
          active: false,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      if (otherUid) {
        const passRef = db.collection("passes").doc(`${auth.uid}__${otherUid}`);
        tx.set(passRef, {
          fromUid: auth.uid,
          toUid: otherUid,
          campusId: auth.campusId,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
