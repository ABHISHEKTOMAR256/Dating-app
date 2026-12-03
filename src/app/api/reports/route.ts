import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  enforceRateLimit,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    await enforceRateLimit(auth.uid, "report", 10, 300);

    const body = (await req.json()) as {
      reportedUid?: string;
      reason?: string;
      details?: string;
      alsoBlock?: boolean;
    };

    const reportedUid = (body.reportedUid || "").trim();
    const reason = (body.reason || "").trim().slice(0, 140);
    const details = (body.details || "").trim().slice(0, 500);

    if (!reportedUid || reportedUid === auth.uid || !reason) {
      throw new ApiAuthError(
        "Please provide a valid report reason.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const db = getAdminDb();
    const reportRef = db.collection("reports").doc();

    await reportRef.set({
      id: reportRef.id,
      reporterUid: auth.uid,
      reportedUid,
      campusId: auth.campusId,
      reason,
      details,
      status: "open",
      createdAt: FieldValue.serverTimestamp(),
    });

    if (body.alsoBlock) {
      await db
        .collection("blocks")
        .doc(`${auth.uid}__${reportedUid}`)
        .set({
          id: `${auth.uid}__${reportedUid}`,
          blockerUid: auth.uid,
          blockedUid: reportedUid,
          createdAt: FieldValue.serverTimestamp(),
        });
    }

    return NextResponse.json({ ok: true, reportId: reportRef.id });
  } catch (err) {
    return handleApiError(err);
  }
}
