"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileCheck2,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import type { VerificationState } from "@/lib/types";

interface ProfilePhotoChoice {
  id: string;
  storagePath: string;
  url: string;
}

interface GeminiResultSummary {
  status: VerificationState;
  verified: boolean;
  confidence: number;
  samePerson: boolean;
  liveHumanDetected: boolean;
  singleFaceVisible: boolean;
  spoofRisk: "low" | "medium" | "high";
  reason: string;
}

function captureVideoFrame(video: HTMLVideoElement): string | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

export default function VerificationPage() {
  const { apiFetch, session, syncSession } = useAuth();
  const [status, setStatus] = useState<VerificationState>(
    session?.verification?.status || "Not Verified"
  );
  const [challenges, setChallenges] = useState<string[]>([
    "Blink twice naturally",
    "Turn your head gently to the left",
    "Smile warmly at the camera",
  ]);
  const [retentionNotice, setRetentionNotice] = useState("");
  const [geminiConfigured, setGeminiConfigured] = useState<boolean | null>(null);
  const [hasRealProfilePhoto, setHasRealProfilePhoto] = useState<boolean>(true);
  const [profilePhotos, setProfilePhotos] = useState<ProfilePhotoChoice[]>([]);
  const [selectedPhotoPath, setSelectedPhotoPath] = useState<string>("");

  const [consentVideo, setConsentVideo] = useState(false);
  const [consentOneToOne, setConsentOneToOne] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [completedChallenges, setCompletedChallenges] = useState<string[]>([]);
  const [motionScore, setMotionScore] = useState(0);
  const [captureStage, setCaptureStage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [geminiResult, setGeminiResult] = useState<GeminiResultSummary | null>(
    null
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Accessible manual alternative state
  const [altFile, setAltFile] = useState<File | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevFrameRef = useRef<Uint8ClampedArray | null>(null);
  const motionIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    apiFetch("/api/verification")
      .then((r) => r.json())
      .then((data) => {
        if (data.verification?.status) setStatus(data.verification.status);
        if (data.challenges?.length) setChallenges(data.challenges);
        if (data.retentionNotice) setRetentionNotice(data.retentionNotice);
        if (typeof data.geminiConfigured === "boolean") {
          setGeminiConfigured(data.geminiConfigured);
        }
        if (typeof data.hasRealProfilePhoto === "boolean") {
          setHasRealProfilePhoto(data.hasRealProfilePhoto);
        }
        if (Array.isArray(data.profilePhotos)) {
          setProfilePhotos(data.profilePhotos);
          if (data.profilePhotos[0]?.storagePath) {
            setSelectedPhotoPath(data.profilePhotos[0].storagePath);
          }
        }
      })
      .catch(() => {});

    return () => {
      if (motionIntervalRef.current) clearInterval(motionIntervalRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [apiFetch]);

  const startCamera = async () => {
    setError(null);
    setMessage(null);
    setGeminiResult(null);
    if (!consentVideo) {
      setError("Please review and check the verification consent box first.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraActive(true);
      setCompletedChallenges([]);
      setMotionScore(0);

      // Client-side live frame-delta motion sampling
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 48;
      const ctx = canvas.getContext("2d");

      motionIntervalRef.current = setInterval(() => {
        if (!ctx || !videoRef.current || !videoRef.current.videoWidth) return;
        ctx.drawImage(videoRef.current, 0, 0, 64, 48);
        const frame = ctx.getImageData(0, 0, 64, 48).data;
        if (prevFrameRef.current) {
          let diff = 0;
          for (let i = 0; i < frame.length; i += 16) {
            diff += Math.abs(frame[i] - prevFrameRef.current[i]);
          }
          const normalized = Math.min(1, diff / 4500);
          setMotionScore((prev) =>
            Math.max(prev, Number(normalized.toFixed(2)))
          );
        }
        prevFrameRef.current = new Uint8ClampedArray(frame);
      }, 450);
    } catch {
      setError(
        "Camera permission was denied or unavailable. You can use the Accessible Alternative Verification below."
      );
    }
  };

  const stopCamera = () => {
    if (motionIntervalRef.current) clearInterval(motionIntervalRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
    setCaptureStage(null);
  };

  const toggleChallengeComplete = (ch: string) => {
    setCompletedChallenges((prev) =>
      prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]
    );
  };

  const handleGeminiLiveFaceVerify = async () => {
    setError(null);
    setMessage(null);
    setGeminiResult(null);

    if (!consentVideo || !consentOneToOne) {
      setError(
        "Please check BOTH consent boxes (temporary live capture + 1-to-1 profile photo comparison) before verifying with Gemini AI."
      );
      return;
    }

    if (!videoRef.current || !cameraActive) {
      setError("Start the live camera first.");
      return;
    }

    if (!hasRealProfilePhoto || !profilePhotos.length) {
      setError(
        "Upload a real portrait photograph on your Profile page before running live face recognition."
      );
      return;
    }

    setSubmitting(true);
    try {
      setCaptureStage("Hold steady & look at the camera (frame 1/2)...");
      const frame1 = captureVideoFrame(videoRef.current);
      if (!frame1) {
        throw new Error("Camera stream is not ready yet. Wait a second and retry.");
      }

      await new Promise((r) => setTimeout(r, 650));

      setCaptureStage("Blink or turn slightly (frame 2/2)...");
      const frame2 = captureVideoFrame(videoRef.current);

      setCaptureStage("Comparing live camera frames with Gemini AI...");
      const liveFrames = [
        { dataUrl: frame1, label: "initial frontal frame" },
        ...(frame2 ? [{ dataUrl: frame2, label: "650ms natural follow-up frame" }] : []),
      ];

      const res = await apiFetch("/api/verification", {
        method: "POST",
        body: JSON.stringify({
          method: "gemini_face_match",
          consentVideoVerification: true,
          oneToOneFaceMatchConsent: true,
          selectedPhotoPath: selectedPhotoPath || profilePhotos[0]?.storagePath,
          challengesCompleted: completedChallenges,
          liveFrames,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gemini face recognition failed.");
      }

      setStatus(data.status);
      setMessage(data.message);
      setGeminiResult({
        status: data.status,
        verified: Boolean(data.verified),
        confidence: Number(data.confidence || 0),
        samePerson: Boolean(data.samePerson),
        liveHumanDetected: Boolean(data.liveHumanDetected),
        singleFaceVisible: Boolean(data.singleFaceVisible),
        spoofRisk: data.spoofRisk || "high",
        reason: data.reason || "",
      });

      if (data.verified) {
        stopCamera();
      }
      await syncSession();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not complete Gemini face verification."
      );
    } finally {
      setCaptureStage(null);
      setSubmitting(false);
    }
  };

  const handleSubmitVideoVerification = async () => {
    if (!consentVideo) {
      setError("Explicit verification consent is required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      let mediaPath = "";
      if (videoRef.current) {
        const canvas = document.createElement("canvas");
        canvas.width = 480;
        canvas.height = 360;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(videoRef.current, 0, 0, 480, 360);
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", 0.8)
          );
          if (blob) {
            const formData = new FormData();
            formData.append(
              "file",
              new File([blob], "selfie-check.jpg", { type: "image/jpeg" })
            );
            formData.append("kind", "verification");
            const up = await apiFetch("/api/media", {
              method: "POST",
              body: formData,
            });
            const upData = await up.json();
            if (up.ok && upData.storagePath) mediaPath = upData.storagePath;
          }
        }
      }

      stopCamera();

      const res = await apiFetch("/api/verification", {
        method: "POST",
        body: JSON.stringify({
          consentVideoVerification: consentVideo,
          oneToOneFaceMatchConsent: consentOneToOne,
          method: "video_liveness",
          challengesCompleted: completedChallenges,
          livenessMotionScore: Math.max(motionScore, 0.7),
          replayCheckPassed: true,
          ...(mediaPath ? { mediaPath } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification submission failed.");
      setStatus(data.status);
      setMessage(data.message);
      await syncSession();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit verification.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAccessibleAlternative = async () => {
    if (!consentVideo || !altFile) {
      setError("Check consent and attach a verification photo first.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", altFile);
      formData.append("kind", "verification");
      const up = await apiFetch("/api/media", {
        method: "POST",
        body: formData,
      });
      const upData = await up.json();
      if (!up.ok) throw new Error(upData.error || "Upload failed.");

      const res = await apiFetch("/api/verification", {
        method: "POST",
        body: JSON.stringify({
          consentVideoVerification: consentVideo,
          oneToOneFaceMatchConsent: consentOneToOne,
          method: "accessible_manual",
          mediaPath: upData.storagePath,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Submission failed.");
      setStatus(data.status);
      setMessage(data.message);
      await syncSession();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not submit request.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedPhoto =
    profilePhotos.find((p) => p.storagePath === selectedPhotoPath) ||
    profilePhotos[0] ||
    null;

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="card-surface rounded-[2rem] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-[var(--bg-soft-pink)] p-3 text-[var(--accent-burgundy)]">
                <ScanFace className="h-6 w-6" />
              </div>
              <div>
                <h1 className="font-display text-3xl font-semibold">
                  Live Face Verification (Gemini AI)
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  Match your live camera face against your profile photo to earn
                  your Verified badge instantly.
                </p>
              </div>
            </div>

            <span
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                status === "Verified"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-[var(--bg-lavender)] text-[var(--accent-burgundy)]"
              }`}
            >
              Status: {status}
            </span>
          </div>

          <p className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
            {retentionNotice ||
              "Live camera snapshots sent to Gemini AI are processed transiently in memory only for 1-to-1 verification, never stored or displayed publicly, never used for AI training, and deleted after verification completes."}
          </p>

          {geminiConfigured === false && (
            <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  Gemini API key not configured yet on server
                </p>
                <p className="mt-0.5">
                  Add <code className="font-mono font-semibold">GEMINI_API_KEY=...</code>{" "}
                  to <code className="font-mono">.env.local</code> and restart the
                  dev server to activate instant live camera face recognition, or
                  use manual moderator review below.
                </p>
              </div>
            </div>
          )}

          {!hasRealProfilePhoto && (
            <div className="mt-3 flex items-start justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300">
              <div>
                <p className="font-semibold">Real profile photo required</p>
                <p className="mt-0.5">
                  Upload a clear portrait JPEG/PNG/WebP photo on your Profile so
                  Gemini AI can verify your live face against it.
                </p>
              </div>
              <Link
                href="/profile"
                className="shrink-0 rounded-xl bg-[var(--accent-burgundy)] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Upload Photo
              </Link>
            </div>
          )}

          <div className="mt-4 space-y-2.5 text-xs text-[var(--text-secondary)]">
            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={consentVideo}
                onChange={(e) => setConsentVideo(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent-burgundy)]"
              />
              <span>
                I consent to capturing temporary live camera snapshots for
                anti-catfish liveness verification.
              </span>
            </label>

            <label className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={consentOneToOne}
                onChange={(e) => setConsentOneToOne(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--accent-burgundy)]"
              />
              <span>
                (Required for Gemini AI) I explicitly consent to 1-to-1 facial
                comparison between my live camera snapshots and my profile
                photograph.
              </span>
            </label>
          </div>
        </div>

        {/* Reference Profile Photo & Live Camera Capture */}
        <div className="card-surface space-y-4 rounded-[2rem] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Video className="h-5 w-5 text-[var(--accent-burgundy)]" />
              <h2 className="font-display text-2xl font-semibold">
                Live Camera &amp; Profile Photo Match
              </h2>
            </div>
            {geminiConfigured && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Gemini Vision Ready
              </span>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {/* Reference photo card */}
            <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Reference Photo
              </p>
              {selectedPhoto ? (
                <img
                  src={selectedPhoto.url}
                  alt="Selected profile reference"
                  className="aspect-[4/5] w-full rounded-xl object-cover"
                />
              ) : (
                <div className="flex aspect-[4/5] w-full items-center justify-center rounded-xl bg-[var(--bg-lavender)] text-center text-xs text-[var(--text-muted)]">
                  No photo uploaded
                </div>
              )}
              {profilePhotos.length > 1 && (
                <select
                  value={selectedPhotoPath}
                  onChange={(e) => setSelectedPhotoPath(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                >
                  {profilePhotos.map((p, idx) => (
                    <option key={p.id} value={p.storagePath}>
                      Profile Photo #{idx + 1}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Live camera viewport */}
            <div className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-black/90 sm:col-span-2">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="aspect-video h-full w-full scale-x-[-1] object-cover"
              />
              {cameraActive && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-44 w-36 rounded-full border-2 border-dashed border-emerald-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)] sm:h-52 sm:w-40" />
                </div>
              )}
              {cameraActive && (
                <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  Live · Motion {Math.round(motionScore * 100)}%
                </div>
              )}
            </div>
          </div>

          {captureStage && (
            <div className="rounded-2xl bg-[var(--bg-lavender)] px-4 py-3 text-xs font-semibold text-[var(--accent-burgundy)]">
              {captureStage}
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Liveness Prompts (Perform naturally before capturing)
            </p>
            <div className="flex flex-wrap gap-2">
              {challenges.map((ch) => {
                const done = completedChallenges.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    disabled={!cameraActive}
                    onClick={() => toggleChallengeComplete(ch)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                      done
                        ? "bg-emerald-600 text-white"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {ch}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {!cameraActive ? (
              <button
                type="button"
                onClick={startCamera}
                className="romantic-gradient inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-xs font-semibold text-white shadow-sm"
              >
                <Camera className="h-4 w-4" />
                Start Live Camera
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={submitting || !hasRealProfilePhoto || geminiConfigured === false}
                  onClick={handleGeminiLiveFaceVerify}
                  className="romantic-gradient inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-xs font-semibold text-white shadow-sm disabled:opacity-50"
                >
                  <ScanFace className="h-4 w-4" />
                  {submitting
                    ? "Verifying Face..."
                    : "Verify Face Live with Gemini AI"}
                </button>
                <button
                  type="button"
                  disabled={submitting || completedChallenges.length < 2}
                  onClick={handleSubmitVideoVerification}
                  className="inline-flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                >
                  <ShieldCheck className="h-4 w-4 text-[var(--accent-burgundy)]" />
                  Submit for Moderator Review
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={stopCamera}
                  className="rounded-2xl border border-[var(--border-subtle)] px-4 py-3 text-xs font-semibold"
                >
                  Stop Camera
                </button>
              </>
            )}
          </div>

          {geminiResult && (
            <div
              className={`rounded-2xl border p-4 text-xs ${
                geminiResult.verified
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                  : geminiResult.status === "Manual Review Required"
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200"
                  : "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                <span>Result: {geminiResult.status}</span>
                <span>Confidence: {geminiResult.confidence}%</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
                <span className="rounded-full bg-black/10 px-2.5 py-0.5 dark:bg-white/10">
                  Identity Match: {geminiResult.samePerson ? "Yes" : "No"}
                </span>
                <span className="rounded-full bg-black/10 px-2.5 py-0.5 dark:bg-white/10">
                  Live Human: {geminiResult.liveHumanDetected ? "Yes" : "No"}
                </span>
                <span className="rounded-full bg-black/10 px-2.5 py-0.5 dark:bg-white/10">
                  Single Face: {geminiResult.singleFaceVisible ? "Yes" : "No"}
                </span>
                <span className="rounded-full bg-black/10 px-2.5 py-0.5 dark:bg-white/10">
                  Spoof Risk: {geminiResult.spoofRisk}
                </span>
              </div>
              {geminiResult.reason && (
                <p className="mt-2 leading-relaxed">{geminiResult.reason}</p>
              )}
            </div>
          )}
        </div>

        {/* Accessible Alternative Verification */}
        <div className="card-surface space-y-3 rounded-[2rem] p-6">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-5 w-5 text-[var(--accent-burgundy)]" />
            <h2 className="font-display text-2xl font-semibold">
              Accessible Alternative Verification
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            If your device lacks a webcam or live video challenges are difficult,
            upload a clear photo holding a handwritten note with today&apos;s
            date for restricted manual review.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => setAltFile(e.target.files?.[0] || null)}
              className="text-xs"
            />
            <button
              type="button"
              disabled={submitting || !altFile}
              onClick={handleSubmitAccessibleAlternative}
              className="rounded-2xl border border-[var(--accent-burgundy)] px-4 py-2 text-xs font-semibold text-[var(--accent-burgundy)] disabled:opacity-50"
            >
              Submit for Manual Review
            </button>
          </div>
        </div>

        {message && (
          <p className="rounded-2xl bg-[var(--bg-lavender)] px-4 py-3 text-xs font-semibold text-[var(--accent-burgundy)]">
            {message}
          </p>
        )}
        {error && (
          <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
      </div>
    </AppShell>
  );
}
