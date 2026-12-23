import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  FileAudio,
  FolderOpen,
  History,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Settings,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type { TranslationDict } from "../i18n/locales";
import type { McpHistoryEntry } from "../lib/types";
import {
  clearMcpHistoryBridge,
  deleteMcpHistoryEntryBridge,
  listMcpHistoryBridge,
  readLocalAudioBase64Bridge,
  revealInFileManagerBridge,
} from "../lib/ttsBridge";
import { shortVoiceLabel } from "../lib/quickReadBridge";

interface McpHistoryDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onEntriesCountChange?: (count: number) => void;
  t: TranslationDict;
  isDark: boolean;
}

function formatDuration(secs: number): string {
  if (!Number.isFinite(secs) || secs <= 0) return "0:00";
  const rounded = Math.round(secs);
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "";
  try {
    const d = new Date(ms);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

function mimeTypeForPath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".wav")) return "audio/wav";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  if (lower.endsWith(".m4a")) return "audio/mp4";
  if (lower.endsWith(".flac")) return "audio/flac";
  return "audio/mpeg";
}

function base64ToObjectUrl(base64: string, mime: string): string {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mime });
  return URL.createObjectURL(blob);
}

export function McpHistoryDrawer({
  open,
  onClose,
  onOpenSettings,
  onEntriesCountChange,
  t,
  isDark,
}: McpHistoryDrawerProps) {
  const [entries, setEntries] = useState<McpHistoryEntry[]>([]);
  const [historyPath, setHistoryPath] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<string>("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Audio audition state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlCacheRef = useRef<Map<string, string>>(new Map());
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listMcpHistoryBridge();
      setEntries(res.entries);
      setHistoryPath(res.historyPath);
      onEntriesCountChange?.(res.entries.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [onEntriesCountChange]);

  useEffect(() => {
    if (open) {
      void loadHistory();
    }
  }, [open, loadHistory]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Cleanup cached object URLs on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
      }
      for (const url of objectUrlCacheRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      objectUrlCacheRef.current.clear();
    };
  }, []);

  const stopAudition = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlaying(false);
    setCurrentTime(0);
    setActiveEntryId(null);
  }, []);

  const handleTogglePlay = useCallback(
    async (entry: McpHistoryEntry) => {
      if (!entry.fileExists) return;
      setError(null);

      // Toggle existing active entry
      if (activeEntryId === entry.id && audioRef.current) {
        if (isPlaying) {
          audioRef.current.pause();
          setIsPlaying(false);
        } else {
          try {
            await audioRef.current.play();
            setIsPlaying(true);
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          }
        }
        return;
      }

      // Load and play a new entry
      setLoadingAudioId(entry.id);
      try {
        let url = objectUrlCacheRef.current.get(entry.audioPath);
        if (!url) {
          const b64 = await readLocalAudioBase64Bridge(entry.audioPath);
          url = base64ToObjectUrl(b64, mimeTypeForPath(entry.audioPath));
          objectUrlCacheRef.current.set(entry.audioPath, url);
        }

        if (!audioRef.current) {
          const el = new Audio();
          el.addEventListener("timeupdate", () => {
            setCurrentTime(el.currentTime || 0);
          });
          el.addEventListener("loadedmetadata", () => {
            setAudioDuration(Number.isFinite(el.duration) ? el.duration : 0);
          });
          el.addEventListener("ended", () => {
            setIsPlaying(false);
          });
          el.addEventListener("pause", () => {
            setIsPlaying(false);
          });
          el.addEventListener("play", () => {
            setIsPlaying(true);
          });
          audioRef.current = el;
        }

        const audio = audioRef.current;
        audio.pause();
        audio.src = url;
        audio.currentTime = 0;
        setActiveEntryId(entry.id);
        setCurrentTime(0);
        setAudioDuration(entry.durationSecs || 0);
        await audio.play();
        setIsPlaying(true);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setIsPlaying(false);
      } finally {
        setLoadingAudioId(null);
      }
    },
    [activeEntryId, isPlaying]
  );

  const handleSeek = (nextSecs: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = nextSecs;
    setCurrentTime(nextSecs);
  };

  const handleReveal = async (path: string) => {
    try {
      await revealInFileManagerBridge(path);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCopyPath = async (entry: McpHistoryEntry) => {
    try {
      await navigator.clipboard.writeText(entry.audioPath);
      setCopiedId(entry.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === entry.id ? null : prev));
      }, 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      await deleteMcpHistoryEntryBridge(id);
      if (activeEntryId === id) {
        stopAudition();
      }
      setEntries((prev) => {
        const next = prev.filter((e) => e.id !== id);
        onEntriesCountChange?.(next.length);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleClearAll = async () => {
    if (entries.length === 0) return;
    if (!window.confirm(t.mcpOutputsClearConfirm)) return;
    try {
      await clearMcpHistoryBridge();
      stopAudition();
      setEntries([]);
      onEntriesCountChange?.(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.voice.toLowerCase().includes(q) ||
        e.audioPath.toLowerCase().includes(q) ||
        e.textPreview.toLowerCase().includes(q)
    );
  }, [entries, search]);

  const activeEntry = useMemo(
    () => entries.find((e) => e.id === activeEntryId) ?? null,
    [entries, activeEntryId]
  );

  if (!open) return null;

  const effectiveDuration =
    audioDuration > 0 ? audioDuration : activeEntry?.durationSecs || 0;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t.mcpOutputsTitle}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside
        className="safe-top safe-bottom relative z-10 flex h-full w-full max-w-[460px] flex-col border-l shadow-2xl"
        style={{
          backgroundColor: "var(--bg-panel)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-start justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History
                className="h-4 w-4 shrink-0"
                style={{ color: "var(--accent-dot)" }}
              />
              <h2 className="truncate text-sm font-semibold">
                {t.mcpOutputsTitle}
              </h2>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: "var(--badge-bg)",
                  color: "var(--badge-text)",
                }}
              >
                {entries.length}
              </span>
            </div>
            <p
              className="mt-1 text-[11px] leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {t.mcpOutputsSubtitle}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => void loadHistory()}
              disabled={loading}
              title={t.mcpOutputsRefresh}
              className="rounded-lg border p-1.5 transition hover:border-[var(--border-focus)] disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-ctrl)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
            </button>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearAll()}
                title={t.mcpOutputsClearAll}
                className="rounded-lg border p-1.5 transition hover:border-rose-400/60 hover:text-rose-400"
                style={{
                  backgroundColor: "var(--bg-ctrl)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title={t.dismiss}
              className="rounded-lg border p-1.5 transition hover:border-[var(--border-focus)]"
              style={{
                backgroundColor: "var(--bg-ctrl)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        {entries.length > 0 && (
          <div
            className="border-b px-5 py-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
              style={{
                backgroundColor: "var(--bg-ctrl)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--text-secondary)" }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.mcpOutputsSearchPlaceholder}
                className="w-full bg-transparent text-xs outline-none placeholder:opacity-60"
                style={{ color: "var(--text-primary)" }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="opacity-60 hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Active Audition Mini-Player */}
        {activeEntry && (
          <div
            className="border-b px-5 py-3"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: isDark
                ? "rgba(45, 212, 191, 0.08)"
                : "rgba(13, 148, 136, 0.06)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Volume2
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: "var(--accent-dot)" }}
                />
                <span className="truncate text-xs font-semibold">
                  {activeEntry.title}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleTogglePlay(activeEntry)}
                  className="rounded-md px-2 py-1 text-[11px] font-medium transition hover:opacity-90"
                  style={{
                    backgroundColor: "var(--cta-bg)",
                    color: "var(--cta-text)",
                  }}
                >
                  {isPlaying ? (
                    <Pause className="h-3 w-3" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={stopAudition}
                  className="rounded-md border p-1 transition hover:border-[var(--border-focus)]"
                  style={{
                    backgroundColor: "var(--bg-ctrl)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <Square className="h-3 w-3" />
                </button>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span
                className="w-9 shrink-0 font-mono text-[10px]"
                style={{ color: "var(--text-secondary)" }}
              >
                {formatDuration(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={Math.max(effectiveDuration, 0.1)}
                step={0.05}
                value={Math.min(currentTime, Math.max(effectiveDuration, 0.1))}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="h-1 flex-1 cursor-pointer accent-teal-500"
              />
              <span
                className="w-9 shrink-0 text-right font-mono text-[10px]"
                style={{ color: "var(--text-secondary)" }}
              >
                {formatDuration(effectiveDuration)}
              </span>
            </div>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="mx-5 mt-3 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-400">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="break-all">{error}</span>
          </div>
        )}

        {/* Entries List */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading && entries.length === 0 ? (
            <div className="flex h-40 items-center justify-center gap-2 text-xs opacity-70">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div
                className="flex h-12 w-12 items-center justify-center rounded-2xl border"
                style={{
                  backgroundColor: "var(--bg-ctrl)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <FileAudio className="h-5 w-5" />
              </div>
              <h3 className="mt-3 text-xs font-semibold">
                {t.mcpOutputsEmptyTitle}
              </h3>
              <p
                className="mt-1.5 max-w-[300px] text-[11px] leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                {t.mcpOutputsEmptyBody}
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:border-[var(--border-focus)]"
                style={{
                  backgroundColor: "var(--bg-ctrl)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Settings className="h-3.5 w-3.5" />
                <span>{t.mcpOutputsOpenSettings}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEntries.map((entry) => {
                const isThisActive = activeEntryId === entry.id;
                const isThisPlaying = isThisActive && isPlaying;
                const isThisLoading = loadingAudioId === entry.id;
                const toolLabel =
                  entry.tool === "synthesize_markdown"
                    ? t.mcpOutputsToolMarkdown
                    : t.mcpOutputsToolSpeech;

                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border p-3.5 transition"
                    style={{
                      backgroundColor: "var(--bg-ctrl)",
                      borderColor: isThisActive
                        ? "var(--border-focus)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                            style={{
                              backgroundColor: "var(--badge-bg)",
                              color: "var(--badge-text)",
                            }}
                          >
                            {toolLabel}
                          </span>
                          <span className="truncate text-xs font-semibold">
                            {entry.title}
                          </span>
                        </div>
                        {entry.textPreview && (
                          <p
                            className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {entry.textPreview}
                          </p>
                        )}
                      </div>
                      <span
                        className="shrink-0 text-[10px]"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {formatTimestamp(entry.createdAtMs)}
                      </span>
                    </div>

                    {/* Metadata */}
                    <div
                      className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Volume2 className="h-3 w-3 opacity-70" />
                        {shortVoiceLabel(entry.voice)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock className="h-3 w-3 opacity-70" />
                        {formatDuration(entry.durationSecs)}
                      </span>
                      <span className="font-mono">
                        {formatBytes(entry.bytes)}
                      </span>
                      {!entry.fileExists && (
                        <span className="inline-flex items-center gap-1 text-amber-500">
                          <AlertCircle className="h-3 w-3" />
                          {t.mcpOutputsFileMissing}
                        </span>
                      )}
                    </div>

                    {/* File path */}
                    <div
                      className="mt-2 truncate rounded px-2 py-1 font-mono text-[10px] opacity-75"
                      title={entry.audioPath}
                      style={{
                        backgroundColor: isDark
                          ? "rgba(0,0,0,0.22)"
                          : "rgba(15,23,42,0.04)",
                      }}
                    >
                      {entry.audioPath}
                    </div>

                    {/* Actions */}
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!entry.fileExists || isThisLoading}
                          onClick={() => void handleTogglePlay(entry)}
                          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                          style={{
                            backgroundColor: "var(--cta-bg)",
                            color: "var(--cta-text)",
                          }}
                        >
                          {isThisLoading ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : isThisPlaying ? (
                            <Pause className="h-3 w-3" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                          <span>
                            {isThisPlaying ? t.mcpOutputsPause : t.mcpOutputsPlay}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={!entry.fileExists}
                          onClick={() => void handleReveal(entry.audioPath)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition hover:border-[var(--border-focus)] disabled:cursor-not-allowed disabled:opacity-40"
                          style={{
                            backgroundColor: "var(--bg-panel)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          <FolderOpen className="h-3 w-3" />
                          <span>{t.mcpOutputsReveal}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopyPath(entry)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition hover:border-[var(--border-focus)]"
                          style={{
                            backgroundColor: "var(--bg-panel)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {copiedId === entry.id ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              <span>{t.mcpOutputsCopiedPath}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>{t.mcpOutputsCopyPath}</span>
                            </>
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleDeleteEntry(entry.id)}
                        title={t.mcpOutputsRemove}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer: shared history file path */}
        {historyPath && (
          <div
            className="flex items-center justify-between gap-2 border-t px-5 py-2.5 text-[10px]"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <span className="shrink-0 font-medium">{t.mcpOutputsHistoryFile}:</span>
            <button
              type="button"
              onClick={() => void handleReveal(historyPath)}
              title={historyPath}
              className="min-w-0 truncate font-mono underline decoration-dotted underline-offset-2 hover:opacity-100"
            >
              {historyPath}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
