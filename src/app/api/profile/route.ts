import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { calculateAge, isAdult18Plus } from "@/lib/campus-config";
import {
  ACADEMIC_YEARS,
  ALL_PROMPT_TEXTS,
  GENDER_IDENTITIES,
  RELATIONSHIP_INTENTIONS,
  SEXUAL_ORIENTATIONS,
} from "@/lib/constants";
import {
  ApiAuthError,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import type {
  ProfileMemeHighlight,
  ProfilePhoto,
  PromptAnswer,
  PublicProfile,
} from "@/lib/types";

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const db = getAdminDb();
    const [profileSnap, prefsSnap, verifSnap] = await Promise.all([
      db.collection("profiles").doc(auth.uid).get(),
      db.collection("preferences").doc(auth.uid).get(),
      db.collection("verificationStatus").doc(auth.uid).get(),
    ]);

    return NextResponse.json({
      uid: auth.uid,
      campusId: auth.campusId,
      campusName: auth.campusName,
      onboardingComplete: Boolean(auth.userRecord?.onboardingComplete),
      hasDob: Boolean(auth.userRecord?.dob),
      profile: profileSnap.exists ? profileSnap.data() : null,
      preferences: prefsSnap.exists ? prefsSnap.data() : null,
      verification: verifSnap.exists
        ? verifSnap.data()
        : { uid: auth.uid, status: "Not Verified" },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });

    const body = (await req.json()) as {
      firstName?: string;
      dob?: string;
      course?: string;
      department?: string;
      academicYear?: string;
      clubsAndSocieties?: string[];
      preferredCampusZones?: string[];
      genderIdentity?: string;
      genderSelfDescribe?: string;
      sexualOrientation?: string;
      orientationSelfDescribe?: string;
      pronouns?: string;
      showGenderIdentity?: boolean;
      showSexualOrientation?: boolean;
      showPronouns?: boolean;
      relationshipIntention?: string;
      personalityTraits?: string[];
      loveLanguages?: string[];
      lifestyleTraits?: string[];
      communicationStyle?: string;
      musicPreferences?: string[];
      movieGenres?: string[];
      humourStyle?: string;
      idealDate?: string;
      interests?: string[];
      bio?: string;
      photos?: ProfilePhoto[];
      prompts?: PromptAnswer[];
      favoriteMemes?: ProfileMemeHighlight[];
      paused?: boolean;
      datingPreferences?: {
        interestedInGenders?: string[];
        openToAllGenders?: boolean;
        ageRange?: { min: number; max: number };
      };
    };

    const firstName = (body.firstName || "").trim();
    if (firstName.length < 2 || firstName.length > 40) {
      throw new ApiAuthError(
        "First name must be between 2 and 40 characters.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const dobToUse = auth.userRecord?.dob || body.dob;
    if (!dobToUse || !isAdult18Plus(dobToUse)) {
      throw new ApiAuthError(
        "A valid date of birth confirming you are 18+ is required.",
        400,
        "AGE_REQUIREMENT"
      );
    }
    const computedAge = calculateAge(dobToUse);

    const course = (body.course || "").trim();
    if (course.length < 2 || course.length > 80) {
      throw new ApiAuthError(
        "Please enter your university course or major.",
        400,
        "VALIDATION_ERROR"
      );
    }

    if (
      !body.academicYear ||
      !(ACADEMIC_YEARS as readonly string[]).includes(body.academicYear)
    ) {
      throw new ApiAuthError(
        "Please select a valid academic year.",
        400,
        "VALIDATION_ERROR"
      );
    }

    if (
      !body.genderIdentity ||
      !(GENDER_IDENTITIES as readonly string[]).includes(body.genderIdentity)
    ) {
      throw new ApiAuthError(
        "Please select a valid gender identity.",
        400,
        "VALIDATION_ERROR"
      );
    }

    if (
      body.sexualOrientation &&
      !(SEXUAL_ORIENTATIONS as readonly string[]).includes(body.sexualOrientation)
    ) {
      throw new ApiAuthError(
        "Please select a valid sexual orientation option.",
        400,
        "VALIDATION_ERROR"
      );
    }

    if (
      !body.relationshipIntention ||
      !(RELATIONSHIP_INTENTIONS as readonly string[]).includes(
        body.relationshipIntention
      )
    ) {
      throw new ApiAuthError(
        "Please select your relationship intention.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const interests = Array.isArray(body.interests)
      ? Array.from(
          new Set(body.interests.map((i) => String(i).trim()).filter(Boolean))
        ).slice(0, 14)
      : [];
    if (interests.length < 1) {
      throw new ApiAuthError(
        "Please select at least 1 interest.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const bio = (body.bio || "").trim();
    if (bio.length < 10 || bio.length > 400) {
      throw new ApiAuthError(
        "Short biography must be between 10 and 400 characters.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const photos = Array.isArray(body.photos) ? body.photos.slice(0, 6) : [];
    if (photos.length < 1) {
      throw new ApiAuthError(
        "Please upload at least 1 profile photograph (up to 6).",
        400,
        "VALIDATION_ERROR"
      );
    }

    const expectedPrefix = `users/${auth.uid}/photos/`;
    const sanitizedPhotos: ProfilePhoto[] = photos.map((p, index) => {
      if (!p.storagePath || !p.storagePath.startsWith(expectedPrefix)) {
        throw new ApiAuthError(
          "Invalid photograph storage reference.",
          400,
          "INVALID_PHOTO_PATH"
        );
      }
      return {
        id: String(p.id || `photo_${index}`),
        storagePath: p.storagePath,
        order: index,
      };
    });

    const prompts = Array.isArray(body.prompts) ? body.prompts.slice(0, 5) : [];
    if (prompts.length < 3) {
      throw new ApiAuthError(
        "Please select and answer at least 3 profile prompts.",
        400,
        "VALIDATION_ERROR"
      );
    }

    const allowedPromptsSet = new Set(ALL_PROMPT_TEXTS);
    const sanitizedPrompts: PromptAnswer[] = prompts.map((item) => {
      const prompt = (item.prompt || "").trim();
      const answer = (item.answer || "").trim();
      const answerType =
        item.answerType && ["text", "photo", "voice"].includes(item.answerType)
          ? item.answerType
          : "text";

      if (!allowedPromptsSet.has(prompt)) {
        throw new ApiAuthError(
          "Invalid profile prompt selection.",
          400,
          "VALIDATION_ERROR"
        );
      }
      if (answerType === "text" && (answer.length < 3 || answer.length > 260)) {
        throw new ApiAuthError(
          "Each prompt answer must be between 3 and 260 characters.",
          400,
          "VALIDATION_ERROR"
        );
      }
      if (
        (answerType === "photo" || answerType === "voice") &&
        item.mediaPath &&
        !item.mediaPath.startsWith(`users/${auth.uid}/`)
      ) {
        throw new ApiAuthError(
          "Invalid media path on prompt answer.",
          400,
          "VALIDATION_ERROR"
        );
      }

      return {
        prompt,
        answer: answer || (answerType === "voice" ? "Voice prompt answer" : "Photo prompt"),
        answerType,
        ...(item.mediaPath ? { mediaPath: item.mediaPath } : {}),
      };
    });

    const db = getAdminDb();
    const existingProfileSnap = await db.collection("profiles").doc(auth.uid).get();
    const existingProfile = existingProfileSnap.exists
      ? (existingProfileSnap.data() as PublicProfile)
      : null;

    const batch = db.batch();

    const userRef = db.collection("users").doc(auth.uid);
    batch.set(
      userRef,
      {
        uid: auth.uid,
        email: auth.email,
        campusId: auth.campusId,
        campusName: auth.campusName,
        dob: dobToUse,
        ageVerified18Plus: true,
        onboardingComplete: true,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    const profilePayload: Omit<PublicProfile, "updatedAt"> & {
      updatedAt: FieldValue;
    } = {
      uid: auth.uid,
      firstName,
      age: computedAge,
      campusId: auth.campusId,
      campusName: auth.campusName,
      verifiedStudent: true,
      videoVerified: Boolean(existingProfile?.videoVerified),
      verificationStatus: existingProfile?.verificationStatus || "Not Verified",
      course,
      department: (body.department || existingProfile?.department || "").trim().slice(0, 80),
      academicYear: body.academicYear,
      clubsAndSocieties: Array.isArray(body.clubsAndSocieties)
        ? body.clubsAndSocieties.slice(0, 8)
        : existingProfile?.clubsAndSocieties || [],
      preferredCampusZones: Array.isArray(body.preferredCampusZones)
        ? body.preferredCampusZones.slice(0, 8)
        : existingProfile?.preferredCampusZones || [],
      genderIdentity: body.genderIdentity,
      genderSelfDescribe:
        body.genderIdentity === "Self-Describe"
          ? (body.genderSelfDescribe || "").trim().slice(0, 40)
          : "",
      sexualOrientation: body.sexualOrientation || "Prefer Not to Say",
      orientationSelfDescribe:
        body.sexualOrientation === "Self-Describe"
          ? (body.orientationSelfDescribe || "").trim().slice(0, 40)
          : "",
      pronouns: (body.pronouns || "").trim().slice(0, 30),
      showGenderIdentity: Boolean(body.showGenderIdentity),
      showSexualOrientation: Boolean(body.showSexualOrientation),
      showPronouns: Boolean(body.showPronouns),
      relationshipIntention: body.relationshipIntention,
      personalityTraits: Array.isArray(body.personalityTraits)
        ? body.personalityTraits.slice(0, 8)
        : existingProfile?.personalityTraits || [],
      loveLanguages: Array.isArray(body.loveLanguages)
        ? body.loveLanguages.slice(0, 5)
        : existingProfile?.loveLanguages || [],
      lifestyleTraits: Array.isArray(body.lifestyleTraits)
        ? body.lifestyleTraits.slice(0, 12)
        : existingProfile?.lifestyleTraits || [],
      communicationStyle:
        body.communicationStyle ?? existingProfile?.communicationStyle ?? "",
      musicPreferences: Array.isArray(body.musicPreferences)
        ? body.musicPreferences.slice(0, 6)
        : existingProfile?.musicPreferences || [],
      movieGenres: Array.isArray(body.movieGenres)
        ? body.movieGenres.slice(0, 6)
        : existingProfile?.movieGenres || [],
      humourStyle: body.humourStyle ?? existingProfile?.humourStyle ?? "",
      idealDate: body.idealDate ?? existingProfile?.idealDate ?? "",
      interests,
      bio,
      photos: sanitizedPhotos,
      prompts: sanitizedPrompts,
      favoriteMemes: Array.isArray(body.favoriteMemes)
        ? body.favoriteMemes.slice(0, 4)
        : existingProfile?.favoriteMemes || [],
      incognitoMode: Boolean(existingProfile?.incognitoMode),
      showActivityStatus: existingProfile?.showActivityStatus !== false,
      lastActiveAt: new Date().toISOString(),
      active: true,
      paused: Boolean(body.paused),
      updatedAt: FieldValue.serverTimestamp(),
    };

    const profileRef = db.collection("profiles").doc(auth.uid);
    batch.set(profileRef, profilePayload, { merge: true });

    // Mirror prompts into `profilePrompts` collection
    batch.set(db.collection("profilePrompts").doc(auth.uid), {
      uid: auth.uid,
      prompts: sanitizedPrompts,
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (body.datingPreferences) {
      const minAge = Math.max(
        18,
        Math.min(60, Number(body.datingPreferences.ageRange?.min || 18))
      );
      const maxAge = Math.max(
        minAge,
        Math.min(65, Number(body.datingPreferences.ageRange?.max || 28))
      );
      const prefsRef = db.collection("preferences").doc(auth.uid);
      batch.set(
        prefsRef,
        {
          uid: auth.uid,
          interestedInGenders: Array.isArray(
            body.datingPreferences.interestedInGenders
          )
            ? body.datingPreferences.interestedInGenders
            : [],
          openToAllGenders: Boolean(body.datingPreferences.openToAllGenders),
          ageRange: { min: minAge, max: maxAge },
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }

    await batch.commit();

    const [savedProfile, savedPrefs] = await Promise.all([
      profileRef.get(),
      db.collection("preferences").doc(auth.uid).get(),
    ]);

    return NextResponse.json({
      ok: true,
      profile: savedProfile.data(),
      preferences: savedPrefs.data(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
