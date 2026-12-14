import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { TranslationDict } from "../i18n/locales";
import { THEME_OPTIONS, type ThemeId } from "../lib/theme";

export interface ThemeVisualSpec {
  id: ThemeId;
  refTag: string;
  canvas: string;
  sidebar: string;
  panel: string;
  article: string;
  border: string;
  text: string;
  muted: string;
  ctaBg: string;
  playBg: string;
  wavePlayed: string;
  waveIdle: string;
  cueBg: string;
  cueBorder: string;
}

export const THEME_VISUALS: Record<ThemeId, ThemeVisualSpec> = {
  monochrome: {
    id: "monochrome",
    refTag: "Linear / Cursor",
    canvas: "#0B0C0E",
    sidebar: "#101114",
    panel: "#121317",
    article: "#16181D",
    border: "rgba(255,255,255,0.10)",
    text: "#F4F4F5",
    muted: "#71717A",
    ctaBg: "#F4F4F5",
    playBg: "#F4F4F5",
    wavePlayed: "#E4E4E7",
    waveIdle: "#27272A",
    cueBg: "rgba(255,255,255,0.16)",
    cueBorder: "rgba(255,255,255,0.28)",
  },
  appleblue: {
    id: "appleblue",
    refTag: "Logic Pro / Xcode",
    canvas: "#121418",
    sidebar: "#17191E",
    panel: "#14161B",
    article: "#1B1E24",
    border: "rgba(255,255,255,0.10)",
    text: "#F1F5F9",
    muted: "#64748B",
    ctaBg: "#3B82F6",
    playBg: "#3B82F6",
    wavePlayed: "#60A5FA",
    waveIdle: "#2A2F3A",
    cueBg: "rgba(59,130,246,0.24)",
    cueBorder: "rgba(96,165,250,0.45)",
  },
  amberstudio: {
    id: "amberstudio",
    refTag: "Teenage Engineering",
    canvas: "#0C0C0E",
    sidebar: "#131316",
    panel: "#111114",
    article: "#18181C",
    border: "rgba(255,255,255,0.10)",
    text: "#F5F5F4",
    muted: "#78716C",
    ctaBg: "#F5F5F4",
    playBg: "#F59E0B",
    wavePlayed: "#F59E0B",
    waveIdle: "#292524",
    cueBg: "rgba(245,158,11,0.22)",
    cueBorder: "rgba(245,158,11,0.42)",
  },
  paperlight: {
    id: "paperlight",
    refTag: "Apple Notes / Notion",
    canvas: "#F6F6F7",
    sidebar: "#FBFBFB",
    panel: "#FFFFFF",
    article: "#FFFFFF",
    border: "rgba(15,23,42,0.12)",
    text: "#111827",
    muted: "#9CA3AF",
    ctaBg: "#111827",
    playBg: "#111827",
    wavePlayed: "#1F2937",
    waveIdle: "#E4E4E7",
    cueBg: "rgba(37,99,235,0.12)",
    cueBorder: "rgba(37,99,235,0.32)",
  },
};

export function getThemeLabel(id: ThemeId, t: TranslationDict): string {
  switch (id) {
    case "monochrome":
      return t.themeMonochrome;
    case "appleblue":
      return t.themeAppleBlue;
    case "amberstudio":
      return t.themeAmberStudio;
    case "paperlight":
      return t.themePaperLight;
  }
}

export function ThemeMiniPreview({
  themeId,
  compact = false,
}: {
  themeId: ThemeId;
  compact?: boolean;
}) {
  const v = THEME_VISUALS[themeId];
  const barHeights = [36, 64, 90, 52, 76, 100, 48, 70, 58, 40, 82, 50];

  return (
    <div
      className={`overflow-hidden rounded-lg border select-none ${
        compact ? "h-10 w-16 shrink-0" : "aspect-[16/10] w-full"
      }`}
      style={{
        backgroundColor: v.canvas,
        borderColor: v.border,
      }}
    >
      <div className="flex h-full w-full">
        {/* Mini Sidebar */}
        <div
          className={`flex flex-col justify-between border-r ${
            compact ? "w-4 p-1" : "w-[24%] p-2"
          }`}
          style={{
            backgroundColor: v.sidebar,
            borderColor: v.border,
          }}
        >
          <div className="space-y-1.5">
            <div className="flex gap-0.5">
              <span
                className={`${compact ? "h-1 w-1" : "h-1.5 w-1.5"} rounded-full bg-[#FF5F56]`}
              />
              <span
                className={`${compact ? "h-1 w-1" : "h-1.5 w-1.5"} rounded-full bg-[#FFBD2E]`}
              />
              <span
                className={`${compact ? "h-1 w-1" : "h-1.5 w-1.5"} rounded-full bg-[#27C93F]`}
              />
            </div>
            {!compact && (
              <div className="space-y-1 pt-1">
                <div
                  className="h-2 w-full rounded-sm"
                  style={{ backgroundColor: v.cueBg }}
                />
                <div
                  className="h-1.5 w-4/5 rounded-sm opacity-35"
                  style={{ backgroundColor: v.muted }}
                />
                <div
                  className="h-1.5 w-3/5 rounded-sm opacity-25"
                  style={{ backgroundColor: v.muted }}
                />
              </div>
            )}
          </div>
          {!compact && (
            <div
              className="h-2 w-full rounded-sm opacity-30"
              style={{ backgroundColor: v.muted }}
            />
          )}
        </div>

        {/* Mini Main Area */}
        <div className="flex flex-1 flex-col">
          {/* Mini Header */}
          <div
            className={`flex items-center justify-between border-b ${
              compact ? "h-2.5 px-1" : "h-5 px-2"
            }`}
            style={{
              backgroundColor: v.panel,
              borderColor: v.border,
            }}
          >
            <div
              className={`${compact ? "h-1 w-4" : "h-1.5 w-12"} rounded-full opacity-45`}
              style={{ backgroundColor: v.text }}
            />
            <div
              className={`${compact ? "h-1.5 w-3" : "h-2.5 w-8"} rounded-sm`}
              style={{ backgroundColor: v.ctaBg }}
            />
          </div>

          {/* Mini Split Editor + Highlight Preview */}
          <div className={`grid flex-1 grid-cols-2 ${compact ? "gap-0.5 p-1" : "gap-1.5 p-2"}`}>
            {/* Left editor lines */}
            <div
              className={`rounded-sm border ${compact ? "p-0.5" : "p-1.5"} space-y-1`}
              style={{
                backgroundColor: v.panel,
                borderColor: v.border,
              }}
            >
              <div
                className="h-1 w-3/4 rounded-full opacity-60"
                style={{ backgroundColor: v.text }}
              />
              <div
                className="h-1 w-full rounded-full opacity-25"
                style={{ backgroundColor: v.muted }}
              />
              {!compact && (
                <div
                  className="h-1 w-5/6 rounded-full opacity-25"
                  style={{ backgroundColor: v.muted }}
                />
              )}
            </div>

            {/* Right highlighted sentence card */}
            <div
              className={`rounded-sm border ${compact ? "p-0.5" : "p-1.5"} space-y-1`}
              style={{
                backgroundColor: v.article,
                borderColor: v.border,
              }}
            >
              <div
                className="h-1 w-2/3 rounded-full opacity-70"
                style={{ backgroundColor: v.text }}
              />
              <div
                className={`${compact ? "h-1.5" : "h-2.5"} w-full rounded-sm`}
                style={{
                  backgroundColor: v.cueBg,
                  border: `1px solid ${v.cueBorder}`,
                }}
              />
              {!compact && (
                <div
                  className="h-1 w-4/5 rounded-full opacity-30"
                  style={{ backgroundColor: v.muted }}
                />
              )}
            </div>
          </div>

          {/* Mini Bottom Waveform Bar */}
          <div
            className={`flex items-center gap-1 border-t ${
              compact ? "h-2.5 px-1" : "h-5 px-2"
            }`}
            style={{
              backgroundColor: v.panel,
              borderColor: v.border,
            }}
          >
            <span
              className={`${compact ? "h-1.5 w-1.5" : "h-3 w-3"} shrink-0 rounded-full`}
              style={{ backgroundColor: v.playBg }}
            />
            <div className="flex flex-1 items-end gap-[1.5px] h-[60%]">
              {barHeights.map((h, i) => (
                <span
                  key={i}
                  className="flex-1 rounded-full"
                  style={{
                    height: `${h}%`,
                    backgroundColor: i < 6 ? v.wavePlayed : v.waveIdle,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ThemePickerDropdownProps {
  theme: ThemeId;
  onChange: (next: ThemeId) => void;
  t: TranslationDict;
}

export function ThemePickerDropdown({
  theme,
  onChange,
  t,
}: ThemePickerDropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const currentMeta =
    THEME_OPTIONS.find((opt) => opt.id === theme) ?? THEME_OPTIONS[0];
  const currentLabel = getThemeLabel(theme, t);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: globalThis.MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} data-no-drag className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={t.appearanceLabel}
        className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition"
        style={{
          backgroundColor: open ? "var(--nav-active-bg)" : "var(--bg-ctrl)",
          borderColor: open ? "var(--border-focus)" : "var(--border-ctrl)",
          color: "var(--text-primary)",
        }}
      >
        <span
          className="h-3 w-3 shrink-0 rounded-full"
          style={{
            backgroundColor: currentMeta.swatchBg,
            border: `2px solid ${currentMeta.swatchAccent}`,
          }}
        />
        <span className="hidden xl:inline">{currentLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border p-2 shadow-2xl"
          style={{
            backgroundColor: "var(--bg-panel)",
            borderColor: "var(--border-ctrl)",
            color: "var(--text-primary)",
          }}
        >
          <div className="px-2 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {t.appearanceLabel}
          </div>
          <div className="space-y-1">
            {THEME_OPTIONS.map((opt) => {
              const active = opt.id === theme;
              const vis = THEME_VISUALS[opt.id];
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange(opt.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg p-1.5 text-left transition hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: active
                      ? "var(--nav-active-bg)"
                      : undefined,
                  }}
                >
                  <ThemeMiniPreview themeId={opt.id} compact />
                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate text-xs font-medium"
                      style={{
                        color: active
                          ? "var(--nav-active-text)"
                          : "var(--text-primary)",
                      }}
                    >
                      {getThemeLabel(opt.id, t)}
                    </div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">
                      {vis.refTag}
                    </div>
                  </div>
                  {active && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
