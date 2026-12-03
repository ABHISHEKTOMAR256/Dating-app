import { GoogleGenAI, Type } from "@google/genai";

export interface InlineImageInput {
  base64: string;
  mimeType: string;
  label?: string;
}

export interface GeminiFaceVerificationResult {
  samePerson: boolean;
  confidence: number;
  liveHumanDetected: boolean;
  singleFaceVisible: boolean;
  spoofRisk: "low" | "medium" | "high";
  reason: string;
  modelUsed: string;
}

export class GeminiConfigError extends Error {
  code: string;
  status: number;

  constructor(message: string, status = 503, code = "GEMINI_NOT_CONFIGURED") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const ALLOWED_RASTER_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const DEFAULT_MODEL_CANDIDATES = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.1-flash-lite",
  "gemini-4-hydrogen",
];

/**
 * Parses and validates a browser-captured image Data URL into base64 + MIME type.
 */
export function parseImageDataUrl(
  dataUrl: string,
  maxBytes = 2 * 1024 * 1024
): InlineImageInput | null {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) return null;

  const mimeType = match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1].toLowerCase();
  const base64 = match[2];
  const decodedBytes = Math.floor((base64.length * 3) / 4);
  if (decodedBytes <= 0 || decodedBytes > maxBytes) {
    return null;
  }

  return { base64, mimeType };
}

export function isSupportedRasterMime(mimeType: string): boolean {
  return ALLOWED_RASTER_MIMES.has(mimeType.split(";")[0].trim().toLowerCase());
}

/**
 * Performs 1-to-1 live camera face recognition & anti-spoof review via Gemini API.
 * Strictly compares facial identity against the stored profile photo and checks
 * whether the live frames represent a real in-person camera capture.
 */
export async function verifyLiveFaceWithGemini(params: {
  profilePhoto: InlineImageInput;
  liveFrames: InlineImageInput[];
  challengesCompleted?: string[];
}): Promise<GeminiFaceVerificationResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiConfigError(
      "GEMINI_API_KEY is not configured on the server yet. Add GEMINI_API_KEY to .env.local to enable live Gemini face recognition.",
      503,
      "GEMINI_NOT_CONFIGURED"
    );
  }

  if (!isSupportedRasterMime(params.profilePhoto.mimeType)) {
    throw new GeminiConfigError(
      "Your primary profile photo must be a real JPEG, PNG, or WebP photograph before running Gemini face recognition.",
      400,
      "INVALID_PROFILE_PHOTO"
    );
  }

  if (!params.liveFrames.length) {
    throw new GeminiConfigError(
      "At least one live camera frame is required.",
      400,
      "MISSING_LIVE_FRAMES"
    );
  }

  const ai = new GoogleGenAI({ apiKey });

  const configuredModel = process.env.GEMINI_FACE_MODEL?.trim();
  const candidates = configuredModel
    ? [configuredModel, ...DEFAULT_MODEL_CANDIDATES.filter((m) => m !== configuredModel)]
    : DEFAULT_MODEL_CANDIDATES;

  const promptParts: Array<
    | { text: string }
    | { inlineData: { mimeType: string; data: string } }
  > = [
    {
      text: [
        "You are an anti-catfish identity verification engine for a 18+ university dating app.",
        "Your ONLY job is to inspect the stored profile reference photo and the sequential live webcam snapshots to decide:",
        "1) Does the live webcam show a real, live human sitting in front of a camera (and NOT a photo/video of another phone/laptop screen, printed paper photo, mask, AI avatar, or static frozen frame)?",
        "2) Is exactly one clear, unobscured human face visible in the live webcam snapshots?",
        "3) Do the facial identity features in the live webcam snapshots match the same individual shown in the reference profile photo?",
        "",
        "Strict rules:",
        "- Do NOT infer, mention, or score attractiveness, age, gender identity, race, or sexual orientation.",
        "- If multiple faces appear, the face is occluded/too dark, or a screen bezel/moiré/print reflection is visible, set spoofRisk to 'high' or liveHumanDetected to false.",
        "- If lighting/angle differs too much to be confident, be conservative with confidence and set samePerson conservatively.",
        params.challengesCompleted?.length
          ? `- User reported completing these on-camera prompts: ${params.challengesCompleted.join(", ")}. Check whether consecutive live frames look consistent with natural motion.`
          : "",
        "",
        "Image 1 below is the stored REFERENCE PROFILE PHOTO:",
      ]
        .filter(Boolean)
        .join("\n"),
    },
    {
      inlineData: {
        mimeType:
          params.profilePhoto.mimeType === "image/jpg"
            ? "image/jpeg"
            : params.profilePhoto.mimeType,
        data: params.profilePhoto.base64,
      },
    },
  ];

  params.liveFrames.slice(0, 3).forEach((frame, index) => {
    promptParts.push({
      text: `Live webcam snapshot #${index + 1}${frame.label ? ` (${frame.label})` : ""}:`,
    });
    promptParts.push({
      inlineData: {
        mimeType: frame.mimeType === "image/jpg" ? "image/jpeg" : frame.mimeType,
        data: frame.base64,
      },
    });
  });

  let lastError: unknown = null;

  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: promptParts }],
        config: {
          temperature: 0.1,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              samePerson: {
                type: Type.BOOLEAN,
                description:
                  "True only if the live camera face belongs to the same person as the reference profile photo.",
              },
              confidence: {
                type: Type.NUMBER,
                description:
                  "Identity match confidence from 0 to 100.",
              },
              liveHumanDetected: {
                type: Type.BOOLEAN,
                description:
                  "True if the camera frames show a real live person rather than a photo of a screen, print, or avatar.",
              },
              singleFaceVisible: {
                type: Type.BOOLEAN,
                description:
                  "True if exactly one clear face is visible in the live capture.",
              },
              spoofRisk: {
                type: Type.STRING,
                enum: ["low", "medium", "high"],
                description:
                  "Estimated presentation/spoof risk across the live snapshots.",
              },
              reason: {
                type: Type.STRING,
                description:
                  "Short neutral explanation (max 25 words) about lighting, match clarity, or why retry is needed.",
              },
            },
            required: [
              "samePerson",
              "confidence",
              "liveHumanDetected",
              "singleFaceVisible",
              "spoofRisk",
              "reason",
            ],
          },
        },
      });

      const rawText = (response.text || "").trim();
      const parsed = JSON.parse(rawText) as {
        samePerson?: boolean;
        confidence?: number;
        liveHumanDetected?: boolean;
        singleFaceVisible?: boolean;
        spoofRisk?: "low" | "medium" | "high";
        reason?: string;
      };

      const confidence = Math.max(
        0,
        Math.min(100, Math.round(Number(parsed.confidence ?? 0)))
      );
      const spoofRisk: "low" | "medium" | "high" =
        parsed.spoofRisk === "low" ||
        parsed.spoofRisk === "medium" ||
        parsed.spoofRisk === "high"
          ? parsed.spoofRisk
          : "high";

      return {
        samePerson: Boolean(parsed.samePerson),
        confidence,
        liveHumanDetected: Boolean(parsed.liveHumanDetected),
        singleFaceVisible: Boolean(parsed.singleFaceVisible),
        spoofRisk,
        reason:
          typeof parsed.reason === "string" && parsed.reason.trim()
            ? parsed.reason.trim().slice(0, 200)
            : "Completed Gemini face comparison.",
        modelUsed: model,
      };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      const isRetryableModelError =
        msg.includes("404") ||
        msg.includes("503") ||
        msg.includes("unavailable") ||
        msg.includes("high demand") ||
        msg.includes("overloaded") ||
        msg.includes("not found") ||
        msg.includes("not supported") ||
        msg.includes("deprecated") ||
        msg.includes("shutdown");
      if (!isRetryableModelError) {
        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("No Gemini vision model succeeded for face verification.");
}
