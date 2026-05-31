import { useState } from "react";

export type AppTheme =
  | "glassmorphism"
  | "minimalist"
  | "technical"
  | "vintage"
  | "oled"
  | "forest"
  | "cstb"
  | "swiss"
  | "eink"
  | "hud";

export const APP_THEMES: AppTheme[] = [
  "glassmorphism", "minimalist", "technical", "vintage",
  "oled", "forest", "cstb", "swiss", "eink", "hud",
];

export function isAppTheme(value: string | null | undefined): value is AppTheme {
  return value != null && APP_THEMES.includes(value as AppTheme);
}

export function isDarkTheme(value: AppTheme): boolean {
  return value === "glassmorphism" || value === "technical" || value === "oled" || value === "hud";
}

/**
 * Global app theme and dark mode state.
 */
export function useAppTheme() {
  const [theme, setTheme] = useState<AppTheme>(() => {
    const stored = localStorage.getItem("theme");
    return isAppTheme(stored) ? stored : "cstb";
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem("pdf-viewer:isDark");
    if (saved !== null) return saved === "true";
    const activeTheme = localStorage.getItem("theme");
    return isAppTheme(activeTheme) ? isDarkTheme(activeTheme) : false;
  });

  const handleThemeChange = (t: AppTheme) => {
    setTheme(t);
    localStorage.setItem("theme", t);
    const nextDark = isDarkTheme(t);
    setIsDark(nextDark);
    localStorage.setItem("pdf-viewer:isDark", String(nextDark));
  };

  const handleDarkChange = (nextDark: boolean) => {
    setIsDark(nextDark);
    localStorage.setItem("pdf-viewer:isDark", String(nextDark));
  };

  return { theme, isDark, handleThemeChange, handleDarkChange };
}
