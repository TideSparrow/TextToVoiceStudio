export type ThemeId = "monochrome" | "appleblue" | "amberstudio" | "paperlight";

export interface ThemeMeta {
  id: ThemeId;
  isDark: boolean;
  swatchBg: string;
  swatchAccent: string;
}

export const THEME_OPTIONS: ThemeMeta[] = [
  {
    id: "monochrome",
    isDark: true,
    swatchBg: "#0B0C0E",
    swatchAccent: "#F4F4F5",
  },
  {
    id: "appleblue",
    isDark: true,
    swatchBg: "#121418",
    swatchAccent: "#3B82F6",
  },
  {
    id: "amberstudio",
    isDark: true,
    swatchBg: "#0C0C0E",
    swatchAccent: "#F59E0B",
  },
  {
    id: "paperlight",
    isDark: false,
    swatchBg: "#F6F6F7",
    swatchAccent: "#111827",
  },
];

export function isDarkTheme(id: ThemeId): boolean {
  return id !== "paperlight";
}

export function getNextTheme(current: ThemeId): ThemeId {
  const idx = THEME_OPTIONS.findIndex((t) => t.id === current);
  return THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length].id;
}

export function loadSavedTheme(): ThemeId {
  if (typeof window === "undefined") return "monochrome";
  const saved = window.localStorage.getItem("ets-theme");
  if (
    saved === "monochrome" ||
    saved === "appleblue" ||
    saved === "amberstudio" ||
    saved === "paperlight"
  ) {
    return saved;
  }
  if (saved === "light") return "paperlight";
  return "monochrome";
}
