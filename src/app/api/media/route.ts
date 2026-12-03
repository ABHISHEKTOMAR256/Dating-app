import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, getAdminStorage } from "@/lib/firebase/admin";
import {
  isGcsBucketReady,
  loadStoredMedia,
  mediaDocIdFromPath,
} from "@/lib/server/media-loader";
import {
  ApiAuthError,
  enforceRateLimit,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const ALLOWED_AUDIO_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
]);

const ALLOWED_VIDEO_TYPES = new Set(["video/webm", "video/mp4"]);

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_SPARK_FALLBACK_BYTES = 750 * 1024;

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });

    const url = new URL(req.url);
    const storagePath = url.searchParams.get("path") || "";

    const userMatch =
      /^users\/([A-Za-z0-9_-]+)\/(photos|voice)\/([A-Za-z0-9._-]+)$/.exec(
        storagePath
      );
    const chatMatch =
      /^chat\/([A-Za-z0-9_-]+)\/([A-Za-z0-9._-]+)$/.exec(storagePath);

    if (!userMatch && !chatMatch) {
      throw new ApiAuthError("Invalid media path.", 400, "INVALID_PATH");
    }

    const db = getAdminDb();

    if (userMatch) {
      const targetUid = userMatch[1];
      if (targetUid !== auth.uid && !auth.isAdmin) {
        const [targetUserSnap, blockA, blockB] = await Promise.all([
          db.collection("users").doc(targetUid).get(),
          db.collection("blocks").doc(`${auth.uid}__${targetUid}`).get(),
          db.collection("blocks").doc(`${targetUid}__${auth.uid}`).get(),
        ]);

        if (!targetUserSnap.exists) {
          throw new ApiAuthError("Media not found.", 404, "NOT_FOUND");
        }

        const targetData = targetUserSnap.data();
        if (targetData?.campusId !== auth.campusId) {
          throw new ApiAuthError(
            "Cross-campus media access is prohibited.",
            403,
            "CAMPUS_FORBIDDEN"
          );
        }

        if (targetData?.suspended || blockA.exists || blockB.exists) {
          throw new ApiAuthError("Media unavailable.", 403, "FORBIDDEN");
        }
      }
    } else if (chatMatch) {
      const conversationId = chatMatch[1];
      const convSnap = await db
        .collection("conversations")
        .doc(conversationId)
        .get();
      if (!convSnap.exists) {
        throw new ApiAuthError("Media not found.", 404, "NOT_FOUND");
      }
      const participants = (convSnap.data()?.participants || []) as string[];
      if (!participants.includes(auth.uid) && !auth.isAdmin) {
        throw new ApiAuthError("Forbidden.", 403, "FORBIDDEN");
      }
    }

    const stored = await loadStoredMedia(storagePath);
    if (!stored) {
      throw new ApiAuthError("Media not found.", 404, "NOT_FOUND");
    }

    return new NextResponse(new Uint8Array(stored.buffer), {
      status: 200,
      headers: {
        "Content-Type": stored.contentType || "image/jpeg",
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    await enforceRateLimit(auth.uid, "media_upload", 20, 60);

    const formData = await req.formData();
    const file = formData.get("file");
    const kind = String(formData.get("kind") || "photo");
    const conversationId = String(formData.get("conversationId") || "").trim();

    if (!(file instanceof File)) {
      throw new ApiAuthError("No file provided.", 400, "MISSING_FILE");
    }

    if (file.size <= 0 || file.size > MAX_BYTES) {
      throw new ApiAuthError(
        "File size must be between 1 byte and 25 MB.",
        400,
        "FILE_TOO_LARGE"
      );
    }

    const baseType = file.type.split(";")[0].trim().toLowerCase();
    let storagePath = "";
    const fileId = randomUUID();

    if (kind === "voice") {
      if (!ALLOWED_AUDIO_TYPES.has(baseType)) {
        throw new ApiAuthError(
          "Unsupported audio format for voice notes.",
          400,
          "INVALID_FILE_TYPE"
        );
      }
      const ext = baseType.includes("mp4")
        ? "m4a"
        : baseType.includes("mpeg")
        ? "mp3"
        : baseType.includes("ogg")
        ? "ogg"
        : "webm";
      storagePath = conversationId
        ? `chat/${conversationId}/${fileId}.${ext}`
        : `users/${auth.uid}/voice/${fileId}.${ext}`;
    } else if (kind === "verification") {
      if (
        !ALLOWED_VIDEO_TYPES.has(baseType) &&
        !ALLOWED_IMAGE_TYPES.has(baseType)
      ) {
        throw new ApiAuthError(
          "Unsupported verification media format.",
          400,
          "INVALID_FILE_TYPE"
        );
      }
      const ext = baseType.includes("mp4")
        ? "mp4"
        : baseType.includes("webm")
        ? "webm"
        : "jpg";
      storagePath = `users/${auth.uid}/verification/${fileId}.${ext}`;
    } else {
      if (!ALLOWED_IMAGE_TYPES.has(baseType)) {
        throw new ApiAuthError(
          "Only JPEG, PNG, WebP, or AVIF images are allowed.",
          400,
          "INVALID_FILE_TYPE"
        );
      }
      const ext =
        baseType === "image/png"
          ? "png"
          : baseType === "image/webp"
          ? "webp"
          : baseType === "image/avif"
          ? "avif"
          : "jpg";
      storagePath =
        kind === "chat_image" && conversationId
          ? `chat/${conversationId}/${fileId}.${ext}`
          : `users/${auth.uid}/photos/${fileId}.${ext}`;
    }

    if (storagePath.startsWith("chat/")) {
      const db = getAdminDb();
      const convSnap = await db
        .collection("conversations")
        .doc(conversationId)
        .get();
      if (!convSnap.exists || convSnap.data()?.active !== true) {
        throw new ApiAuthError("Conversation is inactive.", 403, "FORBIDDEN");
      }
      const participants = (convSnap.data()?.participants || []) as string[];
      if (!participants.includes(auth.uid)) {
        throw new ApiAuthError("Not a conversation participant.", 403, "FORBIDDEN");
      }
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (await isGcsBucketReady()) {
      const bucket = getAdminStorage().bucket();
      await bucket.file(storagePath).save(buffer, {
        contentType: baseType,
        resumable: false,
        metadata: {
          metadata: {
            ownerUid: auth.uid,
            campusId: auth.campusId,
            kind,
          },
        },
      });
    } else {
      if (buffer.length > MAX_SPARK_FALLBACK_BYTES) {
        throw new ApiAuthError(
          "Cloud Storage is not enabled yet; please keep uploads under 750 KB or enable Firebase Storage.",
          400,
          "STORAGE_NOT_ENABLED"
        );
      }
      await getAdminDb()
        .collection("media_objects")
        .doc(mediaDocIdFromPath(storagePath))
        .set({
          storagePath,
          ownerUid: auth.uid,
          campusId: auth.campusId,
          kind,
          contentType: baseType,
          dataBase64: buffer.toString("base64"),
          createdAt: FieldValue.serverTimestamp(),
        });
    }

    return NextResponse.json({
      ok: true,
      storagePath,
      photo: {
        id: fileId,
        storagePath,
        order: 0,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const url = new URL(req.url);
    const storagePath = url.searchParams.get("path") || "";

    if (!storagePath.startsWith(`users/${auth.uid}/`)) {
      throw new ApiAuthError(
        "You can only delete your own media files.",
        403,
        "FORBIDDEN"
      );
    }

    if (await isGcsBucketReady()) {
      const bucket = getAdminStorage().bucket();
      await bucket.file(storagePath).delete({ ignoreNotFound: true });
    }

    await getAdminDb()
      .collection("media_objects")
      .doc(mediaDocIdFromPath(storagePath))
      .delete()
      .catch(() => {});

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
