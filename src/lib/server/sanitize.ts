import type {
  CompatibilityExplanation,
  DiscoverableProfile,
  PublicProfile,
} from "@/lib/types";

/**
 * Strips all private account fields and unconsented identity attributes
 * before returning a profile to another verified student.
 */
export function toDiscoverableProfile(
  profile: PublicProfile,
  compatibility?: CompatibilityExplanation,
  distance?: { distanceMeters: number; distanceLabel: string } | null
): DiscoverableProfile {
  const displayGender = profile.showGenderIdentity
    ? profile.genderIdentity === "Self-Describe" && profile.genderSelfDescribe
      ? profile.genderSelfDescribe
      : profile.genderIdentity
    : undefined;

  const displayOrientation = profile.showSexualOrientation
    ? profile.sexualOrientation === "Self-Describe" &&
      profile.orientationSelfDescribe
      ? profile.orientationSelfDescribe
      : profile.sexualOrientation
    : undefined;

  const boostActive = Boolean(
    profile.activeBoostUntil &&
      new Date(profile.activeBoostUntil).getTime() > Date.now()
  );

  const isRecentlyActive = Boolean(
    profile.lastActiveAt &&
      Date.now() - new Date(profile.lastActiveAt).getTime() < 10 * 60 * 1000
  );

  const isOnline = Boolean(
    !profile.incognitoMode &&
      profile.showActivityStatus !== false &&
      profile.onlineStatus !== "offline" &&
      (profile.onlineStatus === "online" || isRecentlyActive)
  );

  return {
    uid: profile.uid,
    firstName: profile.firstName,
    age: profile.age,
    campusId: profile.campusId,
    campusName: profile.campusName,
    verifiedStudent: profile.verifiedStudent,
    videoVerified: Boolean(profile.videoVerified),
    course: profile.course,
    department: profile.department,
    academicYear: profile.academicYear,
    clubsAndSocieties: profile.clubsAndSocieties,
    genderIdentity: displayGender,
    sexualOrientation: displayOrientation,
    pronouns: profile.showPronouns ? profile.pronouns : undefined,
    relationshipIntention: profile.relationshipIntention,
    personalityTraits: profile.personalityTraits,
    loveLanguages: profile.loveLanguages,
    lifestyleTraits: profile.lifestyleTraits,
    communicationStyle: profile.communicationStyle,
    musicPreferences: profile.musicPreferences,
    movieGenres: profile.movieGenres,
    humourStyle: profile.humourStyle,
    idealDate: profile.idealDate,
    interests: profile.interests || [],
    bio: profile.bio || "",
    photos: [...(profile.photos || [])].sort((a, b) => a.order - b.order),
    prompts: profile.prompts || [],
    favoriteMemes: profile.favoriteMemes || [],
    isBoosted: boostActive,
    isOnline,
    checkedInPlaceId: isOnline ? profile.checkedInPlaceId || null : null,
    approxRegion: isOnline ? profile.approxRegion || undefined : undefined,
    ...(isOnline && distance
      ? {
          distanceMeters: distance.distanceMeters,
          distanceLabel: distance.distanceLabel,
        }
      : {}),
    ...(compatibility ? { compatibility } : {}),
  };
}

/**
 * Conceals real identity in Incognito General alias conversations until mutual reveal.
 */
export function toAliasProfile(
  profile: PublicProfile,
  aliasName: string
): DiscoverableProfile {
  return {
    uid: profile.uid,
    firstName: aliasName,
    age: profile.age,
    campusId: profile.campusId,
    campusName: profile.campusName,
    verifiedStudent: profile.verifiedStudent,
    videoVerified: Boolean(profile.videoVerified),
    course: "Verified Campus Student",
    academicYear: profile.academicYear,
    relationshipIntention: profile.relationshipIntention,
    interests: profile.interests || [],
    bio: "Identity concealed in Incognito Mode until mutual reveal.",
    photos: [],
    prompts: [],
    favoriteMemes: profile.favoriteMemes || [],
  };
}

export function photoProxyUrl(storagePath: string): string {
  return `/api/media?path=${encodeURIComponent(storagePath)}`;
}
