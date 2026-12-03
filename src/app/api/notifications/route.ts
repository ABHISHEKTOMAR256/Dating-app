import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { handleApiError, verifyStudentRequest } from "@/lib/server/auth";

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
        .orderBy("createdAt", "desc")
        .limit(30)
        .get(),
      db.collection("preferences").doc(auth.uid).get(),
      db
        .collection("securityEvents")
        .where("uid", "==", auth.uid)
        .orderBy("createdAt", "desc")
        .limit(10)
        .get(),
    ]);

    const personalizedPreview = Boolean(
      prefsSnap.data()?.lockScreenPersonalizedPreview
    );

    const notifications = notifSnap.docs.map((doc) => {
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

    const securityEvents = secSnap.docs.map((doc) => {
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
        .where("read", "==", false)
        .get();
      if (!snap.empty) {
        const batch = db.batch();
        snap.forEach((doc) => batch.update(doc.ref, { read: true }));
        await batch.commit();
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
