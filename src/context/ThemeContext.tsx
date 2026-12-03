"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { MapThemeMode, ThemeMode, UserPreferences } from "@/lib/types";

interface ThemeContextValue {
  themeMode: ThemeMode;
  resolvedTheme: "light" | "dark";
  mapTheme: MapThemeMode;
  setThemeMode: (mode: ThemeMode, persist?: boolean) => void;
  toggleTheme: () => void;
  setMapTheme: (mode: MapThemeMode, persist?: boolean) => void;
  hydrateFromPreferences: (prefs: Partial<UserPreferences> | null) => void;
  setAuthTokenGetter: (getter: () => Promise<string | null>) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const LOCAL_THEME_KEY = "vc_theme_mode";
const LOCAL_MAP_THEME_KEY = "vc_map_theme";

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  const [systemPref, setSystemPref] = useState<"light" | "dark">("light");
  const [mapTheme, setMapThemeState] = useState<MapThemeMode>("light");
  const [tokenGetter, setTokenGetterState] = useState<
    (() => Promise<string | null>) | null
  >(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (e: MediaQueryListEvent) => {
      setSystemPref(e.matches ? "dark" : "light");
    };
    media.addEventListener("change", listener);

    const timer = setTimeout(() => {
      setSystemPref(getSystemTheme());
      try {
        const savedTheme = localStorage.getItem(
          LOCAL_THEME_KEY
        ) as ThemeMode | null;
        const savedMap = localStorage.getItem(
          LOCAL_MAP_THEME_KEY
        ) as MapThemeMode | null;
        if (savedTheme && ["light", "dark", "system"].includes(savedTheme)) {
          setThemeModeState(savedTheme);
        }
        if (savedMap && ["light", "dark"].includes(savedMap)) {
          setMapThemeState(savedMap);
        }
      } catch {
        // Ignore storage errors
      }
    }, 0);

    return () => {
      clearTimeout(timer);
      media.removeEventListener("change", listener);
    };
  }, []);

  const resolvedTheme: "light" | "dark" =
    themeMode === "system" ? systemPref : themeMode;

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === "dark") {
      root.classList.add("dark");
      root.style.colorScheme = "dark";
    } else {
      root.classList.remove("dark");
      root.style.colorScheme = "light";
    }
  }, [resolvedTheme]);

  const persistPreferences = useCallback(
    async (payload: { theme?: ThemeMode; mapTheme?: MapThemeMode }) => {
      if (!tokenGetter) return;
      try {
        const token = await tokenGetter();
        if (!token) return;
        await fetch("/api/preferences", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
      } catch {
        // Non-blocking theme persistence
      }
    },
    [tokenGetter]
  );

  const setThemeMode = useCallback(
    (mode: ThemeMode, persist = true) => {
      setThemeModeState(mode);
      try {
        localStorage.setItem(LOCAL_THEME_KEY, mode);
      } catch {
        // Ignore
      }
      if (persist) {
        void persistPreferences({ theme: mode });
      }
    },
    [persistPreferences]
  );

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = resolvedTheme === "dark" ? "light" : "dark";
    setThemeMode(next, true);
  }, [resolvedTheme, setThemeMode]);

  const setMapTheme = useCallback(
    (mode: MapThemeMode, persist = true) => {
      setMapThemeState(mode);
      try {
        localStorage.setItem(LOCAL_MAP_THEME_KEY, mode);
      } catch {
        // Ignore
      }
      if (persist) {
        void persistPreferences({ mapTheme: mode });
      }
    },
    [persistPreferences]
  );

  const hydrateFromPreferences = useCallback(
    (prefs: Partial<UserPreferences> | null) => {
      if (!prefs) return;
      if (prefs.theme && ["light", "dark", "system"].includes(prefs.theme)) {
        setThemeModeState(prefs.theme);
        try {
          localStorage.setItem(LOCAL_THEME_KEY, prefs.theme);
        } catch {
          // Ignore
        }
      }
      if (prefs.mapTheme && ["light", "dark"].includes(prefs.mapTheme)) {
        setMapThemeState(prefs.mapTheme);
        try {
          localStorage.setItem(LOCAL_MAP_THEME_KEY, prefs.mapTheme);
        } catch {
          // Ignore
        }
      }
    },
    []
  );

  const setAuthTokenGetter = useCallback(
    (getter: () => Promise<string | null>) => {
      setTokenGetterState(() => getter);
    },
    []
  );

  const value = useMemo(
    () => ({
      themeMode,
      resolvedTheme,
      mapTheme,
      setThemeMode,
      toggleTheme,
      setMapTheme,
      hydrateFromPreferences,
      setAuthTokenGetter,
    }),
    [
      themeMode,
      resolvedTheme,
      mapTheme,
      setThemeMode,
      toggleTheme,
      setMapTheme,
      hydrateFromPreferences,
      setAuthTokenGetter,
    ]
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
