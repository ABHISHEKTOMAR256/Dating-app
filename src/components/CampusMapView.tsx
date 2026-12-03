"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  BookOpen,
  CalendarHeart,
  Clock,
  Coffee,
  Compass,
  Landmark,
  MapPin,
  Moon,
  Send,
  Sparkles,
  Sun,
  Trophy,
  Users,
  Utensils,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import type { CampusConfig } from "@/lib/campus-config";
import { CAMPUS_PLACE_CATEGORIES } from "@/lib/constants";
import { photoProxyUrl } from "@/lib/server/sanitize";
import type {
  CampusPlace,
  CampusPlaceCategory,
  MatchRecord,
} from "@/lib/types";

function buildMapLibreStyle(isDark: boolean): maplibregl.StyleSpecification {
  const cartoKey = process.env.NEXT_PUBLIC_CARTO_API_KEY;
  const keySuffix = cartoKey ? `?key=${encodeURIComponent(cartoKey)}` : "";
  const tiles = isDark
    ? [
        `https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png${keySuffix}`,
        `https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png${keySuffix}`,
        `https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png${keySuffix}`,
      ]
    : [
        `https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png${keySuffix}`,
        `https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png${keySuffix}`,
        `https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png${keySuffix}`,
      ];

  return {
    version: 8,
    sources: {
      "campus-basemap": {
        type: "raster",
        tiles,
        tileSize: 256,
        attribution: "© OpenStreetMap contributors © CARTO",
      },
    },
    layers: [
      {
        id: "campus-basemap-layer",
        type: "raster",
        source: "campus-basemap",
        minzoom: 0,
        maxzoom: 20,
      },
    ],
  };
}

function CategoryIcon({ category }: { category: CampusPlaceCategory }) {
  switch (category) {
    case "cafe":
      return <Coffee className="h-4 w-4" />;
    case "restaurant":
      return <Utensils className="h-4 w-4" />;
    case "library":
      return <BookOpen className="h-4 w-4" />;
    case "sports_ground":
      return <Trophy className="h-4 w-4" />;
    case "landmark":
      return <Landmark className="h-4 w-4" />;
    case "event_spot":
      return <Users className="h-4 w-4" />;
    case "date_spot":
      return <CalendarHeart className="h-4 w-4" />;
    default:
      return <MapPin className="h-4 w-4" />;
  }
}

export type OnlineCheckInUser = {
  uid: string;
  firstName: string;
  age: number;
  course: string;
  approxRegion?: string;
};

export function CampusMapView({
  campus,
  places,
  initialPlaceId,
  onlineByPlace = {},
  onCheckInChange,
}: {
  campus: CampusConfig;
  places: CampusPlace[];
  initialPlaceId?: string | null;
  onlineByPlace?: Record<string, OnlineCheckInUser[]>;
  onCheckInChange?: () => Promise<void> | void;
}) {
  const { apiFetch, session } = useAuth();
  const { resolvedTheme, mapTheme, setMapTheme } = useTheme();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const initialSelected = useMemo(() => {
    if (initialPlaceId) {
      return places.find((p) => p.id === initialPlaceId) || places[0] || null;
    }
    return places[0] || null;
  }, [initialPlaceId, places]);

  const viewStateRef = useRef<{
    center: [number, number];
    zoom: number;
  }>({
    center: initialSelected
      ? [initialSelected.lng, initialSelected.lat]
      : [campus.mapCenter.lng, campus.mapCenter.lat],
    zoom: initialPlaceId ? 16.5 : campus.defaultZoom,
  });

  const [syncWithWebsiteTheme, setSyncWithWebsiteTheme] = useState(true);
  const effectiveMapTheme = syncWithWebsiteTheme ? resolvedTheme : mapTheme;

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedPlace, setSelectedPlace] = useState<CampusPlace | null>(
    initialSelected
  );
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState<string | null>(null);

  // Share spot in chat modal
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [sendingToMatchId, setSendingToMatchId] = useState<string | null>(null);
  const [shareSuccess, setShareSuccess] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);

  const myCheckedInPlaceId = session?.profile?.checkedInPlaceId || null;

  const handleToggleCheckIn = async (placeId: string) => {
    setCheckingIn(true);
    try {
      const leaving = myCheckedInPlaceId === placeId;
      const res = await apiFetch("/api/presence", {
        method: "POST",
        body: JSON.stringify(
          leaving
            ? { checkedInPlaceId: null }
            : { onlineStatus: "online", checkedInPlaceId: placeId }
        ),
      });
      if (res.ok && onCheckInChange) {
        await onCheckInChange();
      }
    } finally {
      setCheckingIn(false);
    }
  };

  const filteredPlaces = useMemo(() => {
    if (selectedCategory === "all") return places;
    return places.filter((p) => p.category === selectedCategory);
  }, [places, selectedCategory]);

  // Reinitialize MapLibre GL JS whenever color scheme or filtered markers change,
  // preserving zoom, center, and selected place.
  useEffect(() => {
    if (!mapContainerRef.current) return;

    const isDark = effectiveMapTheme === "dark";
    const styleSpec = buildMapLibreStyle(isDark);

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    let cancelled = false;
    let loaded = false;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: styleSpec,
      center: viewStateRef.current.center,
      zoom: viewStateRef.current.zoom,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    map.on("moveend", () => {
      const c = map.getCenter();
      viewStateRef.current.center = [c.lng, c.lat];
      viewStateRef.current.zoom = map.getZoom();
    });

    map.on("load", () => {
      if (cancelled) return;
      loaded = true;
      setMapLoading(false);
      setMapError(null);

      // Draw campus boundary polygon
      if (!map.getSource("campus-boundary")) {
        map.addSource("campus-boundary", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: { name: campus.name },
            geometry: {
              type: "Polygon",
              coordinates: [campus.boundaryPolygon],
            },
          },
        });

        map.addLayer({
          id: "campus-boundary-fill",
          type: "fill",
          source: "campus-boundary",
          paint: {
            "fill-color": isDark ? "#8A6FD1" : "#E87BA4",
            "fill-opacity": isDark ? 0.1 : 0.08,
          },
        });

        map.addLayer({
          id: "campus-boundary-line",
          type: "line",
          source: "campus-boundary",
          paint: {
            "line-color": isDark ? "#CBB8F5" : "#6E1E3C",
            "line-width": 2,
            "line-dasharray": [3, 2],
          },
        });
      }
    });

    map.on("error", () => {
      if (!cancelled && !loaded) {
        setMapLoading(false);
        setMapError(
          "Could not load map tiles right now. Check your network connection."
        );
      }
    });

    filteredPlaces.forEach((place) => {
      const isSelected = selectedPlace?.id === place.id;
      const onlineCount = (onlineByPlace[place.id] || []).length;
      const el = document.createElement("button");
      el.type = "button";
      el.ariaLabel = place.name;
      el.title =
        onlineCount > 0
          ? `${place.name} (${onlineCount} online here)`
          : place.name;
      el.style.position = "relative";
      el.style.width = isSelected ? "36px" : "28px";
      el.style.height = isSelected ? "36px" : "28px";
      el.style.borderRadius = "9999px";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.cursor = "pointer";
      el.style.border =
        onlineCount > 0
          ? "3px solid #10B981"
          : `3px solid ${isDark ? "#15121B" : "#FFFFFF"}`;
      el.style.background = isSelected
        ? isDark
          ? "#F2A8C2"
          : "#6E1E3C"
        : isDark
        ? "#CBB8F5"
        : "#E87BA4";
      el.style.boxShadow = "0 6px 16px rgba(0,0,0,0.28)";
      el.innerHTML = `<span style="width:8px;height:8px;border-radius:9999px;background:${
        isDark ? "#15121B" : "#FFFFFF"
      }"></span>${
        onlineCount > 0
          ? `<span style="position:absolute;top:-7px;right:-7px;min-width:18px;height:18px;padding:0 4px;border-radius:9999px;background:#10B981;color:#FFFFFF;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2px solid ${
              isDark ? "#15121B" : "#FFFFFF"
            };">${onlineCount}</span>`
          : ""
      }`;

      el.addEventListener("click", () => {
        setSelectedPlace(place);
        map.flyTo({ center: [place.lng, place.lat], zoom: 16.5, speed: 1.1 });
      });

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([place.lng, place.lat])
        .addTo(map);

      markersRef.current.push(marker);
    });

    mapRef.current = map;

    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [
    effectiveMapTheme,
    campus.name,
    campus.boundaryPolygon,
    filteredPlaces,
    selectedPlace?.id,
    onlineByPlace,
  ]);

  const handleSelectPlaceFromList = (place: CampusPlace) => {
    setSelectedPlace(place);
    viewStateRef.current.center = [place.lng, place.lat];
    mapRef.current?.flyTo({
      center: [place.lng, place.lat],
      zoom: 16.5,
      speed: 1.1,
    });
  };

  const handleCenterOnCampus = () => {
    mapRef.current?.flyTo({
      center: [campus.mapCenter.lng, campus.mapCenter.lat],
      zoom: campus.defaultZoom,
      speed: 1.1,
    });
  };

  const openShareModal = async () => {
    setShareModalOpen(true);
    setShareSuccess(null);
    setLoadingMatches(true);
    try {
      const res = await apiFetch("/api/matches");
      const data = await res.json();
      if (res.ok) setMatches(data.matches || []);
    } finally {
      setLoadingMatches(false);
    }
  };

  const handleShareToMatch = async (match: MatchRecord) => {
    if (!selectedPlace) return;
    setSendingToMatchId(match.id);
    try {
      const res = await apiFetch("/api/messages", {
        method: "POST",
        body: JSON.stringify({
          conversationId: match.conversationId,
          type: "campus_place",
          placePayload: {
            placeId: selectedPlace.id,
            name: selectedPlace.name,
            category: selectedPlace.category,
            description: selectedPlace.description,
            landmark: selectedPlace.landmark,
            lat: selectedPlace.lat,
            lng: selectedPlace.lng,
          },
        }),
      });
      if (res.ok) {
        setShareSuccess(
          `Suggested "${selectedPlace.name}" to ${match.otherProfile?.firstName || "your match"}!`
        );
      }
    } finally {
      setSendingToMatchId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="card-surface flex flex-col gap-4 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-soft-pink)] px-3 py-1 text-xs font-semibold text-[var(--accent-burgundy)]">
            <MapPin className="h-3.5 w-3.5" />
            MapLibre GL JS · Free Open Campus Map · {campus.shortName}
          </div>
          <h1 className="font-display mt-2 text-3xl font-semibold">
            Safe Campus Meeting Map
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Public cafés, libraries, sports grounds, and date spots within{" "}
            {campus.shortName}. No student locations or hostels are ever shown.
          </p>
        </div>

        {/* Auto-sync or independent map theme switcher */}
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={() => setSyncWithWebsiteTheme((v) => !v)}
            className={`rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              syncWithWebsiteTheme
                ? "border-[var(--accent-burgundy)] bg-[var(--bg-lavender)] text-[var(--accent-burgundy)]"
                : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            {syncWithWebsiteTheme ? "Auto Theme" : "Manual Map"}
          </button>

          <div className="flex items-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-1">
            <button
              type="button"
              onClick={() => {
                setSyncWithWebsiteTheme(false);
                setMapTheme("light");
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                effectiveMapTheme === "light"
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => {
                setSyncWithWebsiteTheme(false);
                setMapTheme("dark");
              }}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                effectiveMapTheme === "dark"
                  ? "bg-[var(--accent-burgundy)] text-white"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Dark
            </button>
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory("all")}
          className={`rounded-full px-4 py-2 text-xs font-semibold transition ${
            selectedCategory === "all"
              ? "bg-[var(--accent-burgundy)] text-white"
              : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
          }`}
        >
          All Spots ({places.length})
        </button>
        {CAMPUS_PLACE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.id)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
              selectedCategory === cat.id
                ? "bg-[var(--accent-burgundy)] text-white"
                : "border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            }`}
          >
            <CategoryIcon category={cat.id} />
            {cat.label}
          </button>
        ))}
      </div>

      {/* Map + Details Grid */}
      <div className="grid gap-5 lg:grid-cols-[1.45fr_1fr]">
        <div className="card-surface relative min-h-[440px] overflow-hidden rounded-[2rem]">
          <div ref={mapContainerRef} className="h-[440px] w-full lg:h-[520px]" />

          <button
            type="button"
            onClick={handleCenterOnCampus}
            className="absolute bottom-4 left-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3.5 py-2 text-xs font-semibold shadow-md backdrop-blur-sm hover:border-[var(--accent-burgundy)]"
          >
            <Compass className="h-3.5 w-3.5 text-[var(--accent-burgundy)]" />
            Center Campus
          </button>

          {mapLoading && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[var(--bg-surface)]/75 backdrop-blur-sm">
              <div className="h-9 w-9 animate-spin rounded-full border-2 border-[var(--accent-rose)] border-t-[var(--accent-burgundy)]" />
              <p className="mt-3 text-xs font-medium text-[var(--text-secondary)]">
                Loading {effectiveMapTheme} campus map...
              </p>
            </div>
          )}

          {mapError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[var(--bg-surface)] p-6 text-center">
              <MapPin className="h-10 w-10 text-[var(--accent-burgundy)]" />
              <p className="mt-3 max-w-md text-xs text-[var(--text-secondary)]">
                {mapError}
              </p>
            </div>
          )}
        </div>

        {/* Selected Place & Curated List */}
        <div className="flex flex-col gap-4">
          {selectedPlace && (
            <div className="card-surface rounded-3xl p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-lavender)] px-3 py-1 text-xs font-semibold text-[var(--accent-burgundy)]">
                  <CategoryIcon category={selectedPlace.category} />
                  {CAMPUS_PLACE_CATEGORIES.find(
                    (c) => c.id === selectedPlace.category
                  )?.label || "Campus Spot"}
                </span>
                {selectedPlace.openHours && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <Clock className="h-3.5 w-3.5" />
                    {selectedPlace.openHours}
                  </span>
                )}
              </div>

              <h2 className="font-display mt-3 text-2xl font-semibold">
                {selectedPlace.name}
              </h2>
              {selectedPlace.landmark && (
                <p className="mt-0.5 text-xs font-medium text-[var(--accent-burgundy)]">
                  {selectedPlace.landmark}
                </p>
              )}
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                {selectedPlace.description}
              </p>

              {/* Online opt-in check-ins at this public spot */}
              <div className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                    <Users className="h-3.5 w-3.5 text-emerald-500" />
                    Online here ({(onlineByPlace[selectedPlace.id] || []).length})
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    Opt-in public check-in only
                  </span>
                </div>
                {(onlineByPlace[selectedPlace.id] || []).length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(onlineByPlace[selectedPlace.id] || []).map((person) => (
                      <span
                        key={person.uid}
                        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        {person.firstName}, {person.age}
                        {person.approxRegion ? ` · ${person.approxRegion}` : ""}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                    No one has checked in here yet.
                  </p>
                )}
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={checkingIn}
                  onClick={() => handleToggleCheckIn(selectedPlace.id)}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition ${
                    myCheckedInPlaceId === selectedPlace.id
                      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:border-emerald-500"
                  }`}
                >
                  <MapPin className="h-4 w-4 text-emerald-500" />
                  {checkingIn
                    ? "Updating..."
                    : myCheckedInPlaceId === selectedPlace.id
                    ? "Leave Spot"
                    : "Check In Here (Online)"}
                </button>
                <button
                  type="button"
                  onClick={openShareModal}
                  className="romantic-gradient inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-95"
                >
                  <Send className="h-4 w-4" />
                  Propose Spot in Chat
                </button>
              </div>
            </div>
          )}

          <div className="card-surface flex-1 space-y-2 rounded-3xl p-4">
            <p className="px-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Curated Campus Locations
            </p>
            <div className="max-h-[280px] space-y-2 overflow-y-auto pr-1">
              {filteredPlaces.map((place) => {
                const active = selectedPlace?.id === place.id;
                return (
                  <button
                    key={place.id}
                    type="button"
                    onClick={() => handleSelectPlaceFromList(place)}
                    className={`flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition ${
                      active
                        ? "border-[var(--accent-burgundy)] bg-[var(--bg-soft-pink)]/45"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] hover:bg-[var(--bg-lavender)]/35"
                    }`}
                  >
                    <div className="mt-0.5 rounded-xl bg-[var(--bg-lavender)] p-2 text-[var(--accent-burgundy)]">
                      <CategoryIcon category={place.category} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold">
                          {place.name}
                        </p>
                        {(onlineByPlace[place.id] || []).length > 0 && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            {(onlineByPlace[place.id] || []).length}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-[var(--text-muted)]">
                        {place.landmark || place.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Share Spot Modal */}
      {shareModalOpen && selectedPlace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm">
          <div className="card-surface w-full max-w-md rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-2xl font-semibold">
                  Suggest {selectedPlace.name}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  Pick a match to propose this public campus spot in chat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-lavender)]/40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {shareSuccess && (
              <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[var(--bg-lavender)] px-4 py-3 text-xs font-semibold text-[var(--accent-burgundy)]">
                <Sparkles className="h-4 w-4" />
                {shareSuccess}
              </div>
            )}

            <div className="mt-4 max-h-64 space-y-2 overflow-y-auto">
              {loadingMatches ? (
                <p className="py-6 text-center text-sm text-[var(--text-muted)]">
                  Loading your matches...
                </p>
              ) : matches.length === 0 ? (
                <p className="py-6 text-center text-sm text-[var(--text-muted)]">
                  No active matches yet. Match with a student first to propose a
                  spot!
                </p>
              ) : (
                matches.map((match) => (
                  <div
                    key={match.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] p-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 overflow-hidden rounded-full bg-[var(--bg-soft-pink)]">
                        {match.otherProfile?.photos?.[0] && (
                          <img
                            src={photoProxyUrl(
                              match.otherProfile.photos[0].storagePath
                            )}
                            alt={match.otherProfile.firstName}
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold">
                          {match.otherProfile?.firstName},{" "}
                          {match.otherProfile?.age}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {match.otherProfile?.course}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={sendingToMatchId === match.id}
                      onClick={() => handleShareToMatch(match)}
                      className="romantic-gradient rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-95 disabled:opacity-50"
                    >
                      {sendingToMatchId === match.id ? "Sending..." : "Send"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
