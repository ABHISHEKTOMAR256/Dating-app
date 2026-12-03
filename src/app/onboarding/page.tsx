"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Lock, Sparkles } from "lucide-react";
import { PhotoUploader } from "@/components/PhotoUploader";
import { PromptSelector } from "@/components/PromptSelector";
import { ThemeToggleButton } from "@/components/ThemeToggleButton";
import { useAuth } from "@/context/AuthContext";
import { isAdult18Plus } from "@/lib/campus-config";
import {
  ACADEMIC_YEARS,
  CAMPUS_INTERESTS,
  DATING_PREFERENCE_IDENTITIES,
  GENDER_IDENTITIES,
  HINGE_PROMPTS,
  RELATIONSHIP_INTENTIONS,
  SEXUAL_ORIENTATIONS,
} from "@/lib/constants";
import type { ProfilePhoto, PromptAnswer } from "@/lib/types";

const TOTAL_STEPS = 5;

export default function OnboardingPage() {
  const router = useRouter();
  const { firebaseUser, session, loading, apiFetch, syncSession } = useAuth();

  const [step, setStep] = useState(1);
  const [hasDobOnServer, setHasDobOnServer] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Basics
  const [firstName, setFirstName] = useState("");
  const [dob, setDob] = useState("");
  const [course, setCourse] = useState("");
  const [academicYear, setAcademicYear] = useState<string>(ACADEMIC_YEARS[0]);

  // Step 2: LGBTQIA+ Identity & Explicit Visibility Controls
  const [genderIdentity, setGenderIdentity] = useState<string>("Woman");
  const [genderSelfDescribe, setGenderSelfDescribe] = useState("");
  const [sexualOrientation, setSexualOrientation] =
    useState<string>("Prefer Not to Say");
  const [pronouns, setPronouns] = useState("");
  const [showGenderIdentity, setShowGenderIdentity] = useState(true);
  const [showSexualOrientation, setShowSexualOrientation] = useState(false);
  const [showPronouns, setShowPronouns] = useState(true);

  // Step 3: Dating Preferences & Relationship Intentions
  const [openToAllGenders, setOpenToAllGenders] = useState(true);
  const [interestedInGenders, setInterestedInGenders] = useState<string[]>([]);
  const [minAge, setMinAge] = useState(18);
  const [maxAge, setMaxAge] = useState(26);
  const [relationshipIntention, setRelationshipIntention] = useState<string>(
    RELATIONSHIP_INTENTIONS[0]
  );

  // Step 4: Interests & Bio
  const [interests, setInterests] = useState<string[]>([]);
  const [bio, setBio] = useState("");

  // Step 5: Prompts & Photos
  const [prompts, setPrompts] = useState<PromptAnswer[]>([
    { prompt: HINGE_PROMPTS[0], answer: "" },
    { prompt: HINGE_PROMPTS[4], answer: "" },
    { prompt: HINGE_PROMPTS[5], answer: "" },
  ]);
  const [photos, setPhotos] = useState<ProfilePhoto[]>([]);

  useEffect(() => {
    if (loading) return;
    if (!firebaseUser) {
      router.replace("/login");
      return;
    }
    if (!firebaseUser.emailVerified && !session?.emailVerified) {
      router.replace("/verify-email");
      return;
    }
    if (session?.onboardingComplete) {
      router.replace("/discover");
      return;
    }

    apiFetch("/api/profile")
      .then((r) => r.json())
      .then((data) => {
        setHasDobOnServer(Boolean(data.hasDob));
      })
      .catch(() => {});
  }, [loading, firebaseUser, session, router, apiFetch]);

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item)
        ? prev.filter((i) => i !== item)
        : prev.length < 10
        ? [...prev, item]
        : prev
    );
  };

  const togglePrefGender = (g: string) => {
    setOpenToAllGenders(false);
    setInterestedInGenders((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    );
  };

  const validateStep = (s: number): string | null => {
    if (s === 1) {
      if (firstName.trim().length < 2) return "Please enter your first name.";
      if (!hasDobOnServer && (!dob || !isAdult18Plus(dob))) {
        return "You must be at least 18 years old.";
      }
      if (course.trim().length < 2)
        return "Please enter your university course or degree.";
    }
    if (s === 2) {
      if (genderIdentity === "Self-Describe" && !genderSelfDescribe.trim()) {
        return "Please enter your self-described gender identity.";
      }
    }
    if (s === 3) {
      if (!openToAllGenders && interestedInGenders.length === 0) {
        return "Select at least one dating preference or choose Everyone.";
      }
    }
    if (s === 4) {
      if (interests.length < 2) return "Select at least 2 interests.";
      if (bio.trim().length < 10)
        return "Write a short biography of at least 10 characters.";
    }
    if (s === 5) {
      if (prompts.some((p) => p.answer.trim().length < 3)) {
        return "Please answer all 3 profile prompts.";
      }
      if (photos.length < 1) {
        return "Please upload at least 1 profile photograph.";
      }
    }
    return null;
  };

  const handleNext = () => {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  };

  const handleSubmit = async () => {
    const err = validateStep(5);
    if (err) {
      setError(err);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          firstName: firstName.trim(),
          ...(!hasDobOnServer ? { dob } : {}),
          course: course.trim(),
          academicYear,
          genderIdentity,
          genderSelfDescribe: genderSelfDescribe.trim(),
          sexualOrientation,
          pronouns: pronouns.trim(),
          showGenderIdentity,
          showSexualOrientation,
          showPronouns,
          relationshipIntention,
          interests,
          bio: bio.trim(),
          photos,
          prompts,
          datingPreferences: {
            openToAllGenders,
            interestedInGenders: openToAllGenders ? [] : interestedInGenders,
            ageRange: { min: minAge, max: maxAge },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save profile.");
      await syncSession();
      router.replace("/discover");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not complete profile.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="soft-wash min-h-screen px-4 py-6">
      <div className="mx-auto flex max-w-2xl items-center justify-between">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
            Step {step} of {TOTAL_STEPS}
          </span>
          <h1 className="font-display text-3xl font-semibold">
            Create Your Campus Profile
          </h1>
        </div>
        <ThemeToggleButton />
      </div>

      {/* Progress Bar */}
      <div className="mx-auto mt-4 h-1.5 max-w-2xl overflow-hidden rounded-full bg-[var(--border-subtle)]">
        <div
          className="romantic-gradient h-full transition-all duration-300"
          style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
        />
      </div>

      <div className="card-surface mx-auto mt-6 max-w-2xl rounded-[2rem] p-6 sm:p-8">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl font-semibold">
              Campus Basics
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Verified university:{" "}
              <span className="font-semibold text-[var(--accent-burgundy)]">
                {session?.campusName || "Lovely Professional University, Punjab"}
              </span>
              . Your email stays private.
            </p>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                First Name
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="e.g. Aarav"
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
              />
            </div>

            {!hasDobOnServer && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Date of Birth (Only your age is shown)
                </label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Course / Major
                </label>
                <input
                  type="text"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  placeholder="e.g. B.Tech CSE, MBA, Design"
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Academic Year
                </label>
                <select
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
                >
                  {ACADEMIC_YEARS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold">
                Identity &amp; Privacy Controls
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Inclusive of all identities. You decide what is shown publicly.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Gender Identity
              </label>
              <div className="flex flex-wrap gap-2">
                {GENDER_IDENTITIES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenderIdentity(g)}
                    className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                      genderIdentity === g
                        ? "bg-[var(--accent-burgundy)] text-white"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
              {genderIdentity === "Self-Describe" && (
                <input
                  type="text"
                  value={genderSelfDescribe}
                  onChange={(e) => setGenderSelfDescribe(e.target.value)}
                  placeholder="Describe your gender identity"
                  className="mt-3 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-2.5 text-sm"
                />
              )}
              <label className="mt-2.5 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={showGenderIdentity}
                  onChange={(e) => setShowGenderIdentity(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-burgundy)]"
                />
                <Lock className="h-3.5 w-3.5 text-[var(--accent-burgundy)]" />
                Display my gender identity publicly on my profile
              </label>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Sexual Orientation (Optional)
              </label>
              <select
                value={sexualOrientation}
                onChange={(e) => setSexualOrientation(e.target.value)}
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm"
              >
                {SEXUAL_ORIENTATIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              <label className="mt-2.5 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={showSexualOrientation}
                  onChange={(e) => setShowSexualOrientation(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-burgundy)]"
                />
                <Lock className="h-3.5 w-3.5 text-[var(--accent-burgundy)]" />
                Display my sexual orientation publicly on my profile
              </label>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Pronouns (Optional)
              </label>
              <input
                type="text"
                value={pronouns}
                onChange={(e) => setPronouns(e.target.value)}
                placeholder="e.g. she/her, he/him, they/them"
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm"
              />
              <label className="mt-2.5 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={showPronouns}
                  onChange={(e) => setShowPronouns(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent-burgundy)]"
                />
                Display my pronouns publicly on my profile
              </label>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold">
                Dating Preferences &amp; Intentions
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Selected independently of your sexual orientation and kept
                private.
              </p>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Who would you like to meet?
              </label>
              <button
                type="button"
                onClick={() => {
                  setOpenToAllGenders(true);
                  setInterestedInGenders([]);
                }}
                className={`mb-2.5 w-full rounded-2xl border px-4 py-2.5 text-left text-xs font-semibold transition ${
                  openToAllGenders
                    ? "border-[var(--accent-burgundy)] bg-[var(--bg-soft-pink)]/60 text-[var(--accent-burgundy)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                }`}
              >
                Everyone (All Genders)
              </button>

              <div className="flex flex-wrap gap-2">
                {DATING_PREFERENCE_IDENTITIES.map((g) => {
                  const selected =
                    !openToAllGenders && interestedInGenders.includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => togglePrefGender(g)}
                      className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                        selected
                          ? "bg-[var(--accent-burgundy)] text-white"
                          : "border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Min Age (18+)
                </label>
                <input
                  type="number"
                  min={18}
                  max={60}
                  value={minAge}
                  onChange={(e) =>
                    setMinAge(Math.max(18, Number(e.target.value) || 18))
                  }
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Max Age
                </label>
                <input
                  type="number"
                  min={minAge}
                  max={65}
                  value={maxAge}
                  onChange={(e) =>
                    setMaxAge(Math.max(minAge, Number(e.target.value) || minAge))
                  }
                  className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Relationship Intention
              </label>
              <div className="flex flex-wrap gap-2">
                {RELATIONSHIP_INTENTIONS.map((intent) => (
                  <button
                    key={intent}
                    type="button"
                    onClick={() => setRelationshipIntention(intent)}
                    className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
                      relationshipIntention === intent
                        ? "bg-[var(--accent-burgundy)] text-white"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {intent}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold">
                Interests &amp; Short Bio
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Pick at least 2 interests (up to 10) to power mutual matching.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {CAMPUS_INTERESTS.map((item) => {
                const selected = interests.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleInterest(item)}
                    className={`rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                      selected
                        ? "bg-[var(--accent-burgundy)] text-white"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Short Biography ({bio.length}/400)
              </label>
              <textarea
                rows={4}
                maxLength={400}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share a quick glimpse of your campus life, favourite music, or what makes a great weekend..."
                className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm focus:border-[var(--accent-burgundy)] focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-6">
            <div>
              <h2 className="font-display text-2xl font-semibold">
                Prompts &amp; Photographs
              </h2>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Answer 3 Hinge-style prompts and upload 1 to 6 photos stored in
                private access-controlled storage.
              </p>
            </div>

            <PromptSelector prompts={prompts} onChange={setPrompts} />

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Profile Photographs (Up to 6)
              </p>
              <PhotoUploader photos={photos} onChange={setPhotos} />
            </div>
          </div>
        )}

        {error && (
          <p className="mt-5 rounded-2xl bg-red-500/10 px-4 py-3 text-xs font-medium text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <div className="mt-7 flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5">
          <button
            type="button"
            disabled={step === 1 || submitting}
            onClick={() => {
              setError(null);
              setStep((s) => Math.max(1, s - 1));
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] px-5 py-3 text-sm font-semibold text-[var(--text-secondary)] disabled:opacity-30"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          {step < TOTAL_STEPS ? (
            <button
              type="button"
              onClick={handleNext}
              className="romantic-gradient inline-flex items-center gap-1.5 rounded-2xl px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:opacity-95"
            >
              Continue
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="romantic-gradient inline-flex items-center gap-2 rounded-2xl px-7 py-3 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Sparkles className="h-4 w-4 animate-spin" />
                  Finishing...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  Launch Profile
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
