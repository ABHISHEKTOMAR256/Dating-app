import { createHash } from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";

interface IpGeoResult {
  country?: string;
  region?: string;
  city?: string;
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return req.headers.get("x-real-ip")?.trim() || "";
}

function isLocalOrPrivateIp(ip: string): boolean {
  return (
    !ip ||
    ip === "::1" ||
    ip === "127.0.0.1" ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    ip.startsWith("172.16.") ||
    ip.startsWith("fc") ||
    ip.startsWith("fe80")
  );
}

function hashIpForAudit(ip: string): string {
  return createHash("sha256")
    .update(`${ip}:${process.env.FIREBASE_PROJECT_ID || "velvet"}`)
    .digest("hex")
    .slice(0, 20);
}

/**
 * Server-side approximate IP geolocation lookup (country/region only).
 * Never stores raw IP addresses publicly, never tracks movement history,
 * and never infers hostel/residence or treats IP as campus enrollment proof.
 */
async function lookupApproxGeo(ip: string): Promise<IpGeoResult> {
  if (isLocalOrPrivateIp(ip)) {
    return { country: "Local", region: "Development" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1800);
  try {
    const token = process.env.IPINFO_TOKEN;
    const url = token
      ? `https://api.ipinfo.io/lite/${encodeURIComponent(ip)}?token=${encodeURIComponent(
          token
        )}`
      : `https://ipinfo.io/${encodeURIComponent(ip)}/json`;

    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return {};
    const data = (await res.json()) as {
      country?: string;
      country_name?: string;
      region?: string;
      city?: string;
    };
    return {
      country: data.country_name || data.country || "Unknown",
      region: data.region || "Unknown",
    };
  } catch {
    return {};
  } finally {
    clearTimeout(timer);
  }
}

export async function recordSecurityLoginEvent(
  req: Request,
  uid: string
): Promise<void> {
  try {
    const ip = extractClientIp(req);
    const geo = await lookupApproxGeo(ip);
    const db = getAdminDb();

    const prevEventsSnap = await db
      .collection("securityEvents")
      .where("uid", "==", uid)
      .orderBy("createdAt", "desc")
      .limit(3)
      .get();

    const prevRegions = new Set(
      prevEventsSnap.docs
        .map((d) => `${d.data()?.country || ""}|${d.data()?.region || ""}`)
        .filter((v) => v !== "|")
    );

    const currentSignature = `${geo.country || ""}|${geo.region || ""}`;
    const isSuspiciousRegionChange =
      prevRegions.size > 0 &&
      currentSignature !== "|" &&
      currentSignature !== "Local|Development" &&
      !prevRegions.has(currentSignature);

    const eventRef = db.collection("securityEvents").doc();
    await eventRef.set({
      id: eventRef.id,
      uid,
      eventType: isSuspiciousRegionChange ? "suspicious_login" : "login",
      ipHash: ip ? hashIpForAudit(ip) : "unknown",
      country: geo.country || "Unknown",
      region: geo.region || "Unknown",
      userAgent: (req.headers.get("user-agent") || "").slice(0, 140),
      createdAt: FieldValue.serverTimestamp(),
    });

    if (isSuspiciousRegionChange) {
      const notifRef = db.collection("notifications").doc();
      await notifRef.set({
        id: notifRef.id,
        uid,
        type: "security_alert",
        neutralTitle: "Account Security Notice",
        personalizedTitle: `New login detected from ${geo.region}, ${geo.country}`,
        body: "We noticed a sign-in from an unfamiliar region. If this wasn't you, reset your password immediately in Settings.",
        link: "/settings?tab=security",
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking security telemetry
  }
}
