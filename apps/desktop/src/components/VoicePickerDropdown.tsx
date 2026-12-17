import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Clock,
  Loader2,
  Search,
  Square,
  Star,
  Volume2,
} from "lucide-react";
import type { LocaleCode } from "../i18n/locales";
import type { VoiceInfo } from "../lib/types";
import {
  getVoiceDisplayMeta,
  type VoiceAliasMap,
} from "../lib/voiceAliases";

interface VoicePickerDropdownProps {
  voices: VoiceInfo[];
  favoriteVoices?: VoiceInfo[];
  favoriteVoiceIds?: Set<string>;
  recentVoices: VoiceInfo[];
  recommendedVoices: VoiceInfo[];
  otherVoices: VoiceInfo[];
  voiceAliases: VoiceAliasMap;
  locale: LocaleCode;
  selectedVoice: string;
  onSelect: (shortName: string) => void;
  onPreview: (voice: VoiceInfo) => void;
  onToggleFavorite?: (shortName: string) => void;
  loadingPreviewVoice: string | null;
  playingPreviewVoice: string | null;
  favoritesLabel?: string;
  starVoiceLabel?: string;
  unstarVoiceLabel?: string;
  recentLabel: string;
  recommendedLabel: string;
  allVoicesLabel: string;
  searchPlaceholder?: string;
  isDark: boolean;
  align?: "left" | "right";
  placement?: "bottom" | "top";
  fullWidth?: boolean;
}

export function VoicePickerDropdown({
  voices,
  favoriteVoices = [],
  favoriteVoiceIds,
  recentVoices,
  recommendedVoices,
  otherVoices,
  voiceAliases,
  locale,
  selectedVoice,
  onSelect,
  onPreview,
  onToggleFavorite,
  loadingPreviewVoice,
  playingPreviewVoice,
  favoritesLabel = "Favorites",
  starVoiceLabel = "Pin to favorites",
  unstarVoiceLabel = "Remove from favorites",
  recentLabel,
  recommendedLabel,
  allVoicesLabel,
  searchPlaceholder,
  isDark: _isDark,
  align = "right",
  placement = "bottom",
  fullWidth = false,
}: VoicePickerDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activeVoice = useMemo(
    () => voices.find((v) => v.shortName === selectedVoice) ?? voices[0],
    [voices, selectedVoice]
  );

  const activeMeta = useMemo(
    () =>
      activeVoice
        ? getVoiceDisplayMeta(activeVoice, voiceAliases, locale)
        : null,
    [activeVoice, voiceAliases, locale]
  );

  useEffect(() => {
    if (!open) return;
    window.setTimeout(() => searchInputRef.current?.focus(), 20);

    function handleOutsideClick(e: globalThis.MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const { filteredFavorites, filteredRecent, filteredRec, filteredOther } =
    useMemo(() => {
      const q = query.trim().toLowerCase();
      const matches = (v: VoiceInfo) =>
        !q ||
        getVoiceDisplayMeta(v, voiceAliases, locale).searchText.includes(q);
      const favMatched = favoriteVoices.filter(matches);
      const favIds = new Set(favMatched.map((v) => v.shortName));
      const recentMatched = recentVoices.filter(
        (v) => !favIds.has(v.shortName) && matches(v)
      );
      const seenIds = new Set([
        ...favIds,
        ...recentMatched.map((v) => v.shortName),
      ]);
      return {
        filteredFavorites: favMatched,
        filteredRecent: recentMatched,
        filteredRec: recommendedVoices.filter(
          (v) => !seenIds.has(v.shortName) && matches(v)
        ),
        filteredOther: otherVoices
          .filter((v) => !seenIds.has(v.shortName) && matches(v))
          .slice(0, 80),
      };
    }, [
      query,
      favoriteVoices,
      recentVoices,
      recommendedVoices,
      otherVoices,
      voiceAliases,
      locale,
    ]);

  function renderVoiceRow(v: VoiceInfo, isRecommended: boolean) {
    const isSelected = v.shortName === selectedVoice;
    const isFavorite = favoriteVoiceIds?.has(v.shortName) ?? false;
    const isLoading = loadingPreviewVoice === v.shortName;
    const isPlaying = playingPreviewVoice === v.shortName;
    const meta = getVoiceDisplayMeta(v, voiceAliases, locale);

    return (
      <div
        key={v.shortName}
        className="group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition"
        style={{
          backgroundColor: isSelected ? "var(--nav-active-bg)" : "transparent",
          color: isSelected ? "var(--nav-active-text)" : "var(--text-primary)",
        }}
      >
        <button
          type="button"
          onClick={() => {
            onSelect(v.shortName);
            setOpen(false);
          }}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          <span className="flex h-4 w-4 shrink-0 items-center justify-center">
            {isSelected ? (
              <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            ) : isRecommended ? (
              <span className="text-[10px] text-[var(--accent-text)]">★</span>
            ) : null}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-xs font-medium">
                {meta.displayName}
              </span>
              {meta.personaTag && (
                <span className="shrink-0 rounded px-1 py-0.5 text-[9px] font-medium text-[var(--text-secondary)] bg-[var(--bg-ctrl)]">
                  {meta.personaTag}
                </span>
              )}
            </div>
            <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
              {meta.hasCustomAlias
                ? `${meta.defaultName} · ${v.locale} · ${v.gender}`
                : `${v.locale} · ${v.gender}`}
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(v.shortName);
              }}
              title={isFavorite ? unstarVoiceLabel : starVoiceLabel}
              aria-label={isFavorite ? unstarVoiceLabel : starVoiceLabel}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition ${
                isFavorite
                  ? "text-amber-400 hover:bg-amber-500/15"
                  : "text-[var(--text-muted)] opacity-60 hover:opacity-100 hover:text-amber-400 hover:bg-[var(--bg-ctrl)]"
              }`}
            >
              <Star
                className={`h-3.5 w-3.5 ${isFavorite ? "fill-amber-400" : ""}`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPreview(v);
            }}
            disabled={isLoading}
            title="Preview voice"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition disabled:opacity-60"
            style={{
              backgroundColor: isPlaying ? "var(--play-bg)" : "var(--bg-ctrl)",
              borderColor: isPlaying ? "transparent" : "var(--border-ctrl)",
              color: isPlaying ? "var(--play-text)" : "var(--text-secondary)",
            }}
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isPlaying ? (
              <Square className="h-2.5 w-2.5 fill-current" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={rootRef} data-no-drag className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
          fullWidth ? "w-full justify-between" : "max-w-[235px]"
        }`}
        style={{
          backgroundColor: open ? "var(--nav-active-bg)" : "var(--bg-ctrl)",
          borderColor: open ? "var(--border-focus)" : "var(--border-ctrl)",
          color: "var(--text-primary)",
        }}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Volume2 className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
          <span className="truncate">
            {activeMeta?.compactLabel ?? activeVoice?.friendlyName ?? selectedVoice}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-50 w-80 overflow-hidden rounded-xl border shadow-2xl ${
            align === "left" ? "left-0" : "right-0"
          } ${placement === "top" ? "bottom-full mb-2" : "top-full mt-2"}`}
          style={{
            backgroundColor: "var(--bg-panel)",
            borderColor: "var(--border-ctrl)",
            color: "var(--text-primary)",
          }}
        >
          {/* Search input */}
          <div
            className="flex items-center gap-2 border-b px-3 py-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                searchPlaceholder ?? "Search alias, voice (zh-CN, Yunxi...)"
              }
              className="w-full bg-transparent text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
            />
          </div>

          {/* Scrollable Voice List */}
          <div className="max-h-64 overflow-y-auto p-2">
            {filteredFavorites.length > 0 && (
              <div className="mb-2">
                <div className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                  <Star className="h-3 w-3 fill-amber-400" />
                  <span>{favoritesLabel}</span>
                </div>
                <div className="space-y-0.5">
                  {filteredFavorites.map((v) => renderVoiceRow(v, false))}
                </div>
              </div>
            )}

            {filteredRecent.length > 0 && (
              <div className="mb-2">
                <div className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Clock className="h-3 w-3" />
                  <span>{recentLabel}</span>
                </div>
                <div className="space-y-0.5">
                  {filteredRecent.map((v) => renderVoiceRow(v, false))}
                </div>
              </div>
            )}

            {filteredRec.length > 0 && (
              <div className="mb-2">
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {recommendedLabel}
                </div>
                <div className="space-y-0.5">
                  {filteredRec.map((v) => renderVoiceRow(v, true))}
                </div>
              </div>
            )}

            {filteredOther.length > 0 && (
              <div>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {allVoicesLabel}
                </div>
                <div className="space-y-0.5">
                  {filteredOther.map((v) => renderVoiceRow(v, false))}
                </div>
              </div>
            )}

            {filteredFavorites.length === 0 &&
              filteredRecent.length === 0 &&
              filteredRec.length === 0 &&
              filteredOther.length === 0 && (
                <div className="py-6 text-center text-xs text-[var(--text-muted)]">
                  No matching voices
                </div>
              )}
          </div>
        </div>
      )}
    </div>
  );
}
