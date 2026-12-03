import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { handleApiError, verifyStudentRequest } from "@/lib/server/auth";
import { toMillis } from "@/lib/server/match-helpers";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const db = getAdminDb();

    const [notifSnap, prefsSnap, secSnap] = await Promise.all([
      db
        .collection("notifications")
        .where("uid", "==", auth.uid)
        .get(),
      db.collection("preferences").doc(auth.uid).get(),
      db
        .collection("securityEvents")
        .where("uid", "==", auth.uid)
        .get(),
    ]);

    const personalizedPreview = Boolean(
      prefsSnap.data()?.lockScreenPersonalizedPreview
    );

    const notifications = notifSnap.docs
      .sort(
        (a, b) => toMillis(b.data()?.createdAt) - toMillis(a.data()?.createdAt)
      )
      .slice(0, 30)
      .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        type: d.type,
        title: personalizedPreview
          ? d.personalizedTitle || d.neutralTitle
          : d.neutralTitle,
        personalizedTitle: d.personalizedTitle,
        neutralTitle: d.neutralTitle,
        body: d.body,
        illustrationTag: d.illustrationTag || "",
        link: d.link || "",
        read: Boolean(d.read),
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || "",
      };
    });

    const securityEvents = secSnap.docs
      .sort(
        (a, b) => toMillis(b.data()?.createdAt) - toMillis(a.data()?.createdAt)
      )
      .slice(0, 10)
      .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        eventType: d.eventType,
        country: d.country || "Unknown",
        region: d.region || "Unknown",
        userAgent: d.userAgent || "",
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || "",
      };
    });

    return NextResponse.json({ notifications, securityEvents });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const body = (await req.json()) as {
      markAllRead?: boolean;
      fcmToken?: string;
    };

    const db = getAdminDb();

    if (body.fcmToken) {
      await db.collection("users").doc(auth.uid).set(
        {
          fcmTokens: FieldValue.arrayUnion(body.fcmToken.slice(0, 300)),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }

    if (body.markAllRead) {
      const snap = await db
        .collection("notifications")
        .where("uid", "==", auth.uid)
        .get();
      const batch = db.batch();
      let updates = 0;
      snap.forEach((doc) => {
        if (doc.data()?.read === false) {
          batch.update(doc.ref, { read: true });
          updates++;
        }
      });
      if (updates > 0) {
        await batch.commit();
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
