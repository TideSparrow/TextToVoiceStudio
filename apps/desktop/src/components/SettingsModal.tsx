import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AudioLines,
  BookOpenCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  Coffee,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  HardDriveUpload,
  Info,
  Keyboard,
  Loader2,
  MessageSquareQuote,
  Mic,
  Palette,
  Play,
  Plug,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  LOCALE_OPTIONS,
  type LocaleCode,
  type TranslationDict,
} from "../i18n/locales";
import { THEME_OPTIONS, type ThemeId } from "../lib/theme";
import {
  getThemeLabel,
  ThemeMiniPreview,
  THEME_VISUALS,
} from "./ThemePicker";
import { VoicePickerDropdown } from "./VoicePickerDropdown";
import { LocalVoiceSettingsPanel } from "./LocalVoiceSettingsPanel";
import { CloudTtsSettingsPanel } from "./CloudTtsSettingsPanel";
import { S3StorageSettingsPanel } from "./S3StorageSettingsPanel";
import { PronunciationRulesPanel } from "./PronunciationRulesPanel";
import {
  clearLocalModelCacheBridge,
  getLocalModelStorageStatsBridge,
} from "../lib/localVoiceBridge";
import type { VoiceAliasMap } from "../lib/voiceAliases";
import {
  BUY_ME_A_COFFEE_URL,
  clearAudioCacheBridge,
  getAudioCacheStatsBridge,
  getMcpServerInfoBridge,
  installMcpClientBridge,
  openExternalUrl,
  openLocalPathBridge,
  pickDirectoryBridge,
  pickFileBridge,
  REPO_URL,
  revealInFileManagerBridge,
  testMcpServerBridge,
  uninstallMcpClientBridge,
  updateAudioCacheSettingsBridge,
  type McpClientStatus,
  type McpServerInfo,
  type McpTestResult,
  type UpdateInfo,
  type UpdateInstallProgress,
} from "../lib/ttsBridge";

import { invoke } from "@tauri-apps/api/core";
import {
  formatShortcutForDisplay,
  openAccessibilitySettingsBridge,
  resetQuickReadPermissionBridge,
  triggerQuickReadDemoBridge,
} from "../lib/quickReadBridge";
import type {
  AudioCacheStats,
  LocalModelStorageStats,
  QuickReadPermissionStatus,
  QuickReadSettings,
  VoiceInfo,
} from "../lib/types";

export type SettingsSection =
  | "general"
  | "quickread"
  | "appearance"
  | "mcp"
  | "localvoice"
  | "cloudtts"
  | "storage"
  | "pronunciation"
  | "about";

interface SettingsModalProps {
  open: boolean;
  initialSection?: SettingsSection;
  onClose: () => void;
  isDark: boolean;
  t: TranslationDict;
  locale: LocaleCode;
  onChangeLocale: (next: LocaleCode) => void;
  theme: ThemeId;
  onChangeTheme: (next: ThemeId) => void;
  defaultExportDir: string;
  onChangeDefaultExportDir: (next: string) => void;
  customMcpBinaryPath: string;
  onChangeCustomMcpBinaryPath: (next: string) => void;
  appVersion: string;
  updateInfo: UpdateInfo | null;
  checkingUpdate: boolean;
  installingUpdate: boolean;
  updateProgress: UpdateInstallProgress | null;
  updateError: string | null;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  controlCls: string;
  inTauri: boolean;
  voices: VoiceInfo[];
  myVoices?: VoiceInfo[];
  favoriteVoices?: VoiceInfo[];
  favoriteVoiceIds?: Set<string>;
  onToggleFavoriteVoice?: (shortName: string) => void;
  voiceAliases: VoiceAliasMap;
  onPreviewVoice: (voice: VoiceInfo) => void;
  loadingPreviewVoice: string | null;
  playingPreviewVoice: string | null;
  quickReadSettings: QuickReadSettings;
  quickReadPermissions: QuickReadPermissionStatus | null;
  onChangeQuickReadSettings: (next: QuickReadSettings) => void;
  onRefreshQuickReadPermissions: () => Promise<QuickReadPermissionStatus | void>;
  onRequestQuickReadPermission: () => Promise<QuickReadPermissionStatus | void>;
  onAudioCacheCleared?: () => void;
  onOpenRecordMyVoice?: () => void;
  cloudVoicesCount?: number;
  onCloudConfigChanged?: () => void;
  s3StorageReady?: boolean;
  onS3ConfigChanged?: () => void;
}

type ConfigTab = "json" | "cli";

export function SettingsModal({
  open,
  initialSection = "general",
  onClose,
  isDark,
  t,
  locale,
  onChangeLocale,
  theme,
  onChangeTheme,
  defaultExportDir,
  onChangeDefaultExportDir,
  customMcpBinaryPath,
  onChangeCustomMcpBinaryPath,
  appVersion,
  updateInfo,
  checkingUpdate,
  installingUpdate,
  updateProgress,
  updateError,
  onCheckUpdate,
  onInstallUpdate,
  controlCls,
  inTauri,
  voices,
  myVoices = [],
  favoriteVoices = [],
  favoriteVoiceIds,
  onToggleFavoriteVoice,
  voiceAliases,
  onPreviewVoice,
  loadingPreviewVoice,
  playingPreviewVoice,
  quickReadSettings,
  quickReadPermissions,
  onChangeQuickReadSettings,
  onRefreshQuickReadPermissions,
  onRequestQuickReadPermission,
  onAudioCacheCleared,
  onOpenRecordMyVoice,
  cloudVoicesCount = 0,
  onCloudConfigChanged,
  s3StorageReady = false,
  onS3ConfigChanged,
}: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [mcpInfo, setMcpInfo] = useState<McpServerInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<McpTestResult | null>(null);
  const [busyClientId, setBusyClientId] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [justConnectedId, setJustConnectedId] = useState<string | null>(null);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [configTab, setConfigTab] = useState<ConfigTab>("json");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkingPerm, setCheckingPerm] = useState(false);
  const [permCheckNote, setPermCheckNote] = useState<string | null>(null);
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [cacheStats, setCacheStats] = useState<AudioCacheStats | null>(null);
  const [localModelStats, setLocalModelStats] =
    useState<LocalModelStorageStats | null>(null);
  const [clearLocalModelsToo, setClearLocalModelsToo] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);

  const zhVoices = useMemo(
    () =>
      voices.filter(
        (v) =>
          v.shortName.startsWith("local:") ||
          v.locale === "multilingual" ||
          v.locale.toLowerCase().startsWith("zh")
      ),
    [voices]
  );
  const enVoices = useMemo(
    () =>
      voices.filter(
        (v) =>
          v.shortName.startsWith("local:") ||
          v.locale === "multilingual" ||
          v.locale.toLowerCase().startsWith("en")
      ),
    [voices]
  );
  const zhRecommendedVoices = useMemo(
    () =>
      zhVoices.filter((v) =>
        [
          "zh-CN-XiaoxiaoNeural",
          "zh-CN-YunxiNeural",
          "zh-CN-YunjianNeural",
          "zh-CN-XiaoyiNeural",
        ].includes(v.shortName)
      ),
    [zhVoices]
  );
  const enRecommendedVoices = useMemo(
    () =>
      enVoices.filter((v) =>
        [
          "en-US-AvaMultilingualNeural",
          "en-US-AndrewMultilingualNeural",
          "en-GB-SoniaNeural",
          "en-US-BrianMultilingualNeural",
        ].includes(v.shortName)
      ),
    [enVoices]
  );

  // Capture custom global shortcut combo when recording
  useEffect(() => {
    if (!recordingShortcut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setRecordingShortcut(false);
        return;
      }
      // Ignore pure modifier presses until a main key is pressed
      if (
        ["Control", "Shift", "Alt", "Meta", "CapsLock", "Tab"].includes(e.key)
      ) {
        return;
      }

      const mods: string[] = [];
      if (e.metaKey) mods.push("CommandOrControl");
      if (e.ctrlKey) mods.push("Control");
      if (e.altKey) mods.push("Alt");
      if (e.shiftKey) mods.push("Shift");
      if (mods.length === 0) return;

      let mainKey = "";
      if (e.code.startsWith("Key") && e.code.length === 4) {
        mainKey = e.code.slice(3).toUpperCase();
      } else if (e.code.startsWith("Digit") && e.code.length === 6) {
        mainKey = e.code.slice(5);
      } else if (/^F([1-9]|1[0-2])$/.test(e.code)) {
        mainKey = e.code;
      } else if (e.code === "Space") {
        mainKey = "Space";
      } else if (e.key.length === 1 && /[a-zA-Z0-9]/.test(e.key)) {
        mainKey = e.key.toUpperCase();
      } else {
        return;
      }

      const combo = [...mods, mainKey].join("+");
      setRecordingShortcut(false);
      onChangeQuickReadSettings({
        ...quickReadSettings,
        shortcutEnabled: true,
        shortcut: combo,
      });
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingShortcut, quickReadSettings, onChangeQuickReadSettings]);

  async function refreshMcpInfo() {
    setLoadingInfo(true);
    setClientError(null);
    try {
      const info = await getMcpServerInfoBridge();
      setMcpInfo(info);
    } catch (err) {
      setClientError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingInfo(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    setSection(initialSection);
    void refreshMcpInfo();
    if (inTauri) {
      void getAudioCacheStatsBridge()
        .then(setCacheStats)
        .catch(() => {});
      void getLocalModelStorageStatsBridge()
        .then(setLocalModelStats)
        .catch(() => {});
    }
  }, [open, initialSection, inTauri]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const effectiveBinaryPath =
    customMcpBinaryPath.trim() ||
    mcpInfo?.binaryPath ||
    "/path/to/VoxFoundry/target/release/edge-tts-mcp";

  const isMcpReady =
    Boolean(customMcpBinaryPath.trim()) || Boolean(mcpInfo?.binaryExists);

  const jsonConfigSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            "voxfoundry": {
              command: effectiveBinaryPath,
              args: [],
            },
          },
        },
        null,
        2
      ),
    [effectiveBinaryPath]
  );

  const cliConfigSnippet = useMemo(() => {
    const escaped = effectiveBinaryPath.includes(" ")
      ? `"${effectiveBinaryPath}"`
      : effectiveBinaryPath;
    return `claude mcp add voxfoundry -- ${escaped}`;
  }, [effectiveBinaryPath]);

  const activeSnippet =
    configTab === "json" ? jsonConfigSnippet : cliConfigSnippet;

  const localizedTools = useMemo(
    () => [
      { name: "list_voices", desc: t.mcpToolListVoices },
      { name: "synthesize_speech", desc: t.mcpToolSynthesizeSpeech },
      { name: "synthesize_markdown", desc: t.mcpToolSynthesizeMarkdown },
      { name: "parse_markdown_script", desc: t.mcpToolParseMarkdown },
    ],
    [t]
  );

  if (!open) return null;

  async function copyText(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((cur) => (cur === key ? null : cur));
    }, 1800);
  }

  async function handleChooseExportDir() {
    const picked = await pickDirectoryBridge(
      t.defaultExportDirLabel,
      defaultExportDir || undefined
    );
    if (picked) {
      onChangeDefaultExportDir(picked);
    }
  }

  async function handleChooseMcpBinary() {
    const picked = await pickFileBridge(
      t.mcpBinaryPathLabel,
      effectiveBinaryPath
    );
    if (picked) {
      onChangeCustomMcpBinaryPath(picked);
      setTestResult(null);
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testMcpServerBridge(effectiveBinaryPath);
      setTestResult(res);
      if (res.ok && mcpInfo && !mcpInfo.binaryExists) {
        setMcpInfo({ ...mcpInfo, binaryExists: true });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        toolCount: 0,
        latencyMs: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  }

  function updateClientInState(updated: McpClientStatus) {
    setMcpInfo((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clients: prev.clients.map((c) => (c.id === updated.id ? updated : c)),
      };
    });
  }

  async function handleConnectClient(clientId: string) {
    setBusyClientId(clientId);
    setClientError(null);
    try {
      const updated = await installMcpClientBridge(
        clientId,
        effectiveBinaryPath
      );
      updateClientInState(updated);
      setJustConnectedId(clientId);
    } catch (err) {
      setClientError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyClientId(null);
    }
  }

  async function handleDisconnectClient(clientId: string) {
    setBusyClientId(clientId);
    setClientError(null);
    try {
      const updated = await uninstallMcpClientBridge(clientId);
      updateClientInState(updated);
      if (justConnectedId === clientId) setJustConnectedId(null);
    } catch (err) {
      setClientError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyClientId(null);
    }
  }

  function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
    if (bytes < 1024 * 1024) {
      return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  async function handleUpdateCacheSettings(patch: {
    enabled?: boolean;
    maxSizeMb?: number;
  }) {
    const next = {
      enabled: patch.enabled ?? cacheStats?.enabled ?? true,
      maxSizeMb: patch.maxSizeMb ?? cacheStats?.maxSizeMb ?? 200,
    };
    const updated = await updateAudioCacheSettingsBridge(next);
    setCacheStats(updated);
  }

  async function handleClearAudioCache() {
    setClearingCache(true);
    try {
      const updated = await clearAudioCacheBridge();
      setCacheStats(updated);
      if (clearLocalModelsToo) {
        const nextLocal = await clearLocalModelCacheBridge(true);
        setLocalModelStats(nextLocal);
        setClearLocalModelsToo(false);
      }
      onAudioCacheCleared?.();
    } finally {
      setClearingCache(false);
    }
  }

  const dividerCls = isDark ? "border-slate-800/80" : "border-slate-200";
  const subCardCls = `rounded-xl border p-3.5 transition ${
    isDark
      ? "border-slate-800/80 bg-[#0F1824]/75"
      : "border-slate-200/90 bg-slate-50/80"
  }`;

  const isZh = locale === "zh-CN";

  const navItems: {
    id: SettingsSection;
    label: string;
    icon: typeof SlidersHorizontal;
  }[] = [
    { id: "general", label: t.settingsNavGeneral, icon: SlidersHorizontal },
    {
      id: "quickread",
      label: isZh ? "全局划词朗读" : "Quick Read",
      icon: AudioLines,
    },
    { id: "appearance", label: t.appearanceLabel, icon: Palette },
    { id: "mcp", label: t.settingsNavMcp, icon: Plug },
    {
      id: "localvoice",
      label: isZh ? "本地语音与克隆" : "Local Voice & Clone",
      icon: Mic,
    },
    {
      id: "cloudtts",
      label: isZh ? "云端语音 (BYOK)" : "Cloud TTS (BYOK)",
      icon: Cloud,
    },
    {
      id: "storage",
      label:
        locale === "zh-CN"
          ? "云端存储 (R2 / S3)"
          : locale === "ja"
            ? "クラウド保存 (R2/S3)"
            : locale === "ko"
              ? "클라우드 저장소 (R2/S3)"
              : locale === "es"
                ? "Almacenamiento R2 / S3"
                : locale === "fr"
                  ? "Stockage R2 / S3"
                  : "Cloud Storage (R2/S3)",
      icon: HardDriveUpload,
    },
    {
      id: "pronunciation",
      label: isZh ? "发音规则与词典" : "Pronunciation Rules",
      icon: BookOpenCheck,
    },
    { id: "about", label: t.settingsNavAbout, icon: Info },
  ];

  const activeTitle =
    section === "general"
      ? t.pathsSectionTitle
      : section === "quickread"
        ? isZh
          ? "全局划词朗读悬浮球"
          : "Global Quick Read Orb"
        : section === "appearance"
          ? t.appearanceLabel
          : section === "mcp"
            ? t.mcpSectionTitle
            : section === "localvoice"
              ? isZh
                ? "本地语音与克隆"
                : "Local Voice & Clone"
              : section === "cloudtts"
                ? isZh
                  ? "云端语音引擎（BYOK）"
                  : "Cloud TTS Engines (BYOK)"
                : section === "storage"
                  ? isZh
                    ? "Cloudflare R2 / S3 一键上传配置"
                    : "Cloudflare R2 / S3 One-Click Upload"
                  : section === "pronunciation"
                ? isZh
                  ? "发音规则与词典"
                  : "Pronunciation Rules"
                : t.aboutSectionTitle;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm md:items-center md:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.navSettings}
        className="animate-sheet-up flex h-[90dvh] w-full flex-col overflow-hidden rounded-t-2xl border shadow-2xl md:h-[min(640px,84vh)] md:max-w-4xl md:flex-row md:rounded-2xl"
        style={{
          backgroundColor: "var(--bg-panel)",
          borderColor: "var(--border-ctrl)",
          color: "var(--text-primary)",
        }}
      >
        {/* Mobile Bottom-Sheet Drag Handle */}
        <div className="flex shrink-0 justify-center pb-1 pt-2.5 md:hidden">
          <div className="h-1 w-10 rounded-full bg-[var(--border-ctrl)]" />
        </div>

        {/* Left Settings Sidebar (Desktop / Tablet) */}
        <aside
          className="hidden w-52 shrink-0 flex-col border-r md:flex"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between px-4 pb-3 pt-4">
            <span className="text-xs font-semibold tracking-tight">
              {t.navSettings}
            </span>
            <kbd
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                isDark
                  ? "border-slate-800 bg-slate-900 text-slate-500"
                  : "border-slate-200 bg-white text-slate-400"
              }`}
            >
              ⌘,
            </kbd>
          </div>

          <nav className="flex-1 space-y-1 px-2.5 py-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: active
                      ? "var(--nav-active-bg)"
                      : undefined,
                    color: active
                      ? "var(--nav-active-text)"
                      : "var(--text-secondary)",
                  }}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {item.id === "mcp" && !loadingInfo && mcpInfo && (
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        isMcpReady ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                    />
                  )}
                  {item.id === "cloudtts" && cloudVoicesCount > 0 && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  )}
                  {item.id === "storage" && s3StorageReady && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  )}
                  {item.id === "about" && updateInfo && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400" />
                  )}
                </button>
              );
            })}
          </nav>

          <div
            className={`border-t px-4 py-3 text-[11px] text-slate-500 ${dividerCls}`}
          >
            <div className="truncate font-medium">VoxFoundry</div>
            <div className="mt-0.5 font-mono text-[10px] opacity-75">
              v{appVersion}
            </div>
          </div>
        </aside>

        {/* Right Content Pane */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* Modal Content Header */}
          <div
            className={`flex shrink-0 items-center justify-between border-b px-4 py-3 md:px-6 md:py-4 ${dividerCls}`}
          >
            <h2 className="text-sm font-semibold tracking-tight">
              {activeTitle}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition md:h-7 md:w-7 ${
                isDark
                  ? "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Mobile Horizontal Section Pill Bar */}
          <nav
            className={`no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto border-b px-3 py-2 md:hidden ${dividerCls}`}
            style={{ backgroundColor: "var(--bg-sidebar)" }}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition"
                  style={{
                    backgroundColor: active
                      ? "var(--nav-active-bg)"
                      : "var(--bg-ctrl)",
                    borderColor: active
                      ? "var(--border-focus)"
                      : "var(--border-subtle)",
                    color: active
                      ? "var(--nav-active-text)"
                      : "var(--text-secondary)",
                  }}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="whitespace-nowrap">{item.label}</span>
                  {item.id === "mcp" && !loadingInfo && mcpInfo && (
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        isMcpReady ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                    />
                  )}
                  {item.id === "cloudtts" && cloudVoicesCount > 0 && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  )}
                  {item.id === "storage" && s3StorageReady && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  )}
                  {item.id === "about" && updateInfo && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Scrollable Body */}
          <div className="safe-bottom flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-5">
            {section === "pronunciation" && (
              <PronunciationRulesPanel
                inTauri={inTauri}
                locale={locale}
                isDark={isDark}
                onRulesChanged={onAudioCacheCleared}
              />
            )}

            {section === "cloudtts" && (
              <CloudTtsSettingsPanel
                inTauri={inTauri}
                locale={locale}
                isDark={isDark}
                onConfigChanged={onCloudConfigChanged}
              />
            )}

            {section === "storage" && (
              <S3StorageSettingsPanel
                inTauri={inTauri}
                locale={locale}
                isDark={isDark}
                onConfigChanged={onS3ConfigChanged}
              />
            )}

            {section === "localvoice" && (
              <LocalVoiceSettingsPanel
                inTauri={inTauri}
                locale={locale}
                isDark={isDark}
                onOpenRecordModal={
                  onOpenRecordMyVoice
                    ? () => {
                        onClose();
                        onOpenRecordMyVoice();
                      }
                    : undefined
                }
              />
            )}

            {/* TAB 1: GENERAL & PATHS */}
            {section === "general" && (
              <div className="space-y-6">
                {/* Language & Theme */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Globe className="h-3.5 w-3.5" />
                      <span>{t.languageLabel}</span>
                    </label>
                    <select
                      value={locale}
                      onChange={(e) =>
                        onChangeLocale(e.target.value as LocaleCode)
                      }
                      className={`w-full ${controlCls}`}
                    >
                      {LOCALE_OPTIONS.map((opt) => (
                        <option
                          key={opt.code}
                          value={opt.code}
                          className={isDark ? "bg-[#0F1924] text-slate-100" : ""}
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                      {t.appearanceLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      {THEME_OPTIONS.map((opt) => {
                        const active = theme === opt.id;
                        const label =
                          opt.id === "monochrome"
                            ? t.themeMonochrome
                            : opt.id === "appleblue"
                              ? t.themeAppleBlue
                              : opt.id === "amberstudio"
                                ? t.themeAmberStudio
                                : t.themePaperLight;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeTheme(opt.id)}
                            className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition"
                            style={{
                              backgroundColor: active
                                ? "var(--nav-active-bg)"
                                : "var(--bg-ctrl)",
                              borderColor: active
                                ? "var(--accent-dot)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--nav-active-text)"
                                : "var(--text-secondary)",
                            }}
                          >
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{
                                backgroundColor: opt.swatchBg,
                                border: `2px solid ${opt.swatchAccent}`,
                              }}
                            />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Default Export Folder */}
                <div className={`border-t pt-5 ${dividerCls}`}>
                  <label className="mb-2 block text-xs font-medium text-slate-500">
                    {t.defaultExportDirLabel}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className={`min-w-[200px] flex-1 truncate rounded-lg border px-3 py-1.5 font-mono text-xs ${
                        defaultExportDir
                          ? isDark
                            ? "border-slate-800 bg-[#05090E] text-slate-200"
                            : "border-slate-200 bg-slate-50 text-slate-700"
                          : isDark
                            ? "border-slate-800/80 bg-[#05090E]/60 text-slate-500 italic"
                            : "border-slate-200 bg-slate-50/70 text-slate-400 italic"
                      }`}
                      title={defaultExportDir || t.defaultExportDirEmpty}
                    >
                      {defaultExportDir || t.defaultExportDirEmpty}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleChooseExportDir()}
                      className={`inline-flex items-center gap-1.5 font-medium ${controlCls}`}
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-teal-400" />
                      <span>{t.chooseFolderBtn}</span>
                    </button>

                    {defaultExportDir && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void openLocalPathBridge(defaultExportDir)
                          }
                          className={`inline-flex items-center gap-1 font-medium ${controlCls}`}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>{t.openFolderBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeDefaultExportDir("")}
                          title={t.resetBtn}
                          className={`inline-flex items-center gap-1 font-medium ${controlCls}`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Local Audio Cache */}
                {inTauri && (
                  <div className={`border-t pt-5 ${dividerCls}`}>
                    <div className={`${subCardCls} space-y-3`}>
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-semibold">
                            {isZh
                              ? "本地文档音频缓存"
                              : "Local Document Audio Cache"}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                            {isZh
                              ? "按文档自动缓存合成结果，切换文档或重启应用后直接播放，避免重复调用 TTS"
                              : "Cache synthesized audio per document so switching docs or restarting plays instantly without re-synthesizing"}
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={cacheStats?.enabled ?? true}
                          onClick={() =>
                            void handleUpdateCacheSettings({
                              enabled: !(cacheStats?.enabled ?? true),
                            })
                          }
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition ${
                            (cacheStats?.enabled ?? true)
                              ? "bg-emerald-500"
                              : isDark
                                ? "bg-slate-700"
                                : "bg-slate-300"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                              (cacheStats?.enabled ?? true)
                                ? "translate-x-4"
                                : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <span>
                            {isZh
                              ? `已缓存 ${cacheStats?.entryCount ?? 0} 篇文档 · ${formatBytes(cacheStats?.totalBytes ?? 0)}`
                              : `${cacheStats?.entryCount ?? 0} docs cached · ${formatBytes(cacheStats?.totalBytes ?? 0)}`}
                          </span>
                          <span className="opacity-40">|</span>
                          <label className="inline-flex items-center gap-1.5">
                            <span>{isZh ? "空间上限" : "Limit"}</span>
                            <select
                              value={String(cacheStats?.maxSizeMb ?? 200)}
                              onChange={(e) =>
                                void handleUpdateCacheSettings({
                                  maxSizeMb: Number(e.target.value),
                                })
                              }
                              className={`${controlCls} !py-1 !text-[11px]`}
                            >
                              <option value="50">50 MB</option>
                              <option value="100">100 MB</option>
                              <option value="200">200 MB</option>
                              <option value="500">500 MB</option>
                              <option value="1024">1 GB</option>
                              <option value="0">
                                {isZh ? "无限制" : "Unlimited"}
                              </option>
                            </select>
                          </label>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {cacheStats?.cacheDir && (
                            <button
                              type="button"
                              onClick={() =>
                                void openLocalPathBridge(cacheStats.cacheDir)
                              }
                              className={`inline-flex items-center gap-1 font-medium ${controlCls}`}
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                              <span>{isZh ? "打开目录" : "Open Folder"}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={
                              clearingCache ||
                              ((cacheStats?.entryCount ?? 0) === 0 &&
                                !(
                                  clearLocalModelsToo &&
                                  (localModelStats?.totalBytes ?? 0) > 0
                                ))
                            }
                            onClick={() => void handleClearAudioCache()}
                            className={`inline-flex items-center gap-1 font-medium disabled:opacity-45 ${controlCls}`}
                          >
                            {clearingCache ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                            <span>{isZh ? "清空缓存" : "Clear Cache"}</span>
                          </button>
                        </div>
                      </div>

                      {localModelStats && (
                        <div
                          className={`mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px] ${dividerCls}`}
                        >
                          <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--text-secondary)]">
                            <input
                              type="checkbox"
                              checked={clearLocalModelsToo}
                              disabled={localModelStats.totalBytes === 0}
                              onChange={(e) =>
                                setClearLocalModelsToo(e.target.checked)
                              }
                              className="h-3.5 w-3.5 accent-teal-500"
                            />
                            <span>
                              {isZh
                                ? `同时清空本地语音模型缓存 (${
                                    localModelStats.totalBytes > 0
                                      ? `${(localModelStats.totalBytes / (1024 * 1024)).toFixed(1)} MB`
                                      : "0 MB"
                                  })`
                                : `Also clear local voice models (${
                                    localModelStats.totalBytes > 0
                                      ? `${(localModelStats.totalBytes / (1024 * 1024)).toFixed(1)} MB`
                                      : "0 MB"
                                  })`}
                            </span>
                          </label>
                          {localModelStats.modelsDir && (
                            <button
                              type="button"
                              onClick={() =>
                                void openLocalPathBridge(
                                  localModelStats.modelsDir
                                )
                              }
                              className="inline-flex cursor-pointer items-center gap-1 text-teal-400 hover:underline"
                            >
                              <FolderOpen className="h-3 w-3" />
                              <span>
                                {isZh ? "打开模型目录" : "Open Models Folder"}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: AI AGENT (MCP) */}
            {section === "appearance" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {THEME_OPTIONS.map((opt) => {
                    const active = theme === opt.id;
                    const vis = THEME_VISUALS[opt.id];
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeTheme(opt.id)}
                        className="group flex flex-col gap-2.5 rounded-xl border p-3 text-left transition"
                        style={{
                          backgroundColor: active
                            ? "var(--nav-active-bg)"
                            : "var(--bg-ctrl)",
                          borderColor: active
                            ? "var(--accent-dot)"
                            : "var(--border-subtle)",
                        }}
                      >
                        <ThemeMiniPreview themeId={opt.id} />
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className="truncate text-xs font-semibold"
                              style={{
                                color: active
                                  ? "var(--nav-active-text)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {getThemeLabel(opt.id, t)}
                            </div>
                            <div className="truncate text-[11px] text-[var(--text-muted)]">
                              {vis.refTag}
                            </div>
                          </div>
                          {active && (
                            <span
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                              style={{
                                backgroundColor: "var(--cta-bg)",
                                color: "var(--cta-text)",
                              }}
                            >
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {section === "mcp" && (
              <div className="space-y-5">
                {/* Status Strip */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!loadingInfo && (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            isMcpReady
                              ? isDark
                                ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30"
                                : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                              : isDark
                                ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30"
                                : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isMcpReady ? "bg-emerald-400" : "bg-amber-400"
                            }`}
                          />
                          {isMcpReady ? t.mcpStatusReady : t.mcpStatusMissing}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-500">
                      {t.mcpSectionDesc}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void refreshMcpInfo()}
                      disabled={loadingInfo}
                      title="Refresh"
                      className={`inline-flex h-8 w-8 items-center justify-center ${controlCls} !px-0`}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loadingInfo ? "animate-spin" : ""}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTestConnection()}
                      disabled={testing || !isMcpReady}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition disabled:opacity-45 ${
                        isDark
                          ? "bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/40 hover:bg-teal-500/30"
                          : "bg-teal-700 text-white hover:bg-teal-800"
                      }`}
                    >
                      {testing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Terminal className="h-3.5 w-3.5" />
                      )}
                      <span>{testing ? t.mcpTesting : t.mcpTestButton}</span>
                    </button>
                  </div>
                </div>

                {!loadingInfo && !isMcpReady && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                      isDark
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {t.mcpBuildHint}
                  </div>
                )}

                {testResult && (
                  <div
                    className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                      testResult.ok
                        ? isDark
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : isDark
                          ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                          : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {testResult.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold">
                        {testResult.ok ? t.mcpTestSuccess : t.mcpTestFailed}
                      </span>
                      {testResult.ok ? (
                        <span className="ml-2 font-mono text-[11px] opacity-80">
                          {testResult.toolCount} tools · {testResult.latencyMs}ms
                        </span>
                      ) : (
                        testResult.error && (
                          <div className="mt-0.5 font-mono text-[11px] opacity-85">
                            {testResult.error}
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Step 1: One-Click Connect */}
                <div className={`space-y-3 border-t pt-4 ${dividerCls}`}>
                  <div>
                    <h3 className="text-xs font-semibold tracking-tight">
                      {t.mcpConnectTitle}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t.mcpConnectDesc}
                    </p>
                  </div>

                  {clientError && (
                    <div
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                        isDark
                          ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{clientError}</span>
                    </div>
                  )}

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {(mcpInfo?.clients ?? []).map((client) => {
                      const isBusy = busyClientId === client.id;
                      const needsPathUpdate =
                        client.configured &&
                        isMcpReady &&
                        client.configuredCommand !== effectiveBinaryPath;

                      return (
                        <div
                          key={client.id}
                          className={`${subCardCls} flex items-center justify-between gap-2.5`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold">
                                {client.name}
                              </span>
                              {client.configured ? (
                                <span
                                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                                    isDark
                                      ? "bg-emerald-500/15 text-emerald-300"
                                      : "bg-emerald-50 text-emerald-700"
                                  }`}
                                >
                                  <Check className="h-2.5 w-2.5" />
                                  {t.mcpConnected}
                                </span>
                              ) : client.detected ? (
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                                    isDark
                                      ? "bg-slate-800 text-slate-400"
                                      : "bg-slate-200/70 text-slate-600"
                                  }`}
                                >
                                  {t.mcpDetectedBadge}
                                </span>
                              ) : null}
                            </div>
                            <div
                              className="mt-0.5 truncate font-mono text-[10px] text-slate-500"
                              title={client.configPath}
                            >
                              {client.configPath.replace(/^\/Users\/[^/]+/, "~")}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {(!client.configured || needsPathUpdate) && (
                              <button
                                type="button"
                                disabled={isBusy || !isMcpReady}
                                onClick={() => void handleConnectClient(client.id)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition disabled:opacity-45 ${
                                  isDark
                                    ? "bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/35 hover:bg-teal-500/30"
                                    : "bg-slate-900 text-white hover:bg-slate-800"
                                }`}
                              >
                                {isBusy && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                <span>
                                  {needsPathUpdate
                                    ? t.mcpUpdatePath
                                    : t.mcpConnectBtn}
                                </span>
                              </button>
                            )}

                            {client.configured && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleDisconnectClient(client.id)
                                }
                                title={t.mcpRemoveBtn}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition disabled:opacity-45 ${
                                  isDark
                                    ? "border-slate-700/80 text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                                    : "border-slate-200 text-slate-500 hover:border-rose-300 hover:text-rose-600"
                                }`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p
                    className={`text-[11px] ${
                      justConnectedId
                        ? isDark
                          ? "text-teal-300"
                          : "text-teal-700"
                        : "text-slate-500"
                    }`}
                  >
                    {t.mcpRestartHint}
                  </p>
                </div>

                {/* Step 2: Example Prompts */}
                <div className={`space-y-2.5 border-t pt-4 ${dividerCls}`}>
                  <div className="flex items-center gap-2">
                    <MessageSquareQuote className="h-3.5 w-3.5 text-teal-400" />
                    <h3 className="text-xs font-semibold tracking-tight">
                      {t.mcpExamplesTitle}
                    </h3>
                  </div>

                  <div className="space-y-2">
                    {[
                      { key: "ex1", text: t.mcpExample1 },
                      { key: "ex2", text: t.mcpExample2 },
                    ].map((item) => (
                      <div
                        key={item.key}
                        className={`${subCardCls} flex items-center justify-between gap-3`}
                      >
                        <p
                          className={`text-xs leading-5 ${
                            isDark ? "text-slate-200" : "text-slate-700"
                          }`}
                        >
                          “{item.text}”
                        </p>
                        <button
                          type="button"
                          onClick={() => void copyText(item.key, item.text)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                            isDark
                              ? "border-slate-700/80 text-slate-300 hover:border-teal-400/50 hover:text-teal-200"
                              : "border-slate-200 bg-white text-slate-600 hover:border-teal-600 hover:text-teal-700"
                          }`}
                        >
                          {copiedKey === item.key ? (
                            <Check className="h-3 w-3 text-teal-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {copiedKey === item.key ? t.mcpCopied : "Copy"}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Localized Capabilities */}
                <div className={`space-y-2.5 border-t pt-4 ${dividerCls}`}>
                  <div className="flex items-center gap-2">
                    <Wrench className="h-3.5 w-3.5 text-teal-400" />
                    <h3 className="text-xs font-semibold tracking-tight">
                      {t.mcpToolsTitle}
                    </h3>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {localizedTools.map((tool) => (
                      <div key={tool.name} className={subCardCls}>
                        <div
                          className={`font-mono text-xs font-semibold ${
                            isDark ? "text-teal-300" : "text-teal-700"
                          }`}
                        >
                          {tool.name}
                        </div>
                        <p className="mt-1 text-[11px] leading-4 text-slate-500">
                          {tool.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Collapsible Manual Config & Custom Binary Path */}
                <div className={`border-t pt-4 ${dividerCls}`}>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="flex w-full items-center justify-between text-left"
                  >
                    <span className="text-xs font-semibold text-slate-400">
                      {t.mcpManualToggle}
                    </span>
                    {showAdvanced ? (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-500" />
                    )}
                  </button>

                  {showAdvanced && (
                    <div className="mt-4 space-y-4">
                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-[11px] font-medium text-slate-500">
                            {t.mcpBinaryPathLabel}
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              void copyText("path", effectiveBinaryPath)
                            }
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                              isDark
                                ? "text-slate-400 hover:bg-slate-800 hover:text-teal-300"
                                : "text-slate-600 hover:bg-slate-100 hover:text-teal-700"
                            }`}
                          >
                            {copiedKey === "path" ? (
                              <Check className="h-3 w-3 text-teal-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>
                              {copiedKey === "path"
                                ? t.mcpCopied
                                : t.mcpCopyPath}
                            </span>
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div
                            className={`min-w-[180px] flex-1 truncate rounded-lg border px-3 py-1.5 font-mono text-[11px] ${
                              isDark
                                ? "border-slate-800 bg-[#05090E] text-slate-300"
                                : "border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                            title={effectiveBinaryPath}
                          >
                            {effectiveBinaryPath}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleChooseMcpBinary()}
                            className={`inline-flex items-center gap-1.5 font-medium ${controlCls}`}
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            <span>{t.chooseBinaryBtn}</span>
                          </button>
                          {customMcpBinaryPath && (
                            <button
                              type="button"
                              onClick={() => {
                                onChangeCustomMcpBinaryPath("");
                                setTestResult(null);
                              }}
                              title={t.resetBtn}
                              className={`inline-flex items-center gap-1 font-medium ${controlCls}`}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                              isDark
                                ? "border-slate-800 bg-slate-900"
                                : "border-slate-200 bg-slate-100"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setConfigTab("json")}
                              className={`rounded-md px-3 py-1 font-medium transition ${
                                configTab === "json"
                                  ? isDark
                                    ? "bg-teal-500/20 text-teal-200"
                                    : "bg-white text-slate-900 shadow-xs"
                                  : "text-slate-500"
                              }`}
                            >
                              {t.mcpTabJson}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfigTab("cli")}
                              className={`rounded-md px-3 py-1 font-medium transition ${
                                configTab === "cli"
                                  ? isDark
                                    ? "bg-teal-500/20 text-teal-200"
                                    : "bg-white text-slate-900 shadow-xs"
                                  : "text-slate-500"
                              }`}
                            >
                              {t.mcpTabCli}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              void copyText("config", activeSnippet)
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                              isDark
                                ? "bg-slate-100 text-slate-950 hover:bg-white"
                                : "bg-slate-900 text-white hover:bg-slate-800"
                            }`}
                          >
                            {copiedKey === "config" ? (
                              <Check className="h-3.5 w-3.5 text-teal-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {copiedKey === "config"
                                ? t.mcpCopied
                                : t.mcpCopyConfig}
                            </span>
                          </button>
                        </div>

                        <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#05090E] p-3 text-[11px] leading-5 text-teal-200">
                          <code>{activeSnippet}</code>
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: ABOUT & UPDATES */}
            {section === "about" && (
              <div className="space-y-5">
                <div className={`${subCardCls} flex flex-wrap items-center justify-between gap-4 p-4`}>
                  <div className="flex items-center gap-3.5">
                    <img
                      src="/app-icon.png"
                      alt="VoxFoundry"
                      className="h-12 w-12 shrink-0 rounded-xl shadow-[0_0_18px_rgba(20,184,166,0.28)]"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold">
                          VoxFoundry
                        </h3>
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium ${
                            isDark
                              ? "bg-slate-800 text-teal-300"
                              : "bg-slate-200/80 text-teal-800"
                          }`}
                        >
                          v{appVersion}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {t.appTagline}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Version & Update Row */}
                <div className={`${subCardCls} flex flex-wrap items-center justify-between gap-3 p-4`}>
                  <div>
                    <div className="text-xs font-semibold">
                      {t.updateStatusLabel}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {updateInfo
                        ? `${t.updateAvailable}: v${updateInfo.version}`
                        : updateError
                          ? t.updateFailed
                          : t.upToDate}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {updateInfo && (
                      <button
                        type="button"
                        disabled={installingUpdate}
                        onClick={onInstallUpdate}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-wait disabled:opacity-75 ${
                          isDark
                            ? "bg-teal-500 text-slate-950 hover:bg-teal-400"
                            : "bg-teal-700 text-white hover:bg-teal-800"
                        }`}
                      >
                        {installingUpdate ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {installingUpdate
                            ? updateProgress?.phase === "installing"
                              ? t.installingUpdate
                              : updateProgress?.percent !== undefined
                                ? `${t.downloadingUpdate} ${updateProgress.percent}%`
                                : t.downloadingUpdate
                            : t.installUpdate}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onCheckUpdate}
                      disabled={checkingUpdate || installingUpdate}
                      className={`inline-flex items-center gap-1.5 font-medium disabled:opacity-50 ${controlCls}`}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-spin" : ""}`}
                      />
                      <span>
                        {checkingUpdate ? t.checkingUpdate : t.checkUpdates}
                      </span>
                    </button>
                  </div>
                </div>

                {updateError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs leading-5 text-rose-400 break-words [overflow-wrap:anywhere]">
                    {t.updateFailed}: {updateError}
                  </div>
                )}

                {updateInfo?.body && (
                  <div className={`${subCardCls} break-words text-xs leading-5 text-slate-400 [overflow-wrap:anywhere]`}>
                    {updateInfo.body}
                  </div>
                )}

                {/* Links */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(REPO_URL)}
                    className={`inline-flex items-center gap-1.5 font-medium ${controlCls}`}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{t.githubRepoLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(BUY_ME_A_COFFEE_URL)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFDD00] px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:brightness-95"
                  >
                    <Coffee className="h-3.5 w-3.5" />
                    <span>{t.buyCoffee}</span>
                  </button>
                </div>
              </div>
            )}

            {/* SECTION: GLOBAL QUICK READ ORB */}
            {section === "quickread" && (
              <div className="space-y-4">
                <p className="text-xs leading-5 text-[var(--text-secondary)]">
                  {isZh
                    ? "在任意桌面应用（浏览器、PDF、文档、编辑器）中划选文字后，鼠标旁会自动浮现轻量悬浮球；点一下即可直接合成并播放语音，且朗读摘录会独立归档在「划词摘录」中，不会打乱你的新建文档。"
                    : "Select text in any desktop app to summon a lightweight floating orb near your cursor. Click once to synthesize and play immediately—clippings are stored separately in Quick Reads so they never clutter your authored documents."}
                </p>

                {/* System Permission Card (macOS Accessibility) */}
                <div className={`${subCardCls} space-y-2.5`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      {quickReadPermissions?.accessibilityGranted ? (
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      )}
                      <div>
                        <div className="text-xs font-semibold">
                          {isZh
                            ? "系统辅助功能权限（全局划词必需）"
                            : "System Accessibility Permission"}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {quickReadPermissions?.accessibilityGranted
                            ? isZh
                              ? quickReadPermissions.monitorRunning
                                ? "已授权 · 全局划词监听运行中"
                                : "已授权 · 开启下方开关后自动监听"
                              : quickReadPermissions.monitorRunning
                                ? "Granted · Global selection monitor active"
                                : "Granted · Enable Quick Read below to start"
                            : isZh
                              ? "尚未检测到当前进程的辅助功能权限。"
                              : "Accessibility permission not yet detected for the current process."}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!quickReadPermissions?.accessibilityGranted && inTauri && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              setCheckingPerm(true);
                              try {
                                const res = await onRequestQuickReadPermission();
                                const ts = new Date().toLocaleTimeString();
                                if (res?.accessibilityGranted) {
                                  setPermCheckNote(
                                    isZh ? `${ts} 检测：已授权！` : `${ts}: Granted!`
                                  );
                                } else {
                                  await openAccessibilitySettingsBridge();
                                  setPermCheckNote(
                                    isZh
                                      ? `${ts} 已弹出系统授权并打开「辅助功能」，勾选后点击检测`
                                      : `${ts}: Opened Accessibility Settings. Enable & click Check.`
                                  );
                                }
                              } finally {
                                setCheckingPerm(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition"
                            style={{
                              backgroundColor: "var(--cta-bg)",
                              color: "var(--cta-text)",
                            }}
                          >
                            {isZh ? "请求权限" : "Request Access"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void openAccessibilitySettingsBridge()}
                            className={`inline-flex items-center gap-1 font-medium ${controlCls}`}
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>{isZh ? "打开系统设置" : "Open Settings"}</span>
                          </button>
                          {quickReadPermissions?.platform === "macos" && (
                            <button
                              type="button"
                              disabled={checkingPerm}
                              onClick={async () => {
                                setCheckingPerm(true);
                                try {
                                  await resetQuickReadPermissionBridge();
                                  await onRefreshQuickReadPermissions();
                                  const ts = new Date().toLocaleTimeString();
                                  setPermCheckNote(
                                    isZh
                                      ? `${ts} 已自动清理旧版权限记录并打开「辅助功能」，勾选新版开关后等 3 秒或点「检测」即可生效`
                                      : `${ts}: Cleared stale Accessibility entry & opened Settings. Enable the toggle and click Check.`
                                  );
                                } finally {
                                  setCheckingPerm(false);
                                }
                              }}
                              className={`inline-flex items-center gap-1 font-medium disabled:opacity-60 ${controlCls}`}
                              title={
                                isZh
                                  ? "软件更新后旧签名记录失效时，一键清除旧记录并重新打开授权页"
                                  : "Clear stale permission entry after updating the app and reopen Accessibility settings"
                              }
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>{isZh ? "更新后重置权限" : "Reset After Update"}</span>
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        disabled={checkingPerm}
                        onClick={async () => {
                          setCheckingPerm(true);
                          try {
                            const res = await onRefreshQuickReadPermissions();
                            const ts = new Date().toLocaleTimeString();
                            if (res?.accessibilityGranted) {
                              setPermCheckNote(
                                isZh
                                  ? `${ts} 检测通过：已获得辅助功能权限！`
                                  : `${ts}: Permission granted!`
                              );
                            } else {
                              setPermCheckNote(
                                isZh
                                  ? `${ts} 检测结果：macOS 仍返回未授权（请核对下方程序路径或重启应用）`
                                  : `${ts}: Still not trusted by macOS. Check binary path below or restart.`
                              );
                            }
                          } finally {
                            setCheckingPerm(false);
                          }
                        }}
                        className={`inline-flex items-center gap-1 font-medium disabled:opacity-60 ${controlCls}`}
                        title={isZh ? "重新检测权限状态" : "Re-check permission"}
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${checkingPerm ? "animate-spin" : ""}`}
                        />
                        <span>{isZh ? "检测" : "Check"}</span>
                      </button>
                    </div>
                  </div>

                  {permCheckNote && (
                    <div
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] ${
                        quickReadPermissions?.accessibilityGranted
                          ? "bg-emerald-500/10 text-emerald-400"
                          : "bg-amber-500/10 text-amber-400"
                      }`}
                    >
                      {permCheckNote}
                    </div>
                  )}

                  {!quickReadPermissions?.accessibilityGranted &&
                    inTauri &&
                    quickReadPermissions?.platform === "macos" && (
                      <div
                        className={`space-y-2 border-t pt-2.5 text-[11px] text-[var(--text-muted)] ${dividerCls}`}
                      >
                        <p className="leading-5">
                          {quickReadPermissions.isDevBuild
                            ? isZh
                              ? "提示：当前是开发调试进程（与 /Applications 里已安装的正式版不同）。在「辅助功能」里需要勾选的是下面这个当前程序（若之前勾选过旧编译版本，请先点「-」移除再重新「+」添加），或者授权启动它的终端/IDE。"
                              : "Note: Dev mode runs an unsigned debug binary (separate from /Applications). Add this exact binary (or its parent terminal/IDE) in Accessibility, or remove & re-add if rebuilt."
                            : isZh
                              ? "如果已勾选仍提示未授权，请先在系统「辅助功能」列表中点「-」移除旧记录再重新添加，然后重启应用。"
                              : "If already enabled, remove (-) the stale entry in Accessibility, re-add it, and restart."}
                        </p>
                        {quickReadPermissions.executablePath && (
                          <div className="flex flex-wrap items-center gap-2">
                            <code
                              className="min-w-0 flex-1 truncate rounded border px-2 py-1 font-mono text-[10px]"
                              style={{
                                borderColor: "var(--border-subtle)",
                                backgroundColor: "var(--bg-ctrl)",
                                color: "var(--text-secondary)",
                              }}
                              title={quickReadPermissions.executablePath}
                            >
                              {quickReadPermissions.executablePath}
                            </code>
                            <button
                              type="button"
                              onClick={() =>
                                void revealInFileManagerBridge(
                                  quickReadPermissions.executablePath
                                )
                              }
                              className={`inline-flex shrink-0 items-center gap-1 font-medium ${controlCls}`}
                            >
                              <FolderOpen className="h-3 w-3" />
                              <span>{isZh ? "在 Finder 中定位" : "Reveal"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void invoke("restart_app")}
                              className={`inline-flex shrink-0 items-center gap-1 font-medium ${controlCls}`}
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>{isZh ? "重启生效" : "Restart"}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                </div>

                {/* Trigger 1: Selection Auto-Popup Orb (Independent of Shortcut) */}
                <div className={`${subCardCls}`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">
                        {isZh
                          ? "方式一：划词自动弹出悬浮球"
                          : "Trigger 1: Auto-Show Orb on Text Selection"}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {isZh
                          ? "拖选或双击文字后自动在光标旁浮现小球；可单独关闭，不影响下方快捷键触发"
                          : "Show the orb automatically when selecting text; can be disabled independently from the shortcut"}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={quickReadSettings.enabled}
                      onClick={() =>
                        onChangeQuickReadSettings({
                          ...quickReadSettings,
                          enabled: !quickReadSettings.enabled,
                        })
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition ${
                        quickReadSettings.enabled
                          ? "bg-emerald-500"
                          : isDark
                            ? "bg-slate-700"
                            : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                          quickReadSettings.enabled
                            ? "translate-x-4"
                            : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Trigger 2: Global Shortcut (Independent + Custom Recorder) */}
                <div className={`${subCardCls} space-y-3`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-start gap-2">
                      <Keyboard className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                      <div>
                        <div className="text-xs font-semibold">
                          {isZh
                            ? "方式二：全局快捷键唤出悬浮球（独立开关）"
                            : "Trigger 2: Global Shortcut (Independent)"}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {isZh
                            ? "即使关闭上方「划词自动弹球」，选中文字后按快捷键依然可随时唤出朗读（未授权辅助功能时将读取剪贴板文本）"
                            : "Works even when auto-popup on selection is turned off (reads clipboard text if Accessibility is not granted)"}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={quickReadSettings.shortcutEnabled}
                      onClick={() =>
                        onChangeQuickReadSettings({
                          ...quickReadSettings,
                          shortcutEnabled: !quickReadSettings.shortcutEnabled,
                        })
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition ${
                        quickReadSettings.shortcutEnabled
                          ? "bg-emerald-500"
                          : isDark
                            ? "bg-slate-700"
                            : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                          quickReadSettings.shortcutEnabled
                            ? "translate-x-4"
                            : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>

                  {quickReadSettings.shortcutEnabled && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {["Alt+S", "Alt+R", "CommandOrControl+Shift+S"].map(
                            (sc) => {
                              const selected =
                                !recordingShortcut &&
                                quickReadSettings.shortcut === sc;
                              return (
                                <button
                                  key={sc}
                                  type="button"
                                  onClick={() => {
                                    setRecordingShortcut(false);
                                    onChangeQuickReadSettings({
                                      ...quickReadSettings,
                                      shortcut: sc,
                                    });
                                  }}
                                  className="rounded-lg border px-2.5 py-1 font-mono text-[11px] transition"
                                  style={{
                                    borderColor: selected
                                      ? "var(--border-focus)"
                                      : "var(--border-subtle)",
                                    backgroundColor: selected
                                      ? "var(--nav-active-bg)"
                                      : "transparent",
                                  }}
                                >
                                  {formatShortcutForDisplay(
                                    sc,
                                    quickReadPermissions?.platform
                                  )}
                                </button>
                              );
                            }
                          )}

                          {/* Custom Shortcut Recorder */}
                          <button
                            type="button"
                            onClick={() => setRecordingShortcut((r) => !r)}
                            className="rounded-lg border px-2.5 py-1 font-mono text-[11px] transition"
                            style={{
                              borderColor: recordingShortcut
                                ? "var(--accent-dot)"
                                : ![
                                      "Alt+S",
                                      "Alt+R",
                                      "CommandOrControl+Shift+S",
                                    ].includes(quickReadSettings.shortcut)
                                  ? "var(--border-focus)"
                                  : "var(--border-subtle)",
                              backgroundColor: recordingShortcut
                                ? "var(--nav-active-bg)"
                                : ![
                                      "Alt+S",
                                      "Alt+R",
                                      "CommandOrControl+Shift+S",
                                    ].includes(quickReadSettings.shortcut)
                                  ? "var(--nav-active-bg)"
                                  : "transparent",
                            }}
                          >
                            {recordingShortcut
                              ? isZh
                                ? "请按下组合键… (Esc 取消)"
                                : "Press shortcut… (Esc)"
                              : ![
                                    "Alt+S",
                                    "Alt+R",
                                    "CommandOrControl+Shift+S",
                                  ].includes(quickReadSettings.shortcut)
                                ? `${isZh ? "自定义" : "Custom"}: ${formatShortcutForDisplay(
                                    quickReadSettings.shortcut,
                                    quickReadPermissions?.platform
                                  )}`
                                : isZh
                                  ? "+ 自定义组合键"
                                  : "+ Custom Key"}
                          </button>
                        </div>

                        <span className="text-[11px] text-[var(--text-muted)]">
                          {quickReadPermissions?.shortcutError
                            ? `⚠ ${quickReadPermissions.shortcutError}`
                            : quickReadPermissions?.shortcutRegistered
                              ? isZh
                                ? `● 已注册 (${formatShortcutForDisplay(
                                    quickReadSettings.shortcut,
                                    quickReadPermissions?.platform
                                  )})`
                                : `● Registered (${formatShortcutForDisplay(
                                    quickReadSettings.shortcut,
                                    quickReadPermissions?.platform
                                  )})`
                              : ""}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Shared Default Action (Applies to Both Trigger 1 and Trigger 2) */}
                <div className={`${subCardCls} space-y-2.5`}>
                  <div>
                    <div className="text-xs font-semibold">
                      {isZh
                        ? "触发后的默认动作（方式一 / 方式二通用）"
                        : "Default Trigger Action (Shared by Both Methods)"}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {isZh
                        ? "点击悬浮球主按钮或按下全局快捷键时，统一执行以下默认动作"
                        : "Applied whenever you click the orb primary button or press the global shortcut"}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(
                      [
                        {
                          id: "direct" as const,
                          title: isZh ? "直接合成并播放（推荐）" : "Synthesize & Play Immediately",
                          desc: isZh
                            ? "点一下小球或按快捷键立刻出声，原地变为可拖动迷你播放条"
                            : "Plays audio immediately in a draggable mini capsule",
                        },
                        {
                          id: "menu" as const,
                          title: isZh ? "先展开功能菜单" : "Open Action Menu First",
                          desc: isZh
                            ? "先选择朗读、换音色、发送到主窗口或保存 MP3/文档"
                            : "Choose voice, send to main studio, or quick-save MP3/Markdown",
                        },
                      ] as const
                    ).map((opt) => {
                      const active = quickReadSettings.clickMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            onChangeQuickReadSettings({
                              ...quickReadSettings,
                              clickMode: opt.id,
                            })
                          }
                          className="rounded-xl border p-2.5 text-left transition"
                          style={{
                            borderColor: active
                              ? "var(--border-focus)"
                              : "var(--border-subtle)",
                            backgroundColor: active
                              ? "var(--nav-active-bg)"
                              : "transparent",
                          }}
                        >
                          <div className="text-xs font-semibold">{opt.title}</div>
                          <div className="mt-0.5 text-[11px] leading-4 text-[var(--text-muted)]">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Auto Language Detection & Voices */}
                <div className={`${subCardCls} space-y-3`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">
                        {isZh
                          ? "自动识别语种并匹配音色"
                          : "Auto-Detect Language & Voice"}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {isZh
                          ? "划选中文自动用中文音色，划选英文自动切英文音色"
                          : "Automatically switch voice based on selected text language"}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={quickReadSettings.autoDetectLanguage}
                      onClick={() =>
                        onChangeQuickReadSettings({
                          ...quickReadSettings,
                          autoDetectLanguage: !quickReadSettings.autoDetectLanguage,
                        })
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition ${
                        quickReadSettings.autoDetectLanguage
                          ? "bg-emerald-500"
                          : isDark
                            ? "bg-slate-700"
                            : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                          quickReadSettings.autoDetectLanguage
                            ? "translate-x-4"
                            : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <span className="block text-[11px] text-[var(--text-muted)]">
                        {isZh ? "中文默认音色" : "Chinese Voice"}
                      </span>
                      <VoicePickerDropdown
                        voices={zhVoices.length > 0 ? zhVoices : voices}
                        myVoices={myVoices}
                        onOpenRecordMyVoice={onOpenRecordMyVoice}
                        favoriteVoices={favoriteVoices.filter(
                          (v) =>
                            v.shortName.startsWith("local:") ||
                            v.locale.toLowerCase().startsWith("zh")
                        )}
                        favoriteVoiceIds={favoriteVoiceIds}
                        recentVoices={[]}
                        recommendedVoices={zhRecommendedVoices}
                        otherVoices={zhVoices.filter(
                          (v) =>
                            !v.shortName.startsWith("local:") &&
                            !zhRecommendedVoices.some(
                              (r) => r.shortName === v.shortName
                            )
                        )}
                        voiceAliases={voiceAliases}
                        locale={locale}
                        selectedVoice={quickReadSettings.zhVoice}
                        onSelect={(shortName) =>
                          onChangeQuickReadSettings({
                            ...quickReadSettings,
                            zhVoice: shortName,
                          })
                        }
                        onPreview={onPreviewVoice}
                        onToggleFavorite={onToggleFavoriteVoice}
                        loadingPreviewVoice={loadingPreviewVoice}
                        playingPreviewVoice={playingPreviewVoice}
                        favoritesLabel={t.favoriteVoicesGroup}
                        favoritesTabLabel={t.favoriteVoicesFilter}
                        recentTabLabel={t.voiceTabRecent}
                        recommendedTabLabel={t.voiceTabRecommended}
                        allTabLabel={t.voiceTabAll}
                        emptyFavoritesHint={t.noFavoriteVoicesHint}
                        starVoiceLabel={t.starVoice}
                        unstarVoiceLabel={t.unstarVoice}
                        recentLabel={t.recentVoicesGroup}
                        recommendedLabel={
                          isZh ? "推荐中文神经语音" : "Recommended Chinese Voices"
                        }
                        allVoicesLabel={
                          isZh ? "全部中文语音" : "All Chinese Voices"
                        }
                        searchPlaceholder={
                          isZh
                            ? "搜索中文音色或别名（如：晓晓、云希）"
                            : "Search Chinese voices..."
                        }
                        align="left"
                        placement="top"
                        fullWidth
                        isDark={isDark}
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="block text-[11px] text-[var(--text-muted)]">
                        {isZh ? "英文默认音色" : "English Voice"}
                      </span>
                      <VoicePickerDropdown
                        voices={enVoices.length > 0 ? enVoices : voices}
                        myVoices={myVoices}
                        onOpenRecordMyVoice={onOpenRecordMyVoice}
                        favoriteVoices={favoriteVoices.filter(
                          (v) =>
                            v.shortName.startsWith("local:") ||
                            v.locale.toLowerCase().startsWith("en")
                        )}
                        favoriteVoiceIds={favoriteVoiceIds}
                        recentVoices={[]}
                        recommendedVoices={enRecommendedVoices}
                        otherVoices={enVoices.filter(
                          (v) =>
                            !v.shortName.startsWith("local:") &&
                            !enRecommendedVoices.some(
                              (r) => r.shortName === v.shortName
                            )
                        )}
                        voiceAliases={voiceAliases}
                        locale={locale}
                        selectedVoice={quickReadSettings.enVoice}
                        onSelect={(shortName) =>
                          onChangeQuickReadSettings({
                            ...quickReadSettings,
                            enVoice: shortName,
                          })
                        }
                        onPreview={onPreviewVoice}
                        onToggleFavorite={onToggleFavoriteVoice}
                        loadingPreviewVoice={loadingPreviewVoice}
                        playingPreviewVoice={playingPreviewVoice}
                        favoritesLabel={t.favoriteVoicesGroup}
                        favoritesTabLabel={t.favoriteVoicesFilter}
                        recentTabLabel={t.voiceTabRecent}
                        recommendedTabLabel={t.voiceTabRecommended}
                        allTabLabel={t.voiceTabAll}
                        emptyFavoritesHint={t.noFavoriteVoicesHint}
                        starVoiceLabel={t.starVoice}
                        unstarVoiceLabel={t.unstarVoice}
                        recentLabel={t.recentVoicesGroup}
                        recommendedLabel={
                          isZh ? "推荐英文神经语音" : "Recommended English Voices"
                        }
                        allVoicesLabel={
                          isZh ? "全部英文语音" : "All English Voices"
                        }
                        searchPlaceholder={
                          isZh
                            ? "搜索英文音色（如：Ava、Andrew）"
                            : "Search English voices..."
                        }
                        align="left"
                        placement="top"
                        fullWidth
                        isDark={isDark}
                      />
                    </div>
                    <label className="space-y-1">
                      <span className="block text-[11px] text-[var(--text-muted)]">
                        {isZh ? "记忆播放倍速" : "Remembered Speed"}
                      </span>
                      <select
                        value={String(quickReadSettings.playbackSpeed ?? 1)}
                        onChange={(e) =>
                          onChangeQuickReadSettings({
                            ...quickReadSettings,
                            playbackSpeed: Number(e.target.value) || 1,
                          })
                        }
                        className={`w-full ${controlCls}`}
                      >
                        {[1, 1.25, 1.5, 2].map((spd) => (
                          <option key={spd} value={String(spd)}>
                            {spd}x
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {isZh
                      ? "在悬浮球里切换倍速或换音色后会自动记住，下次朗读自动沿用相同配置。"
                      : "Speed and voice changes made on the floating orb are automatically saved for next time."}
                  </p>
                </div>

                {/* History Separation & Tray Behavior */}
                <div className={`${subCardCls} space-y-3`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">
                        {isZh
                          ? "自动归档到「划词摘录」"
                          : "Auto-Save to Quick Reads"}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {isZh
                          ? "悬浮球播放过的文本自动保存到左侧「划词摘录」独立分类，可随时回听或转为正式文档"
                          : "Keep quick-read history separated from your authored documents"}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={quickReadSettings.autoSaveHistory}
                      onClick={() =>
                        onChangeQuickReadSettings({
                          ...quickReadSettings,
                          autoSaveHistory: !quickReadSettings.autoSaveHistory,
                        })
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition ${
                        quickReadSettings.autoSaveHistory
                          ? "bg-emerald-500"
                          : isDark
                            ? "bg-slate-700"
                            : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                          quickReadSettings.autoSaveHistory
                            ? "translate-x-4"
                            : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>

                  <div className={`flex items-center justify-between gap-3 border-t pt-3 ${dividerCls}`}>
                    <div>
                      <div className="text-xs font-semibold">
                        {isZh
                          ? "关闭主窗口时最小化到系统托盘"
                          : "Keep Running in System Tray"}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {isZh
                          ? "关掉主窗口后后台常驻，随时在其他软件里划词朗读"
                          : "Closing the main window hides it to tray so Quick Read stays active"}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={quickReadSettings.closeToTray}
                      onClick={() =>
                        onChangeQuickReadSettings({
                          ...quickReadSettings,
                          closeToTray: !quickReadSettings.closeToTray,
                        })
                      }
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition ${
                        quickReadSettings.closeToTray
                          ? "bg-emerald-500"
                          : isDark
                            ? "bg-slate-700"
                            : "bg-slate-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                          quickReadSettings.closeToTray
                            ? "translate-x-4"
                            : "translate-x-0.5"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Live Test Button */}
                {inTauri && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {isZh
                        ? "点右侧按钮立即在光标旁唤出真实悬浮球体验效果："
                        : "Summon the real floating orb near your cursor to test:"}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void triggerQuickReadDemoBridge(
                          isZh
                            ? "你好，这是 VoxFoundry 全局划词朗读悬浮球。点一下就可以立刻合成并播放语音！"
                            : "Hello! This is the VoxFoundry Quick Read floating orb. Click once to synthesize and play!",
                          false
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                      style={{
                        backgroundColor: "var(--cta-bg)",
                        color: "var(--cta-text)",
                      }}
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{isZh ? "立即测试悬浮球" : "Test Floating Orb"}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
