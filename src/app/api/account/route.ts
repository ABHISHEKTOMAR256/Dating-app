import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminAuth, getAdminDb, getAdminStorage } from "@/lib/firebase/admin";
import {
  handleApiError,
  SESSION_COOKIE_NAME,
  verifyStudentRequest,
} from "@/lib/server/auth";

export async function DELETE(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowUnverified: true,
      allowIncompleteOnboarding: true,
    });

    const db = getAdminDb();
    const uid = auth.uid;

    // 1. Record retryable deletion workflow & immediately hide profile from discovery
    const delRef = db.collection("deletionRequests").doc(uid);
    await delRef.set({
      uid,
      status: "processing",
      requestedAt: FieldValue.serverTimestamp(),
    });

    await db
      .collection("profiles")
      .doc(uid)
      .set({ active: false, paused: true }, { merge: true })
      .catch(() => {});

    // 2. Cancel active subscription & prevent future renewal
    await db
      .collection("subscriptions")
      .doc(uid)
      .set(
        {
          status: "cancelled",
          autopayAuthorized: false,
          cancelAtPeriodEnd: true,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      )
      .catch(() => {});

    // 3. Delete photos, voice notes, and verification files from Cloud Storage
    try {
      const bucket = getAdminStorage().bucket();
      await Promise.all([
        bucket.deleteFiles({ prefix: `users/${uid}/photos/` }),
        bucket.deleteFiles({ prefix: `users/${uid}/voice/` }),
        bucket.deleteFiles({ prefix: `users/${uid}/verification/` }),
      ]);
    } catch {
      // Storage bucket may be unprovisioned in Spark mode
    }

    // 4. Clean up Firestore user data & anonymize personal identifiers in shared messages
    const [
      matchesSnap,
      convsSnap,
      sentMsgsSnap,
      likesFrom,
      likesTo,
      passesFrom,
      blocksFrom,
      blocksTo,
      memeReactionsSnap,
      notificationsSnap,
      boostsSnap,
      reqFrom,
      reqTo,
      mediaSnap,
    ] = await Promise.all([
      db.collection("matches").where("users", "array-contains", uid).get(),
      db
        .collection("conversations")
        .where("participants", "array-contains", uid)
        .get(),
      db.collection("messages").where("senderId", "==", uid).get(),
      db.collection("likes").where("fromUid", "==", uid).get(),
      db.collection("likes").where("toUid", "==", uid).get(),
      db.collection("passes").where("fromUid", "==", uid).get(),
      db.collection("blocks").where("blockerUid", "==", uid).get(),
      db.collection("blocks").where("blockedUid", "==", uid).get(),
      db.collection("memeReactions").where("uid", "==", uid).get(),
      db.collection("notifications").where("uid", "==", uid).get(),
      db.collection("profileBoosts").where("uid", "==", uid).get(),
      db.collection("messageRequests").where("fromUid", "==", uid).get(),
      db.collection("messageRequests").where("toUid", "==", uid).get(),
      db.collection("media_objects").where("ownerUid", "==", uid).get(),
    ]);

    const batch = db.batch();
    matchesSnap.forEach((d) =>
      batch.update(d.ref, {
        active: false,
        updatedAt: FieldValue.serverTimestamp(),
      })
    );
    convsSnap.forEach((d) =>
      batch.update(d.ref, {
        active: false,
        updatedAt: FieldValue.serverTimestamp(),
      })
    );
    sentMsgsSnap.forEach((d) =>
      batch.update(d.ref, {
        senderId: "deleted_user",
        mediaPath: FieldValue.delete(),
      })
    );

    likesFrom.forEach((d) => batch.delete(d.ref));
    likesTo.forEach((d) => batch.delete(d.ref));
    passesFrom.forEach((d) => batch.delete(d.ref));
    blocksFrom.forEach((d) => batch.delete(d.ref));
    blocksTo.forEach((d) => batch.delete(d.ref));
    memeReactionsSnap.forEach((d) => batch.delete(d.ref));
    notificationsSnap.forEach((d) => batch.delete(d.ref));
    boostsSnap.forEach((d) => batch.delete(d.ref));
    reqFrom.forEach((d) => batch.delete(d.ref));
    reqTo.forEach((d) => batch.delete(d.ref));
    mediaSnap.forEach((d) => batch.delete(d.ref));

    batch.delete(db.collection("profiles").doc(uid));
    batch.delete(db.collection("profilePrompts").doc(uid));
    batch.delete(db.collection("preferences").doc(uid));
    batch.delete(db.collection("verificationStatus").doc(uid));
    batch.delete(db.collection("users").doc(uid));

    batch.set(
      delRef,
      {
        uid,
        status: "completed",
        completedAt: FieldValue.serverTimestamp(),
        retainedRecordsNote:
          "Anonymized payment receipts and safety/security audit references may be retained per legal/anti-abuse policy.",
      },
      { merge: true }
    );

    await batch.commit();

    // 5. Delete Firebase Authentication user
    await getAdminAuth().deleteUser(uid);

    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });

    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
