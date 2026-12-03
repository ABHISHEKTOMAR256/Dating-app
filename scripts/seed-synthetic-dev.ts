/**
 * Synthetic Local Development Seed Script
 * Creates synthetic student profiles (LPU, Punjab), curated `campus_places`,
 * and uploads synthetic SVG/PNG portraits into private Cloud Storage.
 *
 * Usage:
 *   Ensure .env.local (or Firebase Emulator env vars) are configured, then run:
 *   npm run seed:dev
 */
import { FieldValue } from "firebase-admin/firestore";
import { getAdminAuth, getAdminDb, getAdminStorage } from "../src/lib/firebase/admin.ts";
import { LPU_DEFAULT_CAMPUS_PLACES } from "../src/lib/campus-config.ts";

interface SyntheticStudent {
  uid: string;
  email: string;
  password: string;
  firstName: string;
  dob: string;
  age: number;
  course: string;
  academicYear: string;
  genderIdentity: string;
  sexualOrientation: string;
  pronouns: string;
  showGenderIdentity: boolean;
  showSexualOrientation: boolean;
  showPronouns: boolean;
  interestedInGenders: string[];
  openToAllGenders: boolean;
  relationshipIntention: string;
  interests: string[];
  bio: string;
  prompts: { prompt: string; answer: string }[];
  accentColor: string;
}

const SYNTHETIC_STUDENTS: SyntheticStudent[] = [
  {
    uid: "synthetic-ananya-lpu",
    email: "ananya.dev@lpu.in",
    password: "CampusTestPassword!2026",
    firstName: "Ananya",
    dob: "2004-05-14",
    age: 22,
    course: "B.Des Interaction Design",
    academicYear: "4th Year",
    genderIdentity: "Woman",
    sexualOrientation: "Bisexual",
    pronouns: "she/her",
    showGenderIdentity: true,
    showSexualOrientation: true,
    showPronouns: true,
    interestedInGenders: [],
    openToAllGenders: true,
    relationshipIntention: "Long-term relationship",
    interests: ["UI/UX & design", "Coffee walks", "Indie music", "Photography"],
    bio: "Usually sketching by the library courtyard or hunting down the best iced latte on campus.",
    prompts: [
      {
        prompt: "My ideal first date is...",
        answer: "An unhurried walk through the Botanical Garden followed by cold coffee at Unipolis.",
      },
      {
        prompt: "My biggest green flag is...",
        answer: "I always make playlists for friends before long train rides home.",
      },
      {
        prompt: "My favourite place on campus is...",
        answer: "The quiet corner steps near Block 37 right before sunset.",
      },
    ],
    accentColor: "#9E2A55",
  },
  {
    uid: "synthetic-kabir-lpu",
    email: "kabir.dev@lpu.in",
    password: "CampusTestPassword!2026",
    firstName: "Kabir",
    dob: "2005-02-19",
    age: 21,
    course: "B.Tech Computer Science",
    academicYear: "3rd Year",
    genderIdentity: "Man",
    sexualOrientation: "Straight",
    pronouns: "he/him",
    showGenderIdentity: true,
    showSexualOrientation: false,
    showPronouns: true,
    interestedInGenders: ["Woman"],
    openToAllGenders: false,
    relationshipIntention: "Long-term relationship",
    interests: ["Hackathons", "Badminton", "Chai & deep talks", "Film cinema"],
    bio: "Part-time systems nerd, full-time chai enthusiast. Looking for someone to debate cinema with.",
    prompts: [
      {
        prompt: "The way to win me over is...",
        answer: "Showing up with hot masala chai after a chaotic lab day.",
      },
      {
        prompt: "Let's debate this topic...",
        answer: "Whether midnight campus walks beat weekend café hopping.",
      },
      {
        prompt: "Together, we could...",
        answer: "Win a campus badminton doubles match and celebrate at UniMall.",
      },
    ],
    accentColor: "#6E1E3C",
  },
  {
    uid: "synthetic-riyan-lpu",
    email: "riyan.dev@lpu.co.in",
    password: "CampusTestPassword!2026",
    firstName: "Riyan",
    dob: "2004-09-08",
    age: 22,
    course: "MA Journalism & Mass Comm",
    academicYear: "Postgraduate",
    genderIdentity: "Non-Binary",
    sexualOrientation: "Queer",
    pronouns: "they/them",
    showGenderIdentity: true,
    showSexualOrientation: true,
    showPronouns: true,
    interestedInGenders: [],
    openToAllGenders: true,
    relationshipIntention: "Exploring my options",
    interests: ["Poetry", "Theatre & drama", "Photography", "Coffee walks"],
    bio: "Always carrying a 35mm camera and half-written poems. Big fan of warm lighting and kind people.",
    prompts: [
      {
        prompt: "A random fact I love is...",
        answer: "Sea otters hold hands while sleeping so they don't drift apart.",
      },
      {
        prompt: "One thing I wish people understood about me...",
        answer: "Rainy evenings on campus, lo-fi vinyl, and freshly baked croissants fuel my soul.",
      },
      {
        prompt: "I am looking for someone who...",
        answer: "Appreciates gentle honesty, curiosity, and weekend theatre rehearsals.",
      },
    ],
    accentColor: "#7D5BBF",
  },
];

function createSyntheticAvatarSvg(name: string, color: string): Buffer {
  const initial = name[0]?.toUpperCase() || "V";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#F8DCE6"/>
        <stop offset="55%" stop-color="#ECE4FA"/>
        <stop offset="100%" stop-color="${color}"/>
      </linearGradient>
    </defs>
    <rect width="600" height="750" fill="url(#g)"/>
    <circle cx="300" cy="310" r="115" fill="rgba(255,255,255,0.68)"/>
    <text x="300" y="348" font-family="Georgia, serif" font-size="110" font-weight="bold" fill="${color}" text-anchor="middle">${initial}</text>
    <text x="300" y="540" font-family="sans-serif" font-size="26" fill="#1F161D" text-anchor="middle">Synthetic Dev Profile · ${name}</text>
  </svg>`;
  return Buffer.from(svg, "utf8");
}

async function main() {
  const auth = getAdminAuth();
  const db = getAdminDb();
  const bucket = getAdminStorage().bucket();
  let useGcs = false;
  try {
    const [exists] = await bucket.exists();
    useGcs = exists;
  } catch {
    useGcs = false;
  }

  console.log("Seeding curated LPU campusLocations & campus_places...");
  for (const place of LPU_DEFAULT_CAMPUS_PLACES) {
    const payload = { ...place, createdAt: FieldValue.serverTimestamp() };
    await db.collection("campusLocations").doc(place.id).set(payload, { merge: true });
    await db.collection("campus_places").doc(place.id).set(payload, { merge: true });
  }

  for (const student of SYNTHETIC_STUDENTS) {
    console.log(`Seeding synthetic student: ${student.email}`);
    try {
      await auth.getUser(student.uid);
    } catch {
      await auth.createUser({
        uid: student.uid,
        email: student.email,
        password: student.password,
        emailVerified: true,
        displayName: student.firstName,
      });
    }

    const photoPath = `users/${student.uid}/photos/synthetic_1.svg`;
    const svgBuffer = createSyntheticAvatarSvg(
      student.firstName,
      student.accentColor
    );
    if (useGcs) {
      await bucket.file(photoPath).save(svgBuffer, {
        contentType: "image/svg+xml",
        resumable: false,
      });
    } else {
      const docId = Buffer.from(photoPath, "utf8").toString("base64url");
      await db.collection("media_objects").doc(docId).set({
        storagePath: photoPath,
        ownerUid: student.uid,
        campusId: "lpu-punjab",
        contentType: "image/svg+xml",
        dataBase64: svgBuffer.toString("base64"),
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    await db.collection("users").doc(student.uid).set({
      uid: student.uid,
      email: student.email,
      emailDomain: student.email.split("@")[1],
      campusId: "lpu-punjab",
      campusName: "Lovely Professional University, Punjab",
      dob: student.dob,
      ageVerified18Plus: true,
      onboardingComplete: true,
      isAdmin: false,
      suspended: false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    await db.collection("profiles").doc(student.uid).set({
      uid: student.uid,
      firstName: student.firstName,
      age: student.age,
      campusId: "lpu-punjab",
      campusName: "Lovely Professional University, Punjab",
      verifiedStudent: true,
      course: student.course,
      academicYear: student.academicYear,
      genderIdentity: student.genderIdentity,
      sexualOrientation: student.sexualOrientation,
      pronouns: student.pronouns,
      showGenderIdentity: student.showGenderIdentity,
      showSexualOrientation: student.showSexualOrientation,
      showPronouns: student.showPronouns,
      relationshipIntention: student.relationshipIntention,
      interests: student.interests,
      bio: student.bio,
      photos: [{ id: "synthetic_1", storagePath: photoPath, order: 0 }],
      prompts: student.prompts,
      favoriteMemes: [
        { memeId: "meme-college-1", reactionId: "literally_me" },
        { memeId: "meme-wholesome-1", reactionId: "green_flag" },
      ],
      videoVerified: true,
      verificationStatus: "Verified",
      active: true,
      paused: false,
      onlineStatus:
        student.uid === "synthetic-kabir-lpu" ? "offline" : "online",
      approxRegion:
        student.uid === "synthetic-kabir-lpu" ? null : "Punjab, IN",
      checkedInPlaceId:
        student.uid === "synthetic-ananya-lpu"
          ? "lpu-campus-brew-cafe"
          : student.uid === "synthetic-riyan-lpu"
          ? "lpu-unipolis-plaza"
          : null,
      ...(student.uid !== "synthetic-kabir-lpu"
        ? { lastActiveAt: FieldValue.serverTimestamp() }
        : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });

    await db.collection("memeReactions").doc(`${student.uid}__meme-college-1`).set({
      id: `${student.uid}__meme-college-1`,
      uid: student.uid,
      campusId: "lpu-punjab",
      memeId: "meme-college-1",
      category: "College life",
      reactionId: "literally_me",
      createdAt: FieldValue.serverTimestamp(),
    });

    await db.collection("preferences").doc(student.uid).set({
      uid: student.uid,
      interestedInGenders: student.interestedInGenders,
      openToAllGenders: student.openToAllGenders,
      ageRange: { min: 18, max: 28 },
      academicYears: [],
      courses: [],
      interests: [],
      relationshipIntentions: [],
      theme: "system",
      mapTheme: "light",
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  console.log("Synthetic development seeding complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
