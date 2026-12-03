import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  CURATED_MEMES,
  MEME_CATEGORIES,
  MEME_REACTIONS,
} from "@/lib/memes-catalog";
import {
  ApiAuthError,
  enforceRateLimit,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    const db = getAdminDb();

    // Seed curated memes metadata into `memes` collection lazily if empty
    const memesSnap = await db.collection("memes").limit(1).get();
    if (memesSnap.empty) {
      const batch = db.batch();
      for (const m of CURATED_MEMES) {
        batch.set(db.collection("memes").doc(m.id), {
          ...m,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const [reactionsSnap, profileSnap] = await Promise.all([
      db.collection("memeReactions").where("uid", "==", auth.uid).get(),
      db.collection("profiles").doc(auth.uid).get(),
    ]);

    const myReactions: Record<string, string> = {};
    reactionsSnap.forEach((doc) => {
      const d = doc.data();
      if (d.memeId && d.reactionId) {
        myReactions[String(d.memeId)] = String(d.reactionId);
      }
    });

    return NextResponse.json({
      categories: MEME_CATEGORIES,
      reactions: MEME_REACTIONS,
      memes: CURATED_MEMES,
      myReactions,
      favoriteMemes: profileSnap.data()?.favoriteMemes || [],
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req);
    await enforceRateLimit(auth.uid, "meme_react", 60, 60);

    const body = (await req.json()) as {
      memeId?: string;
      reactionId?: string;
      pinToProfile?: boolean;
    };

    const meme = CURATED_MEMES.find((m) => m.id === body.memeId);
    if (!meme) {
      throw new ApiAuthError("Meme not found.", 404, "NOT_FOUND");
    }

    const reaction = MEME_REACTIONS.find((r) => r.id === body.reactionId);
    if (!reaction) {
      throw new ApiAuthError("Invalid meme reaction.", 400, "VALIDATION_ERROR");
    }

    const db = getAdminDb();
    const docId = `${auth.uid}__${meme.id}`;
    await db.collection("memeReactions").doc(docId).set({
      id: docId,
      uid: auth.uid,
      campusId: auth.campusId,
      memeId: meme.id,
      category: meme.category,
      reactionId: reaction.id,
      createdAt: FieldValue.serverTimestamp(),
    });

    if (typeof body.pinToProfile === "boolean") {
      const profileRef = db.collection("profiles").doc(auth.uid);
      const profileSnap = await profileRef.get();
      const current = (profileSnap.data()?.favoriteMemes || []) as {
        memeId: string;
        reactionId: string;
      }[];

      const next = body.pinToProfile
        ? [
            ...current.filter((item) => item.memeId !== meme.id),
            { memeId: meme.id, reactionId: reaction.id },
          ].slice(-4)
        : current.filter((item) => item.memeId !== meme.id);

      await profileRef.set(
        { favoriteMemes: next, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
