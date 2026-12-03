"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { CampusMapView, type OnlineCheckInUser } from "@/components/CampusMapView";
import { useAuth } from "@/context/AuthContext";
import { getDefaultCampus, type CampusConfig } from "@/lib/campus-config";
import type { CampusPlace } from "@/lib/types";

function MapPageContent() {
  const params = useSearchParams();
  const initialPlaceId = params.get("place");
  const { apiFetch, session, syncSession } = useAuth();
  const [campus, setCampus] = useState<CampusConfig>(getDefaultCampus());
  const [places, setPlaces] = useState<CampusPlace[]>([]);
  const [onlineByPlace, setOnlineByPlace] = useState<
    Record<string, OnlineCheckInUser[]>
  >({});
  const [nearbyOnline, setNearbyOnline] = useState<OnlineCheckInUser[]>([]);
  const [viewerLocationShared, setViewerLocationShared] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshPlaces = async (coords?: { lat: number; lng: number } | null) => {
    try {
      const qs = coords
        ? `?lat=${encodeURIComponent(coords.lat)}&lng=${encodeURIComponent(coords.lng)}`
        : "";
      const res = await apiFetch(`/api/campus-places${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load campus map.");
      if (data.campus) setCampus(data.campus);
      setPlaces(data.places || []);
      setOnlineByPlace(data.onlineByPlace || {});
      setNearbyOnline(data.nearbyOnline || []);
      setViewerLocationShared(Boolean(data.viewerLocationShared));
      await syncSession();
    } catch {
      // ignore transient refresh failure
    }
  };

  useEffect(() => {
    if (!session?.onboardingComplete) return;
    let cancelled = false;
    apiFetch("/api/campus-places")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to load campus map.");
        if (cancelled) return;
        if (data.campus) setCampus(data.campus);
        setPlaces(data.places || []);
        setOnlineByPlace(data.onlineByPlace || {});
        setNearbyOnline(data.nearbyOnline || []);
        setViewerLocationShared(Boolean(data.viewerLocationShared));
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load campus spots."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session?.onboardingComplete, apiFetch]);

  return (
    <AppShell>
      {loading ? (
        <div className="card-surface flex min-h-[420px] flex-col items-center justify-center rounded-[2rem] p-8">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--accent-rose)] border-t-[var(--accent-burgundy)]" />
          <p className="mt-3 text-sm text-[var(--text-secondary)]">
            Loading curated campus meeting spots...
          </p>
        </div>
      ) : error ? (
        <div className="card-surface rounded-[2rem] p-8 text-center">
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </div>
      ) : (
        <CampusMapView
          campus={campus}
          places={places}
          initialPlaceId={initialPlaceId}
          onlineByPlace={onlineByPlace}
          nearbyOnline={nearbyOnline}
          viewerLocationShared={viewerLocationShared}
          onCheckInChange={refreshPlaces}
        />
      )}
    </AppShell>
  );
}

export default function MapPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="card-surface flex min-h-[420px] items-center justify-center rounded-[2rem]">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-[var(--accent-rose)] border-t-[var(--accent-burgundy)]" />
          </div>
        </AppShell>
      }
    >
      <MapPageContent />
    </Suspense>
  );
}
