import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Clock,
  Loader2,
  RotateCcw,
  Search,
  Square,
  Star,
  Volume2,
  X,
} from "lucide-react";
import type { LocaleCode } from "../i18n/locales";
import type { DocumentBlock, VoiceInfo } from "../lib/types";
import {
  getVoiceDisplayMeta,
  type VoiceAliasMap,
} from "../lib/voiceAliases";

interface BlockVoicePopoverProps {
  block: DocumentBlock;
  anchorRect: DOMRect;
  defaultVoice: string;
  voices: VoiceInfo[];
  favoriteVoices: VoiceInfo[];
  favoriteVoiceIds: Set<string>;
  recentVoices: VoiceInfo[];
  recommendedVoices: VoiceInfo[];
  otherVoices: VoiceInfo[];
  voiceAliases: VoiceAliasMap;
  locale: LocaleCode;
  onSelectVoice: (shortName: string | null) => void;
  onPreview: (voice: VoiceInfo) => void;
  onToggleFavorite: (shortName: string) => void;
  onClose: () => void;
  loadingPreviewVoice: string | null;
  playingPreviewVoice: string | null;
  favoritesTabLabel: string;
  recentTabLabel: string;
  recommendedTabLabel: string;
  allTabLabel: string;
  emptyFavoritesHint: string;
  starVoiceLabel: string;
  unstarVoiceLabel: string;
  searchPlaceholder: string;
  resetToDefaultLabel: string;
}

type VoiceTab = "favorites" | "recent" | "recommended" | "all";

const POPOVER_WIDTH = 320;
const POPOVER_ESTIMATED_HEIGHT = 380;

export function BlockVoicePopover({
  block,
  anchorRect,
  defaultVoice,
  voices,
  favoriteVoices,
  favoriteVoiceIds,
  recentVoices,
  recommendedVoices,
  otherVoices,
  voiceAliases,
  locale,
  onSelectVoice,
  onPreview,
  onToggleFavorite,
  onClose,
  loadingPreviewVoice,
  playingPreviewVoice,
  favoritesTabLabel,
  recentTabLabel,
  recommendedTabLabel,
  allTabLabel,
  emptyFavoritesHint,
  starVoiceLabel,
  unstarVoiceLabel,
  searchPlaceholder,
  resetToDefaultLabel,
}: BlockVoicePopoverProps) {
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<VoiceTab>(() =>
    favoriteVoices.length > 0 ? "favorites" : "recommended"
  );
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      // Let block voice trigger buttons handle their own toggle/switch on click
      // without a mousedown-close + click-reopen race.
      if (target.closest("[data-block-voice-trigger]")) return;
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    const handleResize = () => onClose();

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [onClose]);

  const position = useMemo(() => {
    const margin = 10;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;

    let left = anchorRect.left;
    if (left + POPOVER_WIDTH > vw - margin) {
      left = Math.max(margin, vw - POPOVER_WIDTH - margin);
    }
    if (left < margin) left = margin;

    const spaceBelow = vh - anchorRect.bottom - margin;
    const openAbove =
      spaceBelow < POPOVER_ESTIMATED_HEIGHT && anchorRect.top > spaceBelow;
    const top = openAbove
      ? Math.max(margin, anchorRect.top - POPOVER_ESTIMATED_HEIGHT - 6)
      : Math.min(vh - margin - 200, anchorRect.bottom + 6);

    return { left, top };
  }, [anchorRect]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (v: VoiceInfo) => {
      if (!q) return true;
      const meta = getVoiceDisplayMeta(v, voiceAliases, locale);
      return (
        meta.displayName.toLowerCase().includes(q) ||
        meta.defaultName.toLowerCase().includes(q) ||
        meta.personaTag.toLowerCase().includes(q) ||
        v.shortName.toLowerCase().includes(q) ||
        v.locale.toLowerCase().includes(q) ||
        v.gender.toLowerCase().includes(q)
      );
    };
    return {
      favorites: favoriteVoices.filter(match),
      recent: recentVoices.filter(match),
      recommended: recommendedVoices.filter(match),
      all: [...recommendedVoices, ...otherVoices].filter(match),
    };
  }, [
    favoriteVoices,
    recentVoices,
    recommendedVoices,
    otherVoices,
    query,
    voiceAliases,
    locale,
  ]);

  const activeList = useMemo(() => {
    if (query.trim()) {
      const seen = new Set<string>();
      const out: VoiceInfo[] = [];
      for (const v of [
        ...filtered.favorites,
        ...filtered.recent,
        ...filtered.recommended,
        ...filtered.all,
      ]) {
        if (!seen.has(v.shortName)) {
          seen.add(v.shortName);
          out.push(v);
        }
      }
      return out;
    }
    switch (activeTab) {
      case "favorites":
        return filtered.favorites;
      case "recent":
        return filtered.recent;
      case "recommended":
        return filtered.recommended;
      case "all":
        return filtered.all;
    }
  }, [query, activeTab, filtered]);

  const tabs: Array<{ id: VoiceTab; label: string; count?: number }> = [
    { id: "favorites", label: favoritesTabLabel, count: favoriteVoices.length },
    { id: "recent", label: recentTabLabel, count: recentVoices.length },
    { id: "recommended", label: recommendedTabLabel },
    { id: "all", label: allTabLabel, count: voices.length },
  ];

  const defaultVoiceInfo = useMemo(
    () => voices.find((v) => v.shortName === defaultVoice),
    [voices, defaultVoice]
  );
  const defaultVoiceLabel = defaultVoiceInfo
    ? getVoiceDisplayMeta(defaultVoiceInfo, voiceAliases, locale).compactLabel
    : defaultVoice.replace("Neural", "");

  return createPortal(
    <div
      ref={popoverRef}
      data-no-drag
      className="fixed z-[120] w-80 overflow-hidden rounded-xl border shadow-2xl"
      style={{
        left: `${position.left}px`,
        top: `${position.top}px`,
        backgroundColor: "var(--bg-panel)",
        borderColor: "var(--border-ctrl)",
        color: "var(--text-primary)",
      }}
    >
      {/* Block context header */}
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-2"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-subtle)",
        }}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="rounded bg-[var(--bg-ctrl)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-text)]">
              {block.id}
            </span>
            <span className="truncate text-[11px] text-[var(--text-secondary)]">
              {block.plainText}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          aria-label="Close"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Reset to default button when block has an explicit override */}
      {block.hasVoiceOverride && (
        <div
          className="border-b px-2.5 py-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <button
            type="button"
            onClick={() => {
              onSelectVoice(null);
              onClose();
            }}
            className="flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition hover:bg-[var(--bg-hover)]"
            style={{
              borderColor: "var(--border-ctrl)",
              color: "var(--text-secondary)",
            }}
          >
            <span className="flex items-center gap-1.5">
              <RotateCcw className="h-3 w-3 text-[var(--accent-text)]" />
              <span>{resetToDefaultLabel}</span>
            </span>
            <span className="truncate font-mono text-[10px] text-[var(--text-muted)]">
              {defaultVoiceLabel}
            </span>
          </button>
        </div>
      )}

      {/* Search bar */}
      <div
        className="border-b p-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
          style={{
            backgroundColor: "var(--bg-ctrl)",
            borderColor: "var(--border-ctrl)",
          }}
        >
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full bg-transparent text-xs outline-none placeholder:text-[var(--text-muted)]"
          />
        </div>
      </div>

      {/* Category tabs */}
      {!query.trim() && (
        <div
          className="grid grid-cols-4 gap-1 border-b px-2 py-1.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition"
                style={{
                  backgroundColor: isActive
                    ? "var(--nav-active-bg)"
                    : "transparent",
                  color: isActive
                    ? "var(--nav-active-text)"
                    : "var(--text-muted)",
                }}
              >
                {tab.id === "favorites" && (
                  <Star
                    className={`h-2.5 w-2.5 shrink-0 ${
                      isActive ? "fill-current" : ""
                    }`}
                  />
                )}
                {tab.id === "recent" && (
                  <Clock className="h-2.5 w-2.5 shrink-0" />
                )}
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Voice list */}
      <div className="max-h-60 overflow-y-auto p-1.5">
        {activeList.length === 0 ? (
          <div className="px-3 py-6 text-center text-xs text-[var(--text-muted)]">
            {activeTab === "favorites" && !query.trim()
              ? emptyFavoritesHint
              : "—"}
          </div>
        ) : (
          activeList.map((v) => {
            const isSelected = v.shortName === block.voice;
            const isLoading = loadingPreviewVoice === v.shortName;
            const isPlaying = playingPreviewVoice === v.shortName;
            const isFavorite = favoriteVoiceIds.has(v.shortName);
            const meta = getVoiceDisplayMeta(v, voiceAliases, locale);

            return (
              <div
                key={v.shortName}
                className="group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition"
                style={{
                  backgroundColor: isSelected
                    ? "var(--nav-active-bg)"
                    : "transparent",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectVoice(v.shortName);
                    onClose();
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-[var(--accent-text)]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-medium">
                        {meta.displayName}
                      </span>
                      {meta.personaTag && (
                        <span className="shrink-0 rounded bg-[var(--bg-ctrl)] px-1 py-0.5 text-[9px] font-medium text-[var(--text-secondary)]">
                          {meta.personaTag}
                        </span>
                      )}
                    </div>
                    <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                      {v.locale} · {v.gender}
                    </div>
                  </div>
                </button>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(v.shortName);
                    }}
                    title={isFavorite ? unstarVoiceLabel : starVoiceLabel}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition ${
                      isFavorite
                        ? "text-amber-400 hover:bg-amber-500/15"
                        : "text-[var(--text-muted)] opacity-60 hover:bg-[var(--bg-ctrl)] hover:text-amber-400 hover:opacity-100"
                    }`}
                  >
                    <Star
                      className={`h-3 w-3 ${isFavorite ? "fill-amber-400" : ""}`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPreview(v);
                    }}
                    disabled={isLoading}
                    title="Preview voice"
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition disabled:opacity-60"
                    style={{
                      backgroundColor: isPlaying
                        ? "var(--play-bg)"
                        : "var(--bg-ctrl)",
                      borderColor: isPlaying
                        ? "transparent"
                        : "var(--border-ctrl)",
                      color: isPlaying
                        ? "var(--play-text)"
                        : "var(--text-secondary)",
                    }}
                  >
                    {isLoading ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : isPlaying ? (
                      <Square className="h-2.5 w-2.5 fill-current" />
                    ) : (
                      <Volume2 className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>,
    document.body
  );
}
