import assert from "node:assert/strict";
import {
  calculateAge,
  isAdult18Plus,
  isApprovedUniversityEmail,
  resolveCampusForEmail,
} from "../src/lib/campus-config.ts";
import {
  CURATED_MEMES,
  MEME_CATEGORIES,
  MEME_MATCH_NOTIFICATIONS,
  pickMemeMatchNotification,
} from "../src/lib/memes-catalog.ts";
import {
  ALL_PROMPT_TEXTS,
  PROMPT_CATEGORIES,
  PROMPTS_CATALOG,
} from "../src/lib/prompts-catalog.ts";
import {
  computeCompatibility,
  isMutualCandidate,
} from "../src/lib/server/matching.ts";
import {
  computeDistanceMeters,
  formatPrivacyDistance,
} from "../src/lib/server/geo.ts";
import { toDiscoverableProfile } from "../src/lib/server/sanitize.ts";
import type { PublicProfile, UserPreferences } from "../src/lib/types.ts";

function runTests() {
  // 1. Campus domain eligibility & isolation (any valid email when "*" is configured)
  assert.equal(isApprovedUniversityEmail("student@lpu.in"), true);
  assert.equal(isApprovedUniversityEmail("student@lpu.co.in"), true);
  assert.equal(isApprovedUniversityEmail("student@gmail.com"), true);
  assert.equal(isApprovedUniversityEmail("user@outlook.com"), true);
  assert.equal(isApprovedUniversityEmail("not-an-email"), false);
  assert.equal(resolveCampusForEmail("student@lpu.in")?.id, "lpu-punjab");
  assert.equal(resolveCampusForEmail("user@yahoo.com")?.id, "lpu-punjab");

  // 2. 18+ age validation
  assert.equal(isAdult18Plus("2004-01-15"), true);
  assert.equal(isAdult18Plus("2012-06-01"), false);
  assert.ok(calculateAge("2000-01-01") >= 25);

  // 3. Phase 2 Prompt & Meme catalogs
  assert.ok(
    PROMPTS_CATALOG.length >= 150,
    `Expected >=150 prompts, got ${PROMPTS_CATALOG.length}`
  );
  assert.equal(new Set(ALL_PROMPT_TEXTS).size, ALL_PROMPT_TEXTS.length);
  assert.equal(PROMPT_CATEGORIES.length, 6);
  assert.equal(MEME_CATEGORIES.length, 24);
  assert.ok(CURATED_MEMES.length >= 24);
  assert.ok(MEME_MATCH_NOTIFICATIONS.length >= 20);
  assert.equal(
    pickMemeMatchNotification({
      sharedMemeCategories: ["Engineering memes"],
      seed: "x",
    }).headline,
    "Two engineers. Zero social skills. One match."
  );

  // 4. Privacy sanitization (no DOB, email, or unconsented identity leaks)
  const privateSensitiveProfile: PublicProfile = {
    uid: "u1",
    firstName: "Asha",
    age: 21,
    campusId: "lpu-punjab",
    campusName: "Lovely Professional University, Punjab",
    verifiedStudent: true,
    videoVerified: true,
    course: "MBA",
    academicYear: "Postgraduate",
    genderIdentity: "Non-Binary",
    sexualOrientation: "Queer",
    pronouns: "they/them",
    showGenderIdentity: true,
    showSexualOrientation: false,
    showPronouns: false,
    relationshipIntention: "Long-term relationship",
    lifestyleTraits: ["Coffee person", "Book lover"],
    interests: ["Coffee walks", "Poetry"],
    bio: "Campus poetry club & espresso.",
    photos: [{ id: "p1", storagePath: "users/u1/photos/p1.jpg", order: 0 }],
    prompts: [
      { prompt: "My ideal first date would be...", answer: "Coffee at Unipolis." },
      { prompt: "My green flag is...", answer: "Active listening." },
      { prompt: "My favourite campus spot...", answer: "Library steps." },
    ],
    active: true,
    paused: false,
    updatedAt: "",
  };

  const sanitized = toDiscoverableProfile(privateSensitiveProfile);
  assert.equal(sanitized.genderIdentity, "Non-Binary");
  assert.equal(sanitized.sexualOrientation, undefined);
  assert.equal(sanitized.pronouns, undefined);
  assert.equal("dob" in sanitized, false);
  assert.equal("email" in sanitized, false);

  // 5. Mutual matching, dealbreakers & campus isolation
  const viewerProfile: PublicProfile = {
    ...privateSensitiveProfile,
    uid: "u2",
    firstName: "Rohan",
    genderIdentity: "Man",
    interests: ["Coffee walks", "Indie music"],
  };

  const viewerPrefs: UserPreferences = {
    uid: "u2",
    interestedInGenders: ["Non-Binary", "Woman"],
    openToAllGenders: false,
    ageRange: { min: 18, max: 25 },
    academicYears: [],
    courses: [],
    interests: [],
    relationshipIntentions: [],
    theme: "light",
    mapTheme: "dark",
    updatedAt: "",
  };

  const candidatePrefsOpen: UserPreferences = {
    ...viewerPrefs,
    uid: "u1",
    openToAllGenders: true,
    interestedInGenders: [],
  };

  assert.equal(
    isMutualCandidate(
      viewerProfile,
      viewerPrefs,
      privateSensitiveProfile,
      candidatePrefsOpen
    ),
    true
  );

  // Incognito users must not appear in general discovery
  assert.equal(
    isMutualCandidate(
      viewerProfile,
      viewerPrefs,
      { ...privateSensitiveProfile, incognitoMode: true },
      candidatePrefsOpen
    ),
    false
  );

  // Relationship dealbreaker check
  assert.equal(
    isMutualCandidate(
      viewerProfile,
      {
        ...viewerPrefs,
        relationshipIntentions: ["Casual dating"],
        dealbreakers: { relationshipIntention: true },
      },
      privateSensitiveProfile,
      candidatePrefsOpen
    ),
    false
  );

  // Cross-campus must always fail
  assert.equal(
    isMutualCandidate(
      viewerProfile,
      viewerPrefs,
      { ...privateSensitiveProfile, campusId: "other-campus" },
      candidatePrefsOpen
    ),
    false
  );

  // 6. Explainable meme-based compatibility scoring
  const compat = computeCompatibility(viewerProfile, privateSensitiveProfile, {
    sharedMemeIds: ["meme-eng-1", "meme-college-1"],
    sharedCategories: ["Engineering memes"],
  });
  assert.equal(compat.sharedMemesCount, 2);
  assert.ok(compat.label.includes("Vibe Match"));

  // 7. Privacy-safe Haversine distance rounding
  const dMeters = computeDistanceMeters(31.255, 75.705, 31.258, 75.708);
  assert.ok(dMeters > 300 && dMeters < 600);
  assert.equal(formatPrivacyDistance(80).distanceLabel, "< 150 m away");
  assert.equal(formatPrivacyDistance(365).distanceLabel, "~350 m away");
  assert.equal(formatPrivacyDistance(1420).distanceLabel, "1.4 km away");

  console.log("All Phase 2 eligibility, privacy, meme, prompt & matching tests passed!");
}

runTests();
