import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, getAdminStorage } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  enforceRateLimit,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import {
  GeminiConfigError,
  isSupportedRasterMime,
  parseImageDataUrl,
  verifyLiveFaceWithGemini,
  type InlineImageInput,
} from "@/lib/server/gemini-face";
import { loadStoredMedia } from "@/lib/server/media-loader";
import { photoProxyUrl } from "@/lib/server/sanitize";
import type { ProfilePhoto, VerificationState } from "@/lib/types";

const CHALLENGE_POOL = [
  "Blink twice naturally",
  "Turn your head gently to the left",
  "Turn your head gently to the right",
  "Smile warmly at the camera",
];

function pickRandomizedChallenges(): string[] {
  const copy = [...CHALLENGE_POOL];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 3);
}

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const db = getAdminDb();
    const [snap, profileSnap] = await Promise.all([
      db.collection("verificationStatus").doc(auth.uid).get(),
      db.collection("profiles").doc(auth.uid).get(),
    ]);

    const profileData = profileSnap.exists ? profileSnap.data() : null;
    const photos = ((profileData?.photos || []) as ProfilePhoto[]).sort(
      (a, b) => a.order - b.order
    );
    const primaryPhoto = photos[0] || null;
    let hasRealProfilePhoto = false;

    if (primaryPhoto?.storagePath) {
      const stored = await loadStoredMedia(primaryPhoto.storagePath);
      hasRealProfilePhoto = Boolean(
        stored && isSupportedRasterMime(stored.contentType)
      );
    }

    return NextResponse.json({
      verification: snap.exists
        ? snap.data()
        : { uid: auth.uid, status: "Not Verified" },
      challenges: pickRandomizedChallenges(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      hasRealProfilePhoto,
      profilePhotos: photos.map((p) => ({
        id: p.id,
        storagePath: p.storagePath,
        url: photoProxyUrl(p.storagePath),
      })),
      retentionNotice:
        "Live camera snapshots sent to Gemini AI are processed transiently in memory only for 1-to-1 verification, never stored or shown publicly, never used for AI training, and temporary files are cleared after verification completes.",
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

    const body = (await req.json()) as {
      consentVideoVerification?: boolean;
      oneToOneFaceMatchConsent?: boolean;
      method?: "video_liveness" | "accessible_manual" | "gemini_face_match";
      challengesCompleted?: string[];
      livenessMotionScore?: number;
      replayCheckPassed?: boolean;
      mediaPath?: string;
      selectedPhotoPath?: string;
      liveFrames?: Array<string | { dataUrl: string; label?: string }>;
    };

    if (!body.consentVideoVerification) {
      throw new ApiAuthError(
        "Explicit consent is required before submitting verification.",
        400,
        "CONSENT_REQUIRED"
      );
    }

    const db = getAdminDb();
    const challenges = Array.isArray(body.challengesCompleted)
      ? body.challengesCompleted.slice(0, 4)
      : [];

    if (body.method === "gemini_face_match") {
      await enforceRateLimit(auth.uid, "verification_gemini", 8, 600);

      if (!body.oneToOneFaceMatchConsent) {
        throw new ApiAuthError(
          "Separate 1-to-1 face comparison consent is required to verify your live camera photo against your profile photo.",
          400,
          "CONSENT_REQUIRED"
        );
      }

      const rawFrames = Array.isArray(body.liveFrames) ? body.liveFrames : [];
      const parsedFrames: InlineImageInput[] = [];
      for (const item of rawFrames.slice(0, 3)) {
        const dataUrl = typeof item === "string" ? item : item?.dataUrl;
        const label = typeof item === "object" && item ? item.label : undefined;
        if (!dataUrl || typeof dataUrl !== "string") continue;
        const parsed = parseImageDataUrl(dataUrl);
        if (parsed) {
          parsedFrames.push({ ...parsed, label });
        }
      }

      if (parsedFrames.length === 0) {
        throw new ApiAuthError(
          "Please capture valid live camera snapshots before submitting.",
          400,
          "MISSING_LIVE_FRAMES"
        );
      }

      const profileSnap = await db.collection("profiles").doc(auth.uid).get();
      const photos = ((profileSnap.data()?.photos || []) as ProfilePhoto[]).sort(
        (a, b) => a.order - b.order
      );
      if (!photos.length) {
        throw new ApiAuthError(
          "Upload at least one clear profile photo first before running Gemini live face verification.",
          400,
          "NO_PROFILE_PHOTO"
        );
      }

      const chosenPhoto =
        (body.selectedPhotoPath &&
          photos.find((p) => p.storagePath === body.selectedPhotoPath)) ||
        photos[0];

      const storedPhoto = await loadStoredMedia(chosenPhoto.storagePath);
      if (!storedPhoto) {
        throw new ApiAuthError(
          "Could not load your stored profile photograph. Try re-uploading it in Profile.",
          404,
          "PROFILE_PHOTO_NOT_FOUND"
        );
      }

      let geminiResult;
      try {
        geminiResult = await verifyLiveFaceWithGemini({
          profilePhoto: {
            base64: storedPhoto.buffer.toString("base64"),
            mimeType: storedPhoto.contentType,
          },
          liveFrames: parsedFrames,
          challengesCompleted: challenges,
        });
      } catch (err) {
        if (err instanceof GeminiConfigError) {
          throw new ApiAuthError(err.message, err.status, err.code);
        }
        throw err;
      }

      const passesStrict =
        geminiResult.samePerson &&
        geminiResult.liveHumanDetected &&
        geminiResult.singleFaceVisible &&
        geminiResult.spoofRisk === "low" &&
        geminiResult.confidence >= 75;

      const needsManualReview =
        !passesStrict &&
        geminiResult.liveHumanDetected &&
        geminiResult.singleFaceVisible &&
        geminiResult.spoofRisk !== "high" &&
        geminiResult.confidence >= 50;

      const nextStatus: VerificationState = passesStrict
        ? "Verified"
        : needsManualReview
        ? "Manual Review Required"
        : "Verification Failed";

      await Promise.all([
        db.collection("verificationStatus").doc(auth.uid).set({
          uid: auth.uid,
          status: nextStatus,
          method: "gemini_face_match",
          challengesCompleted: challenges,
          oneToOneConsent: true,
          confidence: geminiResult.confidence,
          spoofRisk: geminiResult.spoofRisk,
          reason: geminiResult.reason,
          modelUsed: geminiResult.modelUsed,
          temporaryMediaPath: "",
          updatedAt: new Date().toISOString(),
          submittedAt: FieldValue.serverTimestamp(),
        }),
        db
          .collection("profiles")
          .doc(auth.uid)
          .set(
            {
              videoVerified: passesStrict,
              verificationStatus: nextStatus,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          ),
      ]);

      // Clear any leftover temporary verification media files
      try {
        await getAdminStorage()
          .bucket()
          .deleteFiles({ prefix: `users/${auth.uid}/verification/` });
      } catch {
        // Ignore if bucket not provisioned
      }

      return NextResponse.json({
        ok: true,
        status: nextStatus,
        verified: passesStrict,
        confidence: geminiResult.confidence,
        samePerson: geminiResult.samePerson,
        liveHumanDetected: geminiResult.liveHumanDetected,
        singleFaceVisible: geminiResult.singleFaceVisible,
        spoofRisk: geminiResult.spoofRisk,
        reason: geminiResult.reason,
        message: passesStrict
          ? `Face verified via Gemini (${geminiResult.confidence}% match)! Your Video Verified badge is now live.`
          : needsManualReview
          ? `Uncertain automated match (${geminiResult.confidence}%). Marked for quick moderator review — or retry in brighter front lighting.`
          : `Face verification could not confirm a match (${geminiResult.confidence}%): ${geminiResult.reason}`,
      });
    }

    await enforceRateLimit(auth.uid, "verification_submit", 5, 300);

    const method =
      body.method === "accessible_manual" ? "accessible_manual" : "video_liveness";

    if (
      body.mediaPath &&
      !body.mediaPath.startsWith(`users/${auth.uid}/verification/`)
    ) {
      throw new ApiAuthError("Invalid verification media reference.", 400, "VALIDATION_ERROR");
    }

    const motionStrong = Number(body.livenessMotionScore || 0) >= 0.65;
    const replayOk = body.replayCheckPassed !== false;

    const nextStatus =
      method === "accessible_manual"
        ? "Manual Review Required"
        : motionStrong && replayOk && challenges.length >= 2 && body.oneToOneFaceMatchConsent
        ? "Manual Review Required"
        : "Verification Pending";

    await Promise.all([
      db.collection("verificationStatus").doc(auth.uid).set({
        uid: auth.uid,
        status: nextStatus,
        method,
        challengesCompleted: challenges,
        oneToOneConsent: Boolean(body.oneToOneFaceMatchConsent),
        temporaryMediaPath: body.mediaPath || "",
        updatedAt: new Date().toISOString(),
        submittedAt: FieldValue.serverTimestamp(),
      }),
      db
        .collection("profiles")
        .doc(auth.uid)
        .set(
          {
            verificationStatus: nextStatus,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        ),
    ]);

    if (!body.mediaPath) {
      try {
        await getAdminStorage()
          .bucket()
          .deleteFiles({ prefix: `users/${auth.uid}/verification/` });
      } catch {
        // Ignore
      }
    }

    return NextResponse.json({
      ok: true,
      status: nextStatus,
      message:
        "Verification submitted! A moderator will review and clear temporary verification files per our privacy policy.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
