"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  Crown,
  Eye,
  LogOut,
  Pencil,
  Settings,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { HingeProfileCard } from "@/components/HingeProfileCard";
import { PhotoUploader } from "@/components/PhotoUploader";
import { PromptSelector } from "@/components/PromptSelector";
import { useAuth } from "@/context/AuthContext";
import {
  ACADEMIC_YEARS,
  CAMPUS_INTERESTS,
  COMMUNICATION_STYLES,
  GENDER_IDENTITIES,
  HINGE_PROMPTS,
  HUMOUR_STYLES,
  IDEAL_DATE_PREFERENCES,
  LIFESTYLE_PREFERENCES,
  LOVE_LANGUAGES,
  MOVIE_GENRES,
  MUSIC_PREFERENCES,
  PERSONALITY_PREFERENCES,
  RELATIONSHIP_INTENTIONS,
  SEXUAL_ORIENTATIONS,
} from "@/lib/constants";
import type {
  DiscoverableProfile,
  ProfileBoostRecord,
  ProfilePhoto,
  PromptAnswer,
  PublicProfile,
} from "@/lib/types";

function ProfileEditForm({
  profile,
  onSaved,
}: {
  profile: PublicProfile;
  onSaved: () => void;
}) {
  const { apiFetch, syncSession } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [firstName, setFirstName] = useState(profile.firstName || "");
  const [course, setCourse] = useState(profile.course || "");
  const [department, setDepartment] = useState(profile.department || "");
  const [academicYear, setAcademicYear] = useState<string>(
    profile.academicYear || ACADEMIC_YEARS[0]
  );
  const [genderIdentity, setGenderIdentity] = useState<string>(
    profile.genderIdentity || "Woman"
  );
  const [genderSelfDescribe, setGenderSelfDescribe] = useState(
    profile.genderSelfDescribe || ""
  );
  const [sexualOrientation, setSexualOrientation] = useState<string>(
    profile.sexualOrientation || "Prefer Not to Say"
  );
  const [pronouns, setPronouns] = useState(profile.pronouns || "");
  const [showGenderIdentity, setShowGenderIdentity] = useState(
    Boolean(profile.showGenderIdentity)
  );
  const [showSexualOrientation, setShowSexualOrientation] = useState(
    Boolean(profile.showSexualOrientation)
  );
  const [showPronouns, setShowPronouns] = useState(
    Boolean(profile.showPronouns)
  );
  const [relationshipIntention, setRelationshipIntention] = useState<string>(
    profile.relationshipIntention || RELATIONSHIP_INTENTIONS[0]
  );
  const [personalityTraits, setPersonalityTraits] = useState<string[]>(
    profile.personalityTraits || []
  );
  const [loveLanguages, setLoveLanguages] = useState<string[]>(
    profile.loveLanguages || []
  );
  const [lifestyleTraits, setLifestyleTraits] = useState<string[]>(
    profile.lifestyleTraits || []
  );
  const [communicationStyle, setCommunicationStyle] = useState<string>(
    profile.communicationStyle || ""
  );
  const [musicPreferences, setMusicPreferences] = useState<string[]>(
    profile.musicPreferences || []
  );
  const [movieGenres, setMovieGenres] = useState<string[]>(
    profile.movieGenres || []
  );
  const [humourStyle, setHumourStyle] = useState<string>(
    profile.humourStyle || ""
  );
  const [idealDate, setIdealDate] = useState<string>(profile.idealDate || "");
  const [interests, setInterests] = useState<string[]>(profile.interests || []);
  const [bio, setBio] = useState(profile.bio || "");
  const [photos, setPhotos] = useState<ProfilePhoto[]>(profile.photos || []);
  const [prompts, setPrompts] = useState<PromptAnswer[]>(
    profile.prompts?.length >= 3
      ? profile.prompts
      : [
          { prompt: HINGE_PROMPTS[0], answer: "", answerType: "text" },
          { prompt: HINGE_PROMPTS[1], answer: "", answerType: "text" },
          { prompt: HINGE_PROMPTS[2], answer: "", answerType: "text" },
        ]
  );

  const toggleMulti = (
    list: string[],
    setter: (v: string[]) => void,
    item: string,
    max = 10
  ) => {
    setter(
      list.includes(item)
        ? list.filter((i) => i !== item)
        : list.length < max
        ? [...list, item]
        : list
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          firstName,
          course,
          department,
          academicYear,
          genderIdentity,
          genderSelfDescribe,
          sexualOrientation,
          pronouns,
          showGenderIdentity,
          showSexualOrientation,
          showPronouns,
          relationshipIntention,
          personalityTraits,
          loveLanguages,
          lifestyleTraits,
          communicationStyle,
          musicPreferences,
          movieGenres,
          humourStyle,
          idealDate,
          interests,
          bio,
          photos,
          prompts,
          paused: profile.paused || false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update profile.");
      await syncSession();
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="card-surface space-y-6 rounded-[2rem] p-6 sm:p-8"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            First Name
          </label>
          <input
            type="text"
            required
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-2.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Course / Major
          </label>
          <input
            type="text"
            required
            value={course}
            onChange={(e) => setCourse(e.target.value)}
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-2.5 text-sm"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Department
          </label>
          <input
            type="text"
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            placeholder="e.g. School of CS"
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-2.5 text-sm"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Academic Year
          </label>
          <select
            value={academicYear}
            onChange={(e) => setAcademicYear(e.target.value)}
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-2.5 text-sm"
          >
            {ACADEMIC_YEARS.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Relationship Intention
          </label>
          <select
            value={relationshipIntention}
            onChange={(e) => setRelationshipIntention(e.target.value)}
            className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-2.5 text-sm"
          >
            {RELATIONSHIP_INTENTIONS.map((intent) => (
              <option key={intent} value={intent}>
                {intent}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Identity + Explicit Consent */}
      <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
          Identity &amp; Public Visibility
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Gender Identity
            </label>
            <select
              value={genderIdentity}
              onChange={(e) => setGenderIdentity(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
            >
              {GENDER_IDENTITIES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            {genderIdentity === "Self-Describe" && (
              <input
                type="text"
                value={genderSelfDescribe}
                onChange={(e) => setGenderSelfDescribe(e.target.value)}
                placeholder="Self-describe"
                className="mt-2 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
              />
            )}
            <label className="mt-2 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={showGenderIdentity}
                onChange={(e) => setShowGenderIdentity(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-burgundy)]"
              />
              Show on profile
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Sexual Orientation
            </label>
            <select
              value={sexualOrientation}
              onChange={(e) => setSexualOrientation(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
            >
              {SEXUAL_ORIENTATIONS.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
            <label className="mt-2 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={showSexualOrientation}
                onChange={(e) => setShowSexualOrientation(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-burgundy)]"
              />
              Show on profile
            </label>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
            Pronouns (Optional)
          </label>
          <input
            type="text"
            value={pronouns}
            onChange={(e) => setPronouns(e.target.value)}
            placeholder="e.g. she/her, they/them"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-sm"
          />
          <label className="mt-2 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={showPronouns}
              onChange={(e) => setShowPronouns(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-burgundy)]"
            />
            Show pronouns on profile
          </label>
        </div>
      </div>

      {/* Personality, Love Languages, Lifestyle, Vibe */}
      <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-burgundy)]">
          Personality, Love Languages &amp; Lifestyle
        </p>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Personality Traits (up to 5)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PERSONALITY_PREFERENCES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() =>
                  toggleMulti(personalityTraits, setPersonalityTraits, t, 5)
                }
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  personalityTraits.includes(t)
                    ? "bg-[var(--accent-burgundy)] text-white"
                    : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Love Languages
          </label>
          <div className="flex flex-wrap gap-1.5">
            {LOVE_LANGUAGES.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => toggleMulti(loveLanguages, setLoveLanguages, l, 5)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  loveLanguages.includes(l)
                    ? "bg-[var(--accent-burgundy)] text-white"
                    : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Lifestyle Preferences
          </label>
          <div className="flex flex-wrap gap-1.5">
            {LIFESTYLE_PREFERENCES.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() =>
                  toggleMulti(lifestyleTraits, setLifestyleTraits, l, 10)
                }
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  lifestyleTraits.includes(l)
                    ? "bg-[var(--accent-burgundy)] text-white"
                    : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={communicationStyle}
            onChange={(e) => setCommunicationStyle(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
          >
            <option value="">Communication Style</option>
            {COMMUNICATION_STYLES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={humourStyle}
            onChange={(e) => setHumourStyle(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
          >
            <option value="">Sense of Humour</option>
            {HUMOUR_STYLES.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>

          <select
            value={idealDate}
            onChange={(e) => setIdealDate(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
          >
            <option value="">Ideal Date</option>
            {IDEAL_DATE_PREFERENCES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Music &amp; Movies
          </label>
          <div className="flex flex-wrap gap-1.5">
            {MUSIC_PREFERENCES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() =>
                  toggleMulti(musicPreferences, setMusicPreferences, m, 6)
                }
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  musicPreferences.includes(m)
                    ? "bg-[var(--accent-burgundy)] text-white"
                    : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {m}
              </button>
            ))}
            {MOVIE_GENRES.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => toggleMulti(movieGenres, setMovieGenres, g, 6)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                  movieGenres.includes(g)
                    ? "bg-[var(--accent-burgundy)] text-white"
                    : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Short Biography
        </label>
        <textarea
          rows={3}
          maxLength={400}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          className="w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-4 py-3 text-sm"
        />
      </div>

      <div>
        <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Interests
        </label>
        <div className="flex flex-wrap gap-1.5">
          {CAMPUS_INTERESTS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => toggleMulti(interests, setInterests, item, 10)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                interests.includes(item)
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Prompts (Text, Photo, or Voice)
        </p>
        <PromptSelector prompts={prompts} onChange={setPrompts} />
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
          Photographs (Up to 6)
        </p>
        <PhotoUploader photos={photos} onChange={setPhotos} />
      </div>

      {error && (
        <p className="rounded-xl bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="romantic-gradient inline-flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold text-white shadow-md transition hover:opacity-95 disabled:opacity-50"
      >
        <Check className="h-4 w-4" />
        {saving ? "Saving Changes..." : "Save Profile"}
      </button>
    </form>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const { session, apiFetch, syncSession, logout } = useAuth();
  const [mode, setMode] = useState<"preview" | "edit">("preview");
  const [message, setMessage] = useState<string | null>(null);
  const [boostData, setBoostData] = useState<{
    activeBoost: ProfileBoostRecord | null;
    remainingBoosts: number;
  } | null>(null);
  const [boosting, setBoosting] = useState(false);
  const [updatingPresence, setUpdatingPresence] = useState(false);

  const isOnline = session?.profile?.onlineStatus !== "offline";
  const checkedInPlaceId = session?.profile?.checkedInPlaceId || null;
  const approxRegion = session?.profile?.approxRegion || null;

  const handleToggleOnline = async () => {
    setUpdatingPresence(true);
    try {
      const nextStatus = isOnline ? "offline" : "online";
      const res = await apiFetch("/api/presence", {
        method: "POST",
        body: JSON.stringify({
          onlineStatus: nextStatus,
          ...(nextStatus === "offline" ? { checkedInPlaceId: null } : {}),
        }),
      });
      if (res.ok) {
        await syncSession();
        setMessage(
          nextStatus === "online"
            ? "You are now Online on campus discovery."
            : "You are now Offline. Your profile stays discoverable, and any campus spot check-in was cleared."
        );
      }
    } finally {
      setUpdatingPresence(false);
    }
  };

  const handleShareApproxRegion = async () => {
    setUpdatingPresence(true);
    try {
      const res = await apiFetch("/api/presence", {
        method: "POST",
        body: JSON.stringify({
          shareApproxRegion: !approxRegion,
        }),
      });
      if (res.ok) {
        await syncSession();
        setMessage(
          !approxRegion
            ? "Approximate region label updated from your sign-in region."
            : "Approximate region label hidden from your profile."
        );
      }
    } finally {
      setUpdatingPresence(false);
    }
  };

  useEffect(() => {
    if (!session?.onboardingComplete) return;
    apiFetch("/api/boosts")
      .then((r) => r.json())
      .then((d) => setBoostData(d))
      .catch(() => {});
  }, [session?.onboardingComplete, apiFetch]);

  const handleBoost = async () => {
    setBoosting(true);
    try {
      const res = await apiFetch("/api/boosts", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setMessage("Profile promoted! Eligible students see you higher in Discover.");
        const updated = await apiFetch("/api/boosts").then((r) => r.json());
        setBoostData(updated);
      } else {
        setMessage(data.error || "Could not boost profile.");
      }
    } finally {
      setBoosting(false);
    }
  };

  const sub = session?.subscriptionSummary;
  const verifStatus = session?.verification?.status || "Not Verified";

  const previewProfile: DiscoverableProfile | null = session?.profile
    ? {
        uid: session.profile.uid,
        firstName: session.profile.firstName,
        age: session.profile.age,
        campusId: session.profile.campusId,
        campusName: session.profile.campusName,
        verifiedStudent: session.profile.verifiedStudent,
        videoVerified: Boolean(session.profile.videoVerified),
        course: session.profile.course,
        department: session.profile.department,
        academicYear: session.profile.academicYear,
        genderIdentity: session.profile.showGenderIdentity
          ? session.profile.genderIdentity
          : undefined,
        sexualOrientation: session.profile.showSexualOrientation
          ? session.profile.sexualOrientation
          : undefined,
        pronouns: session.profile.showPronouns
          ? session.profile.pronouns
          : undefined,
        relationshipIntention: session.profile.relationshipIntention,
        personalityTraits: session.profile.personalityTraits,
        loveLanguages: session.profile.loveLanguages,
        lifestyleTraits: session.profile.lifestyleTraits,
        communicationStyle: session.profile.communicationStyle,
        humourStyle: session.profile.humourStyle,
        idealDate: session.profile.idealDate,
        interests: session.profile.interests || [],
        bio: session.profile.bio || "",
        photos: session.profile.photos || [],
        prompts: session.profile.prompts || [],
        favoriteMemes: session.profile.favoriteMemes || [],
        isOnline: session.profile.onlineStatus !== "offline",
        approxRegion: session.profile.approxRegion,
        checkedInPlaceId: session.profile.checkedInPlaceId,
      }
    : null;

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--accent-burgundy)]">
              Your Student Profile
            </p>
            <h1 className="font-display text-3xl font-semibold sm:text-4xl">
              {session?.profile?.firstName || "Profile"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMode("preview")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                mode === "preview"
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Preview
            </button>
            <button
              type="button"
              onClick={() => setMode("edit")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition ${
                mode === "edit"
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Profile
            </button>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Settings className="h-3.5 w-3.5" />
              Settings
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.replace("/login");
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-red-500/40 hover:text-red-500"
            >
              <LogOut className="h-3.5 w-3.5" />
              Log Out
            </button>
          </div>
        </div>

        {/* Trial, Verification & Promote My Profile Summary Cards */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Link
            href="/settings?tab=subscription"
            className="card-surface rounded-2xl p-4 transition hover:border-[var(--accent-burgundy)]"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-burgundy)]">
              <Crown className="h-4 w-4" />
              {sub?.inTrial
                ? "Free 3-Mo Trial"
                : sub?.isPremium
                ? "Premium Active"
                : "Free Plan"}
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {sub?.inTrial
                ? `${sub.trialDaysRemaining} days remaining`
                : sub?.isPremium
                ? `Renews in ${sub.daysUntilRenewal ?? 30}d`
                : "₹99/month available"}
            </p>
          </Link>

          <Link
            href="/verification"
            className="card-surface rounded-2xl p-4 transition hover:border-[var(--accent-burgundy)]"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--accent-burgundy)]">
              <ShieldCheck className="h-4 w-4" />
              Video Verification
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {verifStatus}
            </p>
          </Link>

          <div className="card-surface rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-burgundy)]">
                <Zap className="h-4 w-4" />
                Promote Profile
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">
                {boostData?.remainingBoosts ?? 0} left
              </span>
            </div>
            {boostData?.activeBoost ? (
              <p className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                Active · {boostData.activeBoost.impressions} views ·{" "}
                {boostData.activeBoost.likesGenerated} likes
              </p>
            ) : (
              <button
                type="button"
                disabled={boosting}
                onClick={handleBoost}
                className="mt-1.5 text-xs font-semibold text-[var(--accent-burgundy)] underline"
              >
                {boosting ? "Activating..." : "Promote My Profile →"}
              </button>
            )}
          </div>
        </div>

        {/* Online / Offline Presence & Public Campus Spot */}
        <div className="card-surface flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  isOnline ? "bg-emerald-500" : "bg-[var(--text-muted)]/60"
                }`}
              />
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                Status: {isOnline ? "Online" : "Offline"}
              </span>
              {approxRegion && isOnline && (
                <span className="rounded-full bg-[var(--bg-lavender)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-burgundy)]">
                  Near {approxRegion}
                </span>
              )}
              {checkedInPlaceId && isOnline && (
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Checked in on Campus Map
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Toggle Online/Offline anytime. Your profile remains visible in Discover even when offline; campus map pins only show public spots you explicitly check into while online.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={updatingPresence}
              onClick={handleToggleOnline}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                isOnline
                  ? "border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-burgundy)]"
                  : "bg-emerald-600 text-white hover:bg-emerald-700"
              }`}
            >
              {isOnline ? "Go Offline" : "Go Online"}
            </button>
            <button
              type="button"
              disabled={updatingPresence}
              onClick={handleShareApproxRegion}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              {approxRegion ? "Hide Region" : "Show Approx Region"}
            </button>
            <Link
              href="/map"
              className="rounded-xl border border-[var(--accent-burgundy)]/40 bg-[var(--bg-lavender)] px-3 py-2 text-xs font-semibold text-[var(--accent-burgundy)] transition hover:opacity-90"
            >
              Campus Map →
            </Link>
          </div>
        </div>

        {message && (
          <div className="rounded-2xl bg-[var(--bg-lavender)] px-4 py-3 text-xs font-semibold text-[var(--accent-burgundy)]">
            {message}
          </div>
        )}

        {mode === "preview" && previewProfile ? (
          <HingeProfileCard profile={previewProfile} interactive={false} />
        ) : session?.profile ? (
          <ProfileEditForm
            key={session.profile.uid}
            profile={session.profile}
            onSaved={() => {
              setMessage("Profile updated!");
              setMode("preview");
            }}
          />
        ) : null}
      </div>
    </AppShell>
  );
}
