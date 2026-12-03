import type {
  CompatibilityExplanation,
  PublicProfile,
  UserPreferences,
} from "@/lib/types";

export function matchesGenderPreference(
  candidate: PublicProfile,
  prefs: UserPreferences
): boolean {
  if (prefs.openToAllGenders || !prefs.interestedInGenders?.length) {
    return true;
  }
  return prefs.interestedInGenders.includes(candidate.genderIdentity);
}

export function matchesAgeRange(
  candidateAge: number,
  prefs: UserPreferences
): boolean {
  const min = prefs.ageRange?.min ?? 18;
  const max = prefs.ageRange?.max ?? 35;
  return candidateAge >= min && candidateAge <= max;
}

export function isMutualCandidate(
  viewerProfile: PublicProfile,
  viewerPrefs: UserPreferences,
  candidateProfile: PublicProfile,
  candidatePrefs: UserPreferences
): boolean {
  // Strict campus isolation
  if (viewerProfile.campusId !== candidateProfile.campusId) {
    return false;
  }

  // Must be active, unpaused, non-incognito, and verified
  if (
    !candidateProfile.active ||
    candidateProfile.paused ||
    candidateProfile.incognitoMode ||
    !candidateProfile.verifiedStudent
  ) {
    return false;
  }

  // Mutual gender preferences (independent of sexual orientation)
  if (!matchesGenderPreference(candidateProfile, viewerPrefs)) {
    return false;
  }
  if (!matchesGenderPreference(viewerProfile, candidatePrefs)) {
    return false;
  }

  // Mutual age preferences (dealbreakers by default for 18+ safety)
  if (!matchesAgeRange(candidateProfile.age, viewerPrefs)) {
    return false;
  }
  if (!matchesAgeRange(viewerProfile.age, candidatePrefs)) {
    return false;
  }

  // Dealbreakers on relationship intention
  if (
    viewerPrefs.dealbreakers?.relationshipIntention &&
    viewerPrefs.relationshipIntentions?.length &&
    !viewerPrefs.relationshipIntentions.includes(
      candidateProfile.relationshipIntention
    )
  ) {
    return false;
  }
  if (
    candidatePrefs.dealbreakers?.relationshipIntention &&
    candidatePrefs.relationshipIntentions?.length &&
    !candidatePrefs.relationshipIntentions.includes(
      viewerProfile.relationshipIntention
    )
  ) {
    return false;
  }

  // Dealbreaker on academic year
  if (
    viewerPrefs.academicYears?.length &&
    !viewerPrefs.academicYears.includes(candidateProfile.academicYear)
  ) {
    return false;
  }

  // Optional course filter
  if (
    viewerPrefs.courses?.length &&
    !viewerPrefs.courses.some(
      (c) => c.toLowerCase() === candidateProfile.course.toLowerCase()
    )
  ) {
    return false;
  }

  // Optional dealbreaker on lifestyle preferences
  if (
    viewerPrefs.dealbreakers?.lifestyle &&
    viewerPrefs.preferredLifestyle?.length
  ) {
    const cLifestyle = new Set(candidateProfile.lifestyleTraits || []);
    const hasMatch = viewerPrefs.preferredLifestyle.some((l) => cLifestyle.has(l));
    if (!hasMatch) return false;
  }

  // Optional interests filter
  if (viewerPrefs.interests?.length) {
    const candidateSet = new Set(
      (candidateProfile.interests || []).map((i) => i.toLowerCase())
    );
    const hasFilterInterest = viewerPrefs.interests.some((i) =>
      candidateSet.has(i.toLowerCase())
    );
    if (!hasFilterInterest) return false;
  }

  return true;
}

/**
 * Explainable meme-driven + lifestyle compatibility engine (never claims scientific prediction).
 */
export function computeCompatibility(
  viewerProfile: PublicProfile,
  candidateProfile: PublicProfile,
  sharedMemeInfo: {
    sharedMemeIds: string[];
    sharedCategories: string[];
  } = { sharedMemeIds: [], sharedCategories: [] }
): CompatibilityExplanation {
  const viewerInterests = new Set(
    (viewerProfile.interests || []).map((i) => i.toLowerCase())
  );
  const sharedInterests = (candidateProfile.interests || []).filter((interest) =>
    viewerInterests.has(interest.toLowerCase())
  );

  const viewerLifestyle = new Set(viewerProfile.lifestyleTraits || []);
  const sharedLifestyle = (candidateProfile.lifestyleTraits || []).filter((l) =>
    viewerLifestyle.has(l)
  );

  const viewerPersonality = new Set(viewerProfile.personalityTraits || []);
  const sharedPersonality = (candidateProfile.personalityTraits || []).filter(
    (p) => viewerPersonality.has(p)
  );

  const viewerMovies = new Set(viewerProfile.movieGenres || []);
  const sharedMovies = (candidateProfile.movieGenres || []).filter((m) =>
    viewerMovies.has(m)
  );

  let score = 36; // Verified same-campus & mutual dealbreaker match baseline
  const reasons: string[] = [];

  if (sharedMemeInfo.sharedMemeIds.length > 0) {
    score += Math.min(sharedMemeInfo.sharedMemeIds.length * 7, 24);
    reasons.push(
      `You both reacted to ${sharedMemeInfo.sharedMemeIds.length} similar meme${
        sharedMemeInfo.sharedMemeIds.length > 1 ? "s" : ""
      }.`
    );
  } else if (sharedMemeInfo.sharedCategories.length > 0) {
    score += Math.min(sharedMemeInfo.sharedCategories.length * 5, 16);
    reasons.push("Your humour is dangerously compatible.");
  }

  if (sharedInterests.length > 0) {
    score += Math.min(sharedInterests.length * 6, 18);
  }

  if (sharedLifestyle.length > 0 || sharedMovies.length > 0) {
    score += Math.min((sharedLifestyle.length + sharedMovies.length) * 4, 14);
    const highlights = [...sharedLifestyle.slice(0, 1), ...sharedMovies.slice(0, 1)];
    if (highlights.length > 0) {
      reasons.push(`You both vibe with ${highlights.join(" and ")}.`);
    }
  }

  if (sharedPersonality.length > 0) {
    score += Math.min(sharedPersonality.length * 4, 8);
  }

  if (
    viewerProfile.relationshipIntention &&
    viewerProfile.relationshipIntention === candidateProfile.relationshipIntention
  ) {
    score += 10;
    reasons.push(
      `Same campus & aligned on ${candidateProfile.relationshipIntention.toLowerCase()}.`
    );
  }

  if (reasons.length === 0) {
    reasons.push("Same campus, mutual preferences, fresh conversation energy.");
  }

  const finalScore = Math.min(score, 99);
  return {
    score: finalScore,
    label: `${finalScore}% Vibe Match`,
    sharedInterests,
    sharedMemesCount: sharedMemeInfo.sharedMemeIds.length,
    reasons: reasons.slice(0, 3),
  };
}
