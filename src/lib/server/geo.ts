export interface ApproxCoords {
  lat: number;
  lng: number;
  updatedAt?: string;
}

/**
 * Rounds coordinates to 3 decimal places (~110 m grid) so exact room-level
 * GPS coordinates are never persisted in Firestore.
 */
export function roundCoordForPrivacy(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Haversine distance in meters between two lat/lng points.
 */
export function computeDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.max(0, Math.round(R * c));
}

/**
 * Formats meter distance into dating-app-friendly rounded buckets so exact
 * triangulation of another student's private location is never exposed.
 */
export function formatPrivacyDistance(meters: number): {
  distanceMeters: number;
  distanceLabel: string;
} {
  if (meters < 150) {
    return {
      distanceMeters: 150,
      distanceLabel: "< 150 m away",
    };
  }
  if (meters < 1000) {
    const rounded = Math.round(meters / 50) * 50;
    return {
      distanceMeters: rounded,
      distanceLabel: `~${rounded} m away`,
    };
  }
  if (meters < 10000) {
    const km = (meters / 1000).toFixed(1);
    return {
      distanceMeters: Math.round(meters / 100) * 100,
      distanceLabel: `${km} km away`,
    };
  }
  const kmWhole = Math.round(meters / 1000);
  return {
    distanceMeters: kmWhole * 1000,
    distanceLabel: `${kmWhole} km away`,
  };
}
