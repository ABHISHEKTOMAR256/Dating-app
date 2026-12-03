import type { CampusPlace } from "./types";

export interface CampusConfig {
  id: string;
  name: string;
  shortName: string;
  city: string;
  domains: string[];
  mapCenter: {
    lat: number;
    lng: number;
  };
  defaultZoom: number;
  boundaryPolygon: [number, number][]; // [lng, lat] coordinates for MapLibre GL JS
}

const DEFAULT_DOMAINS_STR =
  process.env.APPROVED_UNIVERSITY_DOMAINS ||
  process.env.NEXT_PUBLIC_APPROVED_UNIVERSITY_DOMAINS ||
  "*";

export function getApprovedDomains(): string[] {
  return DEFAULT_DOMAINS_STR.split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

export function isAnyEmailAllowed(): boolean {
  return getApprovedDomains().includes("*");
}

/**
 * Configurable campus registry.
 * LPU, Punjab is configured as the initial primary campus, with clean support
 * for adding or swapping campuses in one central location.
 */
export const CAMPUSES: CampusConfig[] = [
  {
    id: process.env.NEXT_PUBLIC_DEFAULT_CAMPUS_ID || "lpu-punjab",
    name:
      process.env.NEXT_PUBLIC_DEFAULT_CAMPUS_NAME ||
      "Lovely Professional University, Punjab",
    shortName: "LPU Punjab",
    city: "Phagwara, Punjab",
    domains: getApprovedDomains(),
    mapCenter: {
      lat: 31.2554,
      lng: 75.7049,
    },
    defaultZoom: 15.6,
    boundaryPolygon: [
      [75.6985, 31.2598],
      [75.7122, 31.2598],
      [75.7122, 31.2505],
      [75.6985, 31.2505],
      [75.6985, 31.2598],
    ],
  },
];

export function getDefaultCampus(): CampusConfig {
  return CAMPUSES[0];
}

export function extractEmailDomain(email: string): string {
  const parts = email.trim().toLowerCase().split("@");
  return parts.length === 2 ? parts[1] : "";
}

function isBasicValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim().toLowerCase());
}

export function isApprovedUniversityEmail(email: string): boolean {
  if (!isBasicValidEmail(email)) return false;
  const approved = getApprovedDomains();
  if (approved.includes("*")) return true;
  const domain = extractEmailDomain(email);
  return approved.some(
    (allowed) => domain === allowed || domain.endsWith(`.${allowed}`)
  );
}

export function resolveCampusForEmail(email: string): CampusConfig | null {
  if (!isBasicValidEmail(email)) return null;
  const domain = extractEmailDomain(email);
  const approved = getApprovedDomains();
  if (approved.includes("*")) {
    return getDefaultCampus();
  }

  for (const campus of CAMPUSES) {
    if (
      campus.domains.includes("*") ||
      campus.domains.some(
        (allowed) => domain === allowed || domain.endsWith(`.${allowed}`)
      )
    ) {
      return campus;
    }
  }
  return null;
}

export function getCampusById(campusId: string): CampusConfig {
  return CAMPUSES.find((c) => c.id === campusId) || getDefaultCampus();
}

export function calculateAge(dobIso: string): number {
  const dob = new Date(`${dobIso}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return 0;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())
  ) {
    age--;
  }
  return age;
}

export function isAdult18Plus(dobIso: string): boolean {
  const age = calculateAge(dobIso);
  return age >= 18 && age <= 99;
}

/**
 * Curated initial public campus locations for LPU, Punjab.
 * Covers cafés, meeting spots, libraries, sports grounds, restaurants,
 * landmarks, public event spaces, and suggested public date spots.
 */
export const LPU_DEFAULT_CAMPUS_PLACES: Omit<CampusPlace, "createdAt">[] = [
  {
    id: "lpu-unipolis-plaza",
    campusId: "lpu-punjab",
    name: "Unipolis Central Plaza",
    category: "event_spot",
    description:
      "Open-air central plaza near the main auditorium — lively, well-lit, and ideal for campus events and first meetups.",
    landmark: "Opposite Shanti Devi Mittal Auditorium",
    openHours: "7:00 AM – 9:30 PM",
    lat: 31.2554,
    lng: 75.7049,
    active: true,
  },
  {
    id: "lpu-unimall-food-court",
    campusId: "lpu-punjab",
    name: "UniMall Food Court & Restaurants",
    category: "restaurant",
    description:
      "Bustling campus dining atrium with casual cafés, restaurants, bakery stalls, and comfortable public seating.",
    landmark: "UniMall Ground & First Floor",
    openHours: "8:30 AM – 10:00 PM",
    lat: 31.2537,
    lng: 75.7034,
    active: true,
  },
  {
    id: "lpu-central-library",
    campusId: "lpu-punjab",
    name: "Central Library & Forecourt",
    category: "library",
    description:
      "Quiet public study spaces and shaded outdoor courtyard steps — ideal for focused study dates.",
    landmark: "Block 37 Central Library",
    openHours: "8:00 AM – 9:00 PM",
    lat: 31.2562,
    lng: 75.7062,
    active: true,
  },
  {
    id: "lpu-botanical-walk",
    campusId: "lpu-punjab",
    name: "Baldev Raj Mittal Botanical Date Walk",
    category: "date_spot",
    description:
      "Shaded pathways, seasonal blooms, and peaceful public benches for an unhurried afternoon walk.",
    landmark: "East Academic Lawn",
    openHours: "6:00 AM – 7:30 PM",
    lat: 31.2572,
    lng: 75.7081,
    active: true,
  },
  {
    id: "lpu-campus-brew-cafe",
    campusId: "lpu-punjab",
    name: "Campus Brew & Bistro Café",
    category: "cafe",
    description:
      "Cozy espresso bar and pastry nook near the innovation blocks, popular for relaxed conversation.",
    landmark: "Near Block 14 Plaza",
    openHours: "9:00 AM – 8:30 PM",
    lat: 31.2543,
    lng: 75.7072,
    active: true,
  },
  {
    id: "lpu-shanti-devi-landmark",
    campusId: "lpu-punjab",
    name: "Shanti Devi Mittal Auditorium Landmark",
    category: "landmark",
    description:
      "Iconic campus landmark and cultural venue easy to spot from anywhere on the main promenade.",
    landmark: "Central Academic Axis",
    openHours: "7:00 AM – 9:00 PM",
    lat: 31.2549,
    lng: 75.7044,
    active: true,
  },
  {
    id: "lpu-sports-complex",
    campusId: "lpu-punjab",
    name: "LPU Outdoor Sports Ground & Badminton Courts",
    category: "sports_ground",
    description:
      "Public track, badminton courts, and spectator bleachers for energetic active meetups.",
    landmark: "Near Indoor Sports Complex",
    openHours: "6:00 AM – 8:30 PM",
    lat: 31.2519,
    lng: 75.7069,
    active: true,
  },
  {
    id: "lpu-amphitheatre-meeting",
    campusId: "lpu-punjab",
    name: "Sunset Amphitheatre Meeting Steps",
    category: "meeting_spot",
    description:
      "Open terraced stone seating overlooking the central walkway where students meet around golden hour.",
    landmark: "Near Block 29 Promenade",
    openHours: "7:00 AM – 8:30 PM",
    lat: 31.2528,
    lng: 75.7056,
    active: true,
  },
];
