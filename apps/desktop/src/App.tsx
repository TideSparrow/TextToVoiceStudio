import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import {
  ArrowRightCircle,
  AudioLines,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Copy,
  Download,
  FileAudio,
  FileCode2,
  FileText,
  FileUp,
  FolderDown,
  FolderOpen,
  Globe,
  HardDriveUpload,
  HelpCircle,
  History,
  Layers,
  Loader2,
  Menu,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Settings,
  Share2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Tag,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import {
  detectInitialLocale,
  LOCALE_OPTIONS,
  TRANSLATIONS,
  type LocaleCode,
} from "./i18n/locales";
import { VoicePickerDropdown } from "./components/VoicePickerDropdown";
import { BlockVoicePopover } from "./components/BlockVoicePopover";
import { SettingsModal, type SettingsSection } from "./components/SettingsModal";
import { RecordMyVoiceModal } from "./components/RecordMyVoiceModal";
import {
  listLocalVoicesBridge,
  localVoiceToVoiceInfo,
} from "./lib/localVoiceBridge";
import {
  AZURE_STYLE_OPTIONS,
  defaultCloudTtsConfig,
  FISH_EMOTION_PRESETS,
  getCloudTtsConfigBridge,
  isAzureCloudVoice,
  isFishAudioVoice,
  listCloudVoicesBridge,
  saveCloudTtsConfigBridge,
  stripEmotionTags,
} from "./lib/cloudTtsBridge";
import {
  defaultS3StorageConfig,
  getS3StorageConfigBridge,
  isS3StorageReady,
  uploadWebBundleToS3Bridge,
} from "./lib/s3StorageBridge";
import type {
  LocalVoiceProfile,
  S3StorageConfig,
  S3UploadBundleResult,
} from "./lib/types";
import { BatchQueuePanel } from "./components/BatchQueuePanel";
import { ScenarioCenterPanel } from "./components/ScenarioCenterPanel";
import { WeChatDialogueStudio } from "./components/WeChatDialogueStudio";
import type { ScenarioDefinition } from "./lib/scenarioCatalog";
import { McpHistoryDrawer } from "./components/McpHistoryDrawer";
import { HelpModal } from "./components/HelpModal";
import { ThemePickerDropdown } from "./components/ThemePicker";
import {
  isDarkTheme,
  loadSavedTheme,
  type ThemeId,
} from "./lib/theme";
import {
  getVoiceDisplayMeta,
  loadVoiceAliases,
  saveVoiceAliases,
  type VoiceAliasMap,
} from "./lib/voiceAliases";
import {
  formatSubtitles,
  loadSubtitleOptions,
  saveSubtitleOptions,
  type SubtitleExportOptions,
} from "./lib/subtitleFormat";
import {
  applyBlockVoiceOverride,
  buildEmbedSnippet,
  buildStandaloneHtml,
  BUY_ME_A_COFFEE_URL,
  checkForAppUpdate,
  computeDocSynthesisFingerprint,
  deleteDocAudioCacheBridge,
  exportSingleFileBridge,
  exportWebBundleBridge,
  FALLBACK_VOICES,
  fetchVoices,
  getAppVersion,
  getBundledPlayerJs,
  getSampleTextForLocale,
  isTauriRuntime,
  listMcpHistoryBridge,
  loadDocAudioCacheBridge,
  openExternalUrl,
  parseMarkdownClient,
  pickMarkdownFilesBridge,
  previewVoiceBridge,
  readDroppedFilesBridge,
  revealInFileManagerBridge,
  slugifyTitle,
  synthesizeDocumentBridge,
  type EmbedHostingMode,
  type UpdateInfo,
  type UpdateInstallProgress,
} from "./lib/ttsBridge";
import {
  DEFAULT_QUICK_READ_SETTINGS,
  formatShortcutForDisplay,
  getQuickReadPermissionsBridge,
  getQuickReadSettingsBridge,
  requestQuickReadPermissionBridge,
  shortVoiceLabel,
  triggerQuickReadDemoBridge,
  updateQuickReadSettingsBridge,
} from "./lib/quickReadBridge";
import type {
  Cue,
  DocumentBlock,
  DocumentKind,
  QuickReadClipPayload,
  QuickReadPermissionStatus,
  QuickReadSettings,
  StudioDocument,
  SynthesisResponse,
  VoiceInfo,
} from "./lib/types";

type NavTab = "scenarios" | "docs" | "batch" | "voices" | "export";

const SPEEDS = [1, 1.25, 1.5, 1.75, 2];
const VALID_RATES = new Set(["-20%", "-10%", "+0%", "+15%", "+30%"]);
const VALID_PITCHES = new Set(["-4Hz", "+0Hz", "+4Hz"]);

const WAVEFORM_BARS = [
  28, 45, 62, 38, 76, 92, 54, 41, 68, 84, 96, 60, 48, 72, 88, 52, 34, 65, 90, 74,
  46, 58, 82, 94, 64, 40, 70, 86, 55, 42, 78, 91, 63, 49, 73, 85, 57, 36, 66, 80,
  50, 44, 69, 83, 61, 39, 54, 72,
];

function getInitialDocs(locale: LocaleCode): StudioDocument[] {
  if (locale === "zh-CN") {
    return [
      {
        id: "doc-welcome",
        title: "快速上手 VoxFoundry",
        updatedAt: "示例",
        markdown: `# 欢迎使用 VoxFoundry

VoxFoundry 是一款本地优先的开源 AI 语音工作站，支持离线声音克隆与 310+ 神经音色混排，可将 Markdown 文稿直接合成为 MP3 音频、SRT/VTT 字幕与独立离线网页播放器。

<!-- voice: zh-CN-XiaoxiaoNeural -->
你可以给不同段落指定不同音色。点击右侧预览中的任意一句话，播放器会自动跳转到那一句开始朗读，并实时高亮当前句子。

<!-- voice: zh-CN-YunxiNeural -->
修改其中某一段文案后，SHA-256 增量哈希会自动跳过未改动段落，只重新合成改过的部分。点底部按钮即可导出 MP3、字幕或离线网页播放器。`,
      },
      {
        id: "doc-podcast",
        title: "双语播客开场示例",
        updatedAt: "示例",
        markdown: `# 每周科技播客

<!-- voice: zh-CN-YunxiNeural -->
大家好，欢迎收听本期节目。今天我们来聊聊如何零成本给静态博客加上逐句高亮的语音朗读。

<!-- voice: en-US-AndrewMultilingualNeural -->
With a single lightweight Web Component and an aligned cues file, readers can click any sentence to jump straight to that moment in the audio.

<!-- voice: ja-JP-NanamiNeural -->
ブラウザだけで動く軽量な Web コンポーネントを使えば、記事の好きな文からすぐ再生できます。`,
      },
    ];
  }

  return [
    {
      id: "doc-welcome",
      title: "Getting Started with VoxFoundry",
      updatedAt: "Sample",
      markdown: `# Welcome to VoxFoundry

VoxFoundry is an open-source, local-first AI voice workstation. Clone your own voice offline, orchestrate 310+ neural voices in Markdown, and export MP3 audio, SRT/VTT subtitles, and standalone synced web players.

<!-- voice: en-US-AvaMultilingualNeural -->
You can assign a different voice to any paragraph. Click any sentence in the live preview on the right to jump straight to that line with real-time highlight sync.

<!-- voice: zh-CN-YunxiNeural -->
同样支持中英日韩等多语种混排。修改单段文案时，SHA-256 增量缓存会自动跳过未改动的段落，只重新合成变化的部分。`,
    },
    {
      id: "doc-podcast",
      title: "Multilingual Podcast Intro",
      updatedAt: "Sample",
      markdown: `# Weekly Tech Briefing

Today's episode covers how static blogs add synced audio playback with two static files and no backend server.

<!-- voice: ja-JP-NanamiNeural -->
ブラウザだけで動く軽量な Web コンポーネントを使えば、記事の好きな文からすぐ再生できます。`,
    },
  ];
}

function formatClock(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function loadSavedDocs(locale: LocaleCode): StudioDocument[] {
  const defaults = getInitialDocs(locale);
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem("ets-docs-v1");
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as StudioDocument[];
    if (!Array.isArray(parsed) || parsed.length === 0) return defaults;
    return parsed.map((doc) => {
      if (
        doc.id === "doc-welcome" &&
        (doc.updatedAt === "示例" ||
          doc.updatedAt === "Sample" ||
          doc.markdown.includes("# Edge TTS Studio Audio Demo"))
      ) {
        return defaults[0];
      }
      if (
        doc.id === "doc-podcast" &&
        (doc.updatedAt === "示例" ||
          doc.updatedAt === "Sample" ||
          doc.title === "Bilingual Podcast Intro")
      ) {
        return defaults[1];
      }
      return doc;
    });
  } catch {
    return defaults;
  }
}

function loadRecentVoiceIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem("ets-recent-voices");
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function loadFavoriteVoiceIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem("ets-favorite-voices-v1");
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && item.trim() && !seen.has(item)) {
        seen.add(item);
        result.push(item);
      }
    }
    return result;
  } catch {
    return [];
  }
}

function loadSavedRate(): string {
  if (typeof window === "undefined") return "+0%";
  const saved = window.localStorage.getItem("ets-default-rate");
  return saved && VALID_RATES.has(saved) ? saved : "+0%";
}

function loadSavedPitch(): string {
  if (typeof window === "undefined") return "+0Hz";
  const saved = window.localStorage.getItem("ets-default-pitch");
  return saved && VALID_PITCHES.has(saved) ? saved : "+0Hz";
}

function formatNowLabel(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes()
  ).padStart(2, "0")}`;
}

export default function App() {
  const [locale, setLocale] = useState<LocaleCode>(() => detectInitialLocale());
  const t = TRANSLATIONS[locale];

  const [theme, setTheme] = useState<ThemeId>(() => loadSavedTheme());
  const isDark = isDarkTheme(theme);
  const [immersive, setImmersive] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState<boolean>(false);
  const [mobilePlayerExpanded, setMobilePlayerExpanded] = useState<boolean>(false);
  const [mobileDocsPane, setMobileDocsPane] = useState<"editor" | "preview">("editor");
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<NavTab>("docs");
  // Standalone modal studio route for an opened Scenario Studio
  const [activeScenarioRoute, setActiveScenarioRoute] = useState<{
    def: ScenarioDefinition;
    projectId?: string;
  } | null>(null);
  const [closingScenarioModal, setClosingScenarioModal] = useState(false);

  const closeScenarioModalSmoothly = useCallback(() => {
    setClosingScenarioModal((prev) => {
      if (prev) return prev;
      window.setTimeout(() => {
        setActiveScenarioRoute(null);
        setClosingScenarioModal(false);
      }, 180);
      return true;
    });
  }, []);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [mcpHistoryOpen, setMcpHistoryOpen] = useState<boolean>(false);
  const [mcpHistoryCount, setMcpHistoryCount] = useState<number>(0);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [docLibraryTab, setDocLibraryTab] = useState<DocumentKind>("authored");
  const [quickReadSettings, setQuickReadSettings] = useState<QuickReadSettings>(
    DEFAULT_QUICK_READ_SETTINGS
  );
  const [quickReadSettingsLoaded, setQuickReadSettingsLoaded] =
    useState<boolean>(false);
  const quickReadSettingsRef = useRef<QuickReadSettings>(
    DEFAULT_QUICK_READ_SETTINGS
  );
  const [quickReadPermissions, setQuickReadPermissions] =
    useState<QuickReadPermissionStatus | null>(null);
  const [docs, setDocs] = useState<StudioDocument[]>(() =>
    loadSavedDocs(detectInitialLocale())
  );
  const [activeDocId, setActiveDocId] = useState<string>(() => {
    const saved =
      typeof window !== "undefined"
        ? window.localStorage.getItem("ets-active-doc-id")
        : null;
    const loaded = loadSavedDocs(detectInitialLocale());
    return saved && loaded.some((d) => d.id === saved) ? saved : loaded[0].id;
  });

  const [voices, setVoices] = useState<VoiceInfo[]>(FALLBACK_VOICES);
  const [localVoices, setLocalVoices] = useState<LocalVoiceProfile[]>([]);
  const [cloudVoices, setCloudVoices] = useState<VoiceInfo[]>([]);
  const [cloudTtsConfig, setCloudTtsConfig] = useState(defaultCloudTtsConfig);
  const [s3StorageConfig, setS3StorageConfig] = useState<S3StorageConfig>(
    defaultS3StorageConfig
  );
  const [uploadingToS3, setUploadingToS3] = useState<boolean>(false);
  const [lastS3Upload, setLastS3Upload] =
    useState<S3UploadBundleResult | null>(null);
  const [s3UploadError, setS3UploadError] = useState<string | null>(null);
  const s3Ready = useMemo(
    () => isS3StorageReady(s3StorageConfig),
    [s3StorageConfig]
  );
  const [recordMyVoiceOpen, setRecordMyVoiceOpen] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] =
    useState<SettingsSection>("general");
  const myVoiceInfos = useMemo(
    () => localVoices.map(localVoiceToVoiceInfo),
    [localVoices]
  );
  const allVoices = useMemo(
    () => [...myVoiceInfos, ...cloudVoices, ...voices],
    [myVoiceInfos, cloudVoices, voices]
  );
  const refreshLocalVoices = useCallback(async () => {
    try {
      const list = await listLocalVoicesBridge();
      setLocalVoices(list);
    } catch {
      // ignore on non-tauri
    }
  }, []);
  const refreshCloudVoices = useCallback(async () => {
    try {
      const [list, cfg] = await Promise.all([
        listCloudVoicesBridge(),
        getCloudTtsConfigBridge(),
      ]);
      setCloudVoices(list);
      setCloudTtsConfig(cfg);
    } catch {
      // ignore on non-tauri
    }
  }, []);

  const handleQuickAzureStyleChange = useCallback(
    async (newStyle: string) => {
      const next = {
        ...cloudTtsConfig,
        azure: { ...cloudTtsConfig.azure, defaultStyle: newStyle },
      };
      setCloudTtsConfig(next);
      try {
        await saveCloudTtsConfigBridge(next);
      } catch {
        // ignore on non-tauri
      }
    },
    [cloudTtsConfig]
  );
  const refreshS3StorageConfig = useCallback(async () => {
    try {
      const cfg = await getS3StorageConfigBridge();
      setS3StorageConfig(cfg);
    } catch {
      // ignore on non-tauri
    }
  }, []);
  const [voiceAliases, setVoiceAliases] = useState<VoiceAliasMap>(() =>
    loadVoiceAliases()
  );
  const [editingAliasVoice, setEditingAliasVoice] = useState<string | null>(
    null
  );
  const [aliasDraft, setAliasDraft] = useState<string>("");
  const [recentVoiceIds, setRecentVoiceIds] = useState<string[]>(() =>
    loadRecentVoiceIds()
  );
  const [favoriteVoiceIds, setFavoriteVoiceIds] = useState<string[]>(() =>
    loadFavoriteVoiceIds()
  );
  const [selectedVoice, setSelectedVoice] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("ets-selected-voice");
      if (saved) return saved;
    }
    return (
      LOCALE_OPTIONS.find((l) => l.code === detectInitialLocale())
        ?.recommendedVoices[0] ?? "en-US-AndrewMultilingualNeural"
    );
  });
  const [rate, setRate] = useState<string>(() => loadSavedRate());
  const [pitch, setPitch] = useState<string>(() => loadSavedPitch());
  const [voiceSearch, setVoiceSearch] = useState<string>("");
  const [voiceLocaleFilter, setVoiceLocaleFilter] = useState<string>("all");
  const [customPreviewText, setCustomPreviewText] = useState<string>("");
  const [loadingPreviewVoice, setLoadingPreviewVoice] = useState<string | null>(
    null
  );
  const [playingPreviewVoice, setPlayingPreviewVoice] = useState<string | null>(
    null
  );
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const [isSynthesizing, setIsSynthesizing] = useState(false);
  const [synthesis, setSynthesis] = useState<SynthesisResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const docSynthesisCacheRef = useRef<Map<string, SynthesisResponse>>(new Map());
  const pendingAutoPlayRef = useRef<boolean>(false);
  const activeDocIdRef = useRef<string>(activeDocId);
  const activeFingerprintRef = useRef<string>("");

  // Playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackSpeedIdx, setPlaybackSpeedIdx] = useState(0);
  const simRafRef = useRef<number | null>(null);
  const audioRafRef = useRef<number | null>(null);
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const [scrubRatio, setScrubRatio] = useState<number | null>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const scrubWasPlayingRef = useRef<boolean>(false);

  // Subtitle export polish state
  const [subtitleOptions, setSubtitleOptions] = useState<SubtitleExportOptions>(
    () => loadSubtitleOptions()
  );
  const [subtitlePreviewFormat, setSubtitlePreviewFormat] = useState<
    "srt" | "vtt"
  >("srt");
  const [copiedSubtitleKind, setCopiedSubtitleKind] = useState<
    "srt" | "vtt" | null
  >(null);

  // Updater & Export state
  const [appVersion, setAppVersion] = useState("0.1.0");
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] =
    useState<UpdateInstallProgress | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateToastDismissed, setUpdateToastDismissed] = useState(false);
  const [exportToast, setExportToast] = useState<{
    label: string;
    revealPath?: string;
  } | null>(null);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [embedHostingMode, setEmbedHostingMode] =
    useState<EmbedHostingMode>("self-hosted");
  const [embedBaseUrl, setEmbedBaseUrl] = useState<string>("./audio");
  const [embedTheme, setEmbedTheme] = useState<"light" | "dark">("dark");
  const [lastExported, setLastExported] = useState<{
    label: string;
    path: string;
  } | null>(null);
  const [defaultExportDir, setDefaultExportDir] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return window.localStorage.getItem("ets-default-export-dir") ?? "";
  });
  const [customMcpBinaryPath, setCustomMcpBinaryPath] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return window.localStorage.getItem("ets-mcp-binary-path") ?? "";
  });

  const inTauri = isTauriRuntime();

  function handleWindowDragMouseDown(e: MouseEvent<HTMLElement>) {
    if (!inTauri || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        "button, input, select, option, textarea, a, label, [role='button'], [role='tab'], [role='switch'], [role='menuitem'], [role='option'], [data-no-drag]"
      )
    ) {
      return;
    }
    if (e.detail === 2) {
      void getCurrentWindow().toggleMaximize();
      return;
    }
    // Only enter native window drag after a 4px pointer movement so accidental
    // clicks near header/sidebar button edges are never swallowed by macOS drag loops.
    const startX = e.clientX;
    const startY = e.clientY;
    const cleanup = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", cleanup);
      window.removeEventListener("blur", cleanup);
    };
    const onMove = (ev: globalThis.MouseEvent) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) >= 4) {
        cleanup();
        void getCurrentWindow().startDragging();
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", cleanup, { once: true });
    window.addEventListener("blur", cleanup, { once: true });
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("ets-theme", theme);
  }, [theme]);

  useEffect(() => {
    window.localStorage.setItem("ets-default-export-dir", defaultExportDir);
  }, [defaultExportDir]);

  useEffect(() => {
    window.localStorage.setItem("ets-mcp-binary-path", customMcpBinaryPath);
  }, [customMcpBinaryPath]);

  useEffect(() => {
    saveSubtitleOptions(subtitleOptions);
  }, [subtitleOptions]);

  useEffect(() => {
    if (!inTauri) return;
    let cancelled = false;
    const refreshCount = () => {
      void listMcpHistoryBridge()
        .then((res) => {
          if (!cancelled) setMcpHistoryCount(res.entries.length);
        })
        .catch(() => {
          // Ignore transient read errors
        });
    };
    refreshCount();
    window.addEventListener("focus", refreshCount);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refreshCount);
    };
  }, [inTauri]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem("ets-docs-v1", JSON.stringify(docs));
      } catch {
        // Ignore storage quota issues
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [docs]);

  useEffect(() => {
    window.localStorage.setItem("ets-active-doc-id", activeDocId);
  }, [activeDocId]);

  useEffect(() => {
    window.localStorage.setItem("ets-selected-voice", selectedVoice);
  }, [selectedVoice]);

  useEffect(() => {
    window.localStorage.setItem("ets-default-rate", rate);
  }, [rate]);

  useEffect(() => {
    window.localStorage.setItem("ets-default-pitch", pitch);
  }, [pitch]);

  useEffect(() => {
    window.localStorage.setItem(
      "ets-recent-voices",
      JSON.stringify(recentVoiceIds)
    );
  }, [recentVoiceIds]);

  useEffect(() => {
    window.localStorage.setItem(
      "ets-favorite-voices-v1",
      JSON.stringify(favoriteVoiceIds)
    );
  }, [favoriteVoiceIds]);

  function toggleFavoriteVoice(shortName: string) {
    setFavoriteVoiceIds((prev) =>
      prev.includes(shortName)
        ? prev.filter((id) => id !== shortName)
        : [shortName, ...prev]
    );
  }

  function recordRecentVoice(shortName: string) {
    setRecentVoiceIds((prev) =>
      [shortName, ...prev.filter((id) => id !== shortName)].slice(0, 6)
    );
  }

  function syncHeaderVoiceToQuickRead(shortName: string) {
    if (!inTauri || !quickReadSettingsLoaded) return;
    const cur = quickReadSettingsRef.current;
    let next: QuickReadSettings | null = null;

    if (shortName.startsWith("local:")) {
      if (cur.zhVoice !== shortName || cur.enVoice !== shortName) {
        next = { ...cur, zhVoice: shortName, enVoice: shortName };
      }
    } else {
      const voiceInfo = allVoices.find((v) => v.shortName === shortName);
      const loc = (voiceInfo?.locale || shortName).toLowerCase();
      if (loc.startsWith("zh") && cur.zhVoice !== shortName) {
        next = { ...cur, zhVoice: shortName };
      } else if (loc.startsWith("en") && cur.enVoice !== shortName) {
        next = { ...cur, enVoice: shortName };
      } else if (loc.startsWith("ja") && cur.jaVoice !== shortName) {
        next = { ...cur, jaVoice: shortName };
      } else if (loc.startsWith("ko") && cur.koVoice !== shortName) {
        next = { ...cur, koVoice: shortName };
      }
    }

    if (next) {
      quickReadSettingsRef.current = next;
      setQuickReadSettings(next);
      updateQuickReadSettingsBridge(next)
        .then((p) => setQuickReadPermissions(p))
        .catch(() => {});
    }
  }

  function handleSelectVoice(shortName: string) {
    setSelectedVoice(shortName);
    recordRecentVoice(shortName);
    syncHeaderVoiceToQuickRead(shortName);
  }

  const favoriteVoiceSet = useMemo(
    () => new Set(favoriteVoiceIds),
    [favoriteVoiceIds]
  );

  const favoriteVoices = useMemo(() => {
    const byId = new Map(allVoices.map((v) => [v.shortName, v]));
    return favoriteVoiceIds
      .map((id) => byId.get(id))
      .filter((v): v is VoiceInfo => Boolean(v));
  }, [allVoices, favoriteVoiceIds]);

  const recentVoices = useMemo(() => {
    const byId = new Map(allVoices.map((v) => [v.shortName, v]));
    return recentVoiceIds
      .map((id) => byId.get(id))
      .filter((v): v is VoiceInfo => Boolean(v));
  }, [allVoices, recentVoiceIds]);

  const activeDoc = useMemo(
    () => docs.find((d) => d.id === activeDocId) ?? docs[0],
    [docs, activeDocId]
  );

  const handleInsertFishEmotionTag = useCallback(
    (tag: string) => {
      const el = editorTextareaRef.current;
      const current = activeDoc.markdown;
      const insertStr = `${tag} `;
      if (!el) {
        updateActiveDoc({ markdown: `${insertStr}${current}` });
        return;
      }
      const start = el.selectionStart ?? current.length;
      const end = el.selectionEnd ?? current.length;
      const nextMd = current.slice(0, start) + insertStr + current.slice(end);
      updateActiveDoc({ markdown: nextMd });
      window.requestAnimationFrame(() => {
        el.focus();
        const pos = start + insertStr.length;
        el.setSelectionRange(pos, pos);
      });
    },
    [activeDoc.markdown, updateActiveDoc]
  );

  const authoredDocs = useMemo(
    () => docs.filter((d) => (d.kind ?? "authored") === "authored"),
    [docs]
  );

  const quickReadDocs = useMemo(
    () => docs.filter((d) => d.kind === "quick-read"),
    [docs]
  );

  const visibleSidebarDocs =
    docLibraryTab === "quick-read" ? quickReadDocs : authoredDocs;

  useEffect(() => {
    quickReadSettingsRef.current = quickReadSettings;
  }, [quickReadSettings]);

  // Load Quick Read settings & permissions on mount + stay synced when orb updates speed/voice
  useEffect(() => {
    if (!inTauri) return;
    let cancelled = false;
    let unlistenSettings: (() => void) | null = null;
    Promise.all([
      getQuickReadSettingsBridge(),
      getQuickReadPermissionsBridge(),
    ])
      .then(([s, p]) => {
        if (cancelled) return;
        quickReadSettingsRef.current = s;
        setQuickReadSettings(s);
        setQuickReadPermissions(p);
        setQuickReadSettingsLoaded(true);
      })
      .catch(() => {});

    listen<QuickReadSettings>("quick-read:settings-updated", (event) => {
      if (!cancelled) {
        quickReadSettingsRef.current = event.payload;
        setQuickReadSettings(event.payload);
      }
    }).then((fn) => {
      unlistenSettings = fn;
    });

    return () => {
      cancelled = true;
      unlistenSettings?.();
    };
  }, [inTauri]);

  // Keep floating orb theme synced with main window theme (only AFTER persisted settings are loaded)
  useEffect(() => {
    if (!inTauri || !quickReadSettingsLoaded) return;
    const latest = quickReadSettingsRef.current;
    if (latest.theme === theme) return;
    const next = { ...latest, theme };
    quickReadSettingsRef.current = next;
    setQuickReadSettings(next);
    updateQuickReadSettingsBridge(next)
      .then((p) => setQuickReadPermissions(p))
      .catch(() => {});
  }, [inTauri, theme, quickReadSettingsLoaded]);

  // If the user already had a local personal voice selected in Header on startup and
  // Quick Read is still on factory default Edge voices, align Quick Read automatically.
  useEffect(() => {
    if (!inTauri || !quickReadSettingsLoaded) return;
    if (!selectedVoice.startsWith("local:")) return;
    const latest = quickReadSettingsRef.current;
    if (
      latest.zhVoice === DEFAULT_QUICK_READ_SETTINGS.zhVoice &&
      latest.enVoice === DEFAULT_QUICK_READ_SETTINGS.enVoice
    ) {
      const next: QuickReadSettings = {
        ...latest,
        zhVoice: selectedVoice,
        enVoice: selectedVoice,
      };
      quickReadSettingsRef.current = next;
      setQuickReadSettings(next);
      updateQuickReadSettingsBridge(next)
        .then((p) => setQuickReadPermissions(p))
        .catch(() => {});
    }
  }, [inTauri, quickReadSettingsLoaded, selectedVoice]);

  // Listen for Quick Read clippings sent from the floating orb
  useEffect(() => {
    if (!inTauri) return;
    let unlisten: (() => void) | null = null;
    listen<QuickReadClipPayload>("quick-read:clip", (event) => {
      const payload = event.payload;
      const cleaned = payload?.text?.trim();
      if (!cleaned) return;

      const oneLine = cleaned.replace(/\s+/g, " ");
      const clipTitle =
        oneLine.length > 26 ? `${oneLine.slice(0, 26)}…` : oneLine;
      const nowLabel = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });

      let targetId = `qr-doc-${Date.now()}`;
      setDocs((prev) => {
        const existingQuick = prev.find(
          (d) => d.kind === "quick-read" && d.markdown.trim() === cleaned
        );
        if (existingQuick) {
          targetId = existingQuick.id;
          return prev.map((d) =>
            d.id === existingQuick.id
              ? {
                  ...d,
                  updatedAt: nowLabel,
                  sourceVoice: payload.voice || d.sourceVoice,
                  detectedLang: payload.detectedLang || d.detectedLang,
                }
              : d
          );
        }
        const created: StudioDocument = {
          id: targetId,
          title: clipTitle,
          markdown: cleaned,
          updatedAt: nowLabel,
          kind: "quick-read",
          sourceVoice: payload.voice,
          detectedLang: payload.detectedLang,
        };
        return [created, ...prev];
      });

      if (payload.focusMain) {
        setDocLibraryTab("quick-read");
        setActiveDocId(targetId);
        setActiveTab("docs");
        if (payload.voice) {
          setSelectedVoice(payload.voice);
        }
        setSynthesis(null);
        setCurrentTime(0);
        setIsPlaying(false);
      }
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      unlisten?.();
    };
  }, [inTauri]);

  async function handleUpdateQuickReadSettings(next: QuickReadSettings) {
    setQuickReadSettings(next);
    const status = await updateQuickReadSettingsBridge(next);
    setQuickReadPermissions(status);
  }

  async function handleRefreshQuickReadPermissions() {
    const status = await getQuickReadPermissionsBridge();
    setQuickReadPermissions(status);
    return status;
  }

  async function handleRequestQuickReadPermission() {
    const status = await requestQuickReadPermissionBridge();
    setQuickReadPermissions(status);
    return status;
  }

  const parsedBlocks = useMemo(
    () => parseMarkdownClient(activeDoc.markdown, selectedVoice, rate, pitch),
    [activeDoc.markdown, selectedVoice, rate, pitch]
  );

  const customVoiceBlockCount = useMemo(
    () => parsedBlocks.filter((b) => b.hasVoiceOverride).length,
    [parsedBlocks]
  );

  const longBlockWarnings = useMemo(
    () =>
      parsedBlocks.filter((blk) => Array.from(blk.plainText).length >= 600),
    [parsedBlocks]
  );

  function handleSmartSplitLongBlocks() {
    const raw = activeDoc.markdown;
    const eol = raw.includes("\r\n") ? "\r\n" : "\n";
    // Split into existing double-newline chunks first so headings/directives stay intact
    const sections = raw.split(/\r?\n\s*\r?\n/);
    const outSections: string[] = [];

    for (const sec of sections) {
      const trimmed = sec.trim();
      if (!trimmed) continue;
      // Leave short sections, code fences, or pure directives untouched
      if (
        Array.from(trimmed).length < 500 ||
        trimmed.startsWith("```") ||
        trimmed.startsWith("<!--")
      ) {
        outSections.push(sec);
        continue;
      }

      // 1. Expand single newlines into separate paragraphs (keeping directive lines attached to the next line)
      const lines = sec.split(/\r?\n/);
      const groupedLines: string[] = [];
      let pendingDirectives: string[] = [];
      for (const line of lines) {
        const lt = line.trim();
        if (!lt) continue;
        if (/^<!--\s*(voice|pause)\s*:/i.test(lt)) {
          pendingDirectives.push(line);
          continue;
        }
        const prefix =
          pendingDirectives.length > 0
            ? `${pendingDirectives.join(eol)}${eol}`
            : "";
        pendingDirectives = [];

        // 2. If a single line is still very long (>= 360 chars), split on sentence punctuation every ~280 chars
        if (Array.from(lt).length >= 360) {
          const parts = lt.split(/([。！？!?]+)/);
          let cur = "";
          let isFirst = true;
          for (let i = 0; i < parts.length; i += 2) {
            const seg = (parts[i] ?? "") + (parts[i + 1] ?? "");
            if (!seg.trim()) continue;
            if (cur && Array.from(cur + seg).length > 280) {
              groupedLines.push((isFirst ? prefix : "") + cur.trim());
              isFirst = false;
              cur = seg;
            } else {
              cur += seg;
            }
          }
          if (cur.trim()) {
            groupedLines.push((isFirst ? prefix : "") + cur.trim());
          }
        } else {
          groupedLines.push(prefix + line);
        }
      }
      if (pendingDirectives.length > 0) {
        groupedLines.push(pendingDirectives.join(eol));
      }

      // Merge very short consecutive lines into ~220-char paragraphs so we don't over-fragment
      let acc = "";
      for (const piece of groupedLines) {
        const startsWithDirectiveOrHeading =
          /^<!--\s*(voice|pause)\s*:/i.test(piece.trim()) ||
          /^#{1,6}\s/.test(piece.trim());
        if (
          acc &&
          !startsWithDirectiveOrHeading &&
          Array.from(acc).length + Array.from(piece).length <= 240
        ) {
          acc = `${acc}${eol}${piece}`;
        } else {
          if (acc) outSections.push(acc);
          acc = piece;
        }
      }
      if (acc) outSections.push(acc);
    }

    const nextMd = outSections.join(`${eol}${eol}`);
    if (nextMd !== raw) {
      updateActiveDoc({ markdown: nextMd });
      triggerExportToast(
        locale === "zh-CN"
          ? `已完成智能分块，共拆分为 ${outSections.length} 个段落块`
          : `Smart split complete (${outSections.length} blocks)`
      );
    }
  }

  const localFallbackWarnings = useMemo(() => {
    const items: Array<{
      block: DocumentBlock;
      langNameZh: string;
      langNameEn: string;
      fallbackVoice: string;
      fallbackLabelZh: string;
      fallbackLabelEn: string;
    }> = [];
    for (const blk of parsedBlocks) {
      if (!blk.voice.startsWith("local:")) continue;
      const jpCount = (blk.plainText.match(/[\u3040-\u30FF]/g) ?? []).length;
      const koCount = (blk.plainText.match(/[\uAC00-\uD7AF]/g) ?? []).length;
      if (jpCount >= 2) {
        items.push({
          block: blk,
          langNameZh: "日语",
          langNameEn: "Japanese",
          fallbackVoice: "ja-JP-NanamiNeural",
          fallbackLabelZh: "七海 Nanami (Edge)",
          fallbackLabelEn: "Nanami (Edge)",
        });
      } else if (koCount >= 2) {
        items.push({
          block: blk,
          langNameZh: "韩语",
          langNameEn: "Korean",
          fallbackVoice: "ko-KR-SunHiNeural",
          fallbackLabelZh: "SunHi (Edge)",
          fallbackLabelEn: "SunHi (Edge)",
        });
      }
    }
    return items;
  }, [parsedBlocks]);

  const voiceById = useMemo(
    () => new Map(allVoices.map((v) => [v.shortName, v])),
    [allVoices]
  );

  const editorTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const focusedBlockTimerRef = useRef<number | null>(null);
  const [blocksBarMode, setBlocksBarMode] = useState<
    "compact" | "expanded" | "hidden"
  >("compact");
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [batchBlockSelectMode, setBatchBlockSelectMode] = useState(false);
  const [selectedBlockIds, setSelectedBlockIds] = useState<Set<string>>(
    () => new Set()
  );
  const [batchTargetVoice, setBatchTargetVoice] = useState<string>("");
  const [blockVoicePopover, setBlockVoicePopover] = useState<{
    blockId: string;
    anchorRect: DOMRect;
  } | null>(null);

  const activePopoverBlock = useMemo(
    () =>
      blockVoicePopover
        ? parsedBlocks.find((b) => b.id === blockVoicePopover.blockId) ?? null
        : null,
    [blockVoicePopover, parsedBlocks]
  );

  useEffect(() => {
    setBlockVoicePopover(null);
    setFocusedBlockId(null);
  }, [activeDoc.id]);

  useEffect(() => {
    return () => {
      if (focusedBlockTimerRef.current !== null) {
        window.clearTimeout(focusedBlockTimerRef.current);
      }
    };
  }, []);

  const activeDocFingerprint = useMemo(
    () =>
      computeDocSynthesisFingerprint({
        markdown: activeDoc.markdown,
        defaultVoice: selectedVoice,
        defaultRate: rate,
        defaultPitch: pitch,
      }),
    [activeDoc.markdown, selectedVoice, rate, pitch]
  );

  useEffect(() => {
    activeDocIdRef.current = activeDoc.id;
    activeFingerprintRef.current = activeDocFingerprint;
  }, [activeDoc.id, activeDocFingerprint]);

  // Sync preview & audio player whenever active document or its synthesis parameters change.
  // Automatically restores cached audio (memory first, then shared disk cache across restarts & quick-read).
  useEffect(() => {
    let cancelled = false;
    const fp = activeDocFingerprint;

    pendingAutoPlayRef.current = false;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    stopSimLoop();
    setIsPlaying(false);
    setCurrentTime(0);
    setErrorMsg(null);

    const memHit = docSynthesisCacheRef.current.get(fp);
    if (memHit) {
      setSynthesis(memHit);
      return;
    }

    // Clear stale synthesis from previous document / edited content immediately
    setSynthesis(null);

    if (inTauri && activeDoc.markdown.trim()) {
      void loadDocAudioCacheBridge({
        markdown: activeDoc.markdown,
        defaultVoice: selectedVoice,
        defaultRate: rate,
        defaultPitch: pitch,
      })
        .then((cached) => {
          if (cancelled || !cached) return;
          docSynthesisCacheRef.current.set(fp, cached);
          setSynthesis(cached);
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDoc.id, activeDocFingerprint, inTauri]);

  const speakableCharCount = useMemo(
    () =>
      parsedBlocks.reduce(
        (sum, blk) => sum + Array.from(blk.plainText).length,
        0
      ),
    [parsedBlocks]
  );

  const rawCharCount = useMemo(
    () => Array.from(activeDoc.markdown).length,
    [activeDoc.markdown]
  );

  const recommendedVoiceSet = useMemo(() => {
    const opt = LOCALE_OPTIONS.find((l) => l.code === locale);
    return new Set(opt?.recommendedVoices ?? []);
  }, [locale]);

  const { recommendedVoices, otherVoices } = useMemo(() => {
    const rec: VoiceInfo[] = [];
    const rest: VoiceInfo[] = [];
    for (const v of voices) {
      if (recommendedVoiceSet.has(v.shortName)) {
        rec.push(v);
      } else {
        rest.push(v);
      }
    }
    return { recommendedVoices: rec, otherVoices: rest };
  }, [voices, recommendedVoiceSet]);

  useEffect(() => {
    void fetchVoices().then(setVoices);
    void refreshLocalVoices();
    void refreshCloudVoices();
    void refreshS3StorageConfig();
    void getAppVersion().then(setAppVersion);
    void checkForAppUpdate().then((info) => {
      if (info) setUpdateInfo(info);
    });
  }, []);

  useEffect(() => {
    if (!synthesis && !inTauri) {
      void handleSynthesize();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = SPEEDS[playbackSpeedIdx];
  }, [playbackSpeedIdx, synthesis]);

  // Throttled ~15fps playhead sync for real MP3 playback (avoids 60fps full-App re-renders
  // while keeping waveform scrubbing & sentence highlighting smooth and clicks instant)
  useEffect(() => {
    if (audioRafRef.current !== null) {
      cancelAnimationFrame(audioRafRef.current);
      audioRafRef.current = null;
    }
    if (!isPlaying || !synthesis || synthesis.isSimulated) return;
    let lastCommit = 0;
    const tick = (now: number) => {
      const audio = audioRef.current;
      if (audio && !audio.paused && scrubRatio === null && now - lastCommit >= 66) {
        lastCommit = now;
        setCurrentTime(audio.currentTime);
      }
      if (audio && !audio.paused) {
        audioRafRef.current = requestAnimationFrame(tick);
      }
    };
    audioRafRef.current = requestAnimationFrame(tick);
    return () => {
      if (audioRafRef.current !== null) {
        cancelAnimationFrame(audioRafRef.current);
        audioRafRef.current = null;
      }
    };
  }, [isPlaying, synthesis, scrubRatio]);

  useEffect(() => {
    if (!pendingAutoPlayRef.current || !synthesis) return;
    pendingAutoPlayRef.current = false;
    if (!synthesis.isSimulated && audioRef.current && synthesis.audioUrl) {
      audioRef.current.currentTime = 0;
      audioRef.current.playbackRate = SPEEDS[playbackSpeedIdx];
      void audioRef.current.play();
      setIsPlaying(true);
    } else if (synthesis.summary.cues.length > 0) {
      startSimLoop(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [synthesis]);

  useEffect(() => {
    return () => {
      if (simRafRef.current !== null) cancelAnimationFrame(simRafRef.current);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const totalDuration = synthesis?.summary.durationSecs ?? 0;

  const activeCueIndex = useMemo(() => {
    if (!synthesis || synthesis.summary.cues.length === 0) return -1;
    const cues = synthesis.summary.cues;
    const exact = cues.findIndex(
      (c) => currentTime >= c.start && currentTime <= c.end + 0.08
    );
    if (exact >= 0) return exact;
    // Fallback to the latest cue whose start <= currentTime when audio plays slightly past cue.end
    for (let i = cues.length - 1; i >= 0; i--) {
      if (currentTime >= cues[i].start) return i;
    }
    return currentTime > 0 ? 0 : -1;
  }, [synthesis, currentTime]);

  const activeCueId =
    activeCueIndex >= 0 ? synthesis?.summary.cues[activeCueIndex]?.id ?? null : null;

  // Keep active sentence smoothly scrolled into view during playback & keyboard stepping
  useEffect(() => {
    if (!activeCueId || activeTab !== "docs") return;
    const el = previewContainerRef.current?.querySelector<HTMLElement>(
      `[data-cue-id="${activeCueId}"]`
    );
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [activeCueId, activeTab]);

  function stopSimLoop() {
    if (simRafRef.current !== null) {
      cancelAnimationFrame(simRafRef.current);
      simRafRef.current = null;
    }
  }

  function startSimLoop(startAt: number) {
    stopSimLoop();
    let cur = startAt;
    let lastTs = performance.now();
    setIsPlaying(true);

    const tick = (now: number) => {
      const dt = ((now - lastTs) / 1000) * SPEEDS[playbackSpeedIdx];
      lastTs = now;
      cur += dt;
      if (totalDuration > 0 && cur >= totalDuration) {
        setCurrentTime(0);
        setIsPlaying(false);
        return;
      }
      setCurrentTime(cur);
      simRafRef.current = requestAnimationFrame(tick);
    };
    simRafRef.current = requestAnimationFrame(tick);
  }

  async function handleSynthesize(autoPlay = false, forceRefresh = false) {
    const targetDocId = activeDoc.id;
    const targetTitle = activeDoc.title;
    const targetMarkdown = activeDoc.markdown;
    const targetFingerprint = activeDocFingerprint;

    if (!targetMarkdown.trim()) return;

    if (forceRefresh) {
      docSynthesisCacheRef.current.delete(targetFingerprint);
    }

    setIsSynthesizing(true);
    setErrorMsg(null);
    stopSimLoop();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
    setCurrentTime(0);

    try {
      recordRecentVoice(selectedVoice);
      const res = await synthesizeDocumentBridge({
        docId: targetDocId,
        title: targetTitle,
        markdown: targetMarkdown,
        defaultVoice: selectedVoice,
        defaultRate: rate,
        defaultPitch: pitch,
        forceRefresh,
      });
      docSynthesisCacheRef.current.set(targetFingerprint, res);
      // Only apply to active UI if user hasn't switched away or edited the doc mid-synthesis
      if (
        activeDocIdRef.current === targetDocId &&
        activeFingerprintRef.current === targetFingerprint
      ) {
        if (autoPlay) {
          pendingAutoPlayRef.current = true;
        }
        setSynthesis(res);
      }
    } catch (err) {
      if (activeDocIdRef.current === targetDocId) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setIsSynthesizing(false);
    }
  }

  function handleTogglePlay() {
    if (isSynthesizing) return;

    if (!synthesis || synthesis.summary.cues.length === 0) {
      void handleSynthesize(true);
      return;
    }

    if (!synthesis.isSimulated && audioRef.current && synthesis.audioUrl) {
      if (audioRef.current.paused) {
        void audioRef.current.play();
        setIsPlaying(true);
      } else {
        audioRef.current.pause();
        setIsPlaying(false);
      }
      return;
    }

    if (isPlaying) {
      stopSimLoop();
      setIsPlaying(false);
    } else {
      startSimLoop(currentTime);
    }
  }

  function handleSeek(seconds: number, autoplay = false) {
    const clamped = Math.max(0, Math.min(seconds, totalDuration || 0));
    setCurrentTime(clamped);

    if (synthesis && !synthesis.isSimulated && audioRef.current && synthesis.audioUrl) {
      audioRef.current.currentTime = clamped;
      if (autoplay) {
        void audioRef.current.play();
        setIsPlaying(true);
      }
      return;
    }

    if (autoplay) {
      startSimLoop(clamped);
    }
  }

  function handleCueClick(cue: Cue) {
    handleSeek(cue.start, true);
  }

  function handleStepSentence(delta: -1 | 1) {
    const cues = synthesis?.summary.cues;
    if (!cues || cues.length === 0) return;
    let idx = activeCueIndex;
    if (idx === -1) {
      idx = cues.reduce((best, c, i) => (c.start <= currentTime ? i : best), 0);
    }
    const targetIdx =
      delta < 0 && currentTime - cues[idx].start > 1.2
        ? idx
        : Math.max(0, Math.min(cues.length - 1, idx + delta));
    handleSeek(cues[targetIdx].start, isPlaying);
  }

  function handleAdjustSpeed(delta: -1 | 1) {
    setPlaybackSpeedIdx((prev) =>
      Math.max(0, Math.min(SPEEDS.length - 1, prev + delta))
    );
  }

  function handleResetSpeed() {
    setPlaybackSpeedIdx(0);
  }

  // Unified Editor & Player keyboard shortcuts (uses ref to stay fresh without re-binding)
  const shortcutHandlersRef = useRef({
    togglePlay: handleTogglePlay,
    stepSentence: handleStepSentence,
    seek: handleSeek,
    synthesize: handleSynthesize,
    adjustSpeed: handleAdjustSpeed,
    resetSpeed: handleResetSpeed,
    currentTime,
    isPlaying,
    isSynthesizing,
    activeTab,
    modalsOpen: false,
  });
  shortcutHandlersRef.current = {
    togglePlay: handleTogglePlay,
    stepSentence: handleStepSentence,
    seek: handleSeek,
    synthesize: handleSynthesize,
    adjustSpeed: handleAdjustSpeed,
    resetSpeed: handleResetSpeed,
    currentTime,
    isPlaying,
    isSynthesizing,
    activeTab,
    modalsOpen: Boolean(
      settingsOpen || helpOpen || mcpHistoryOpen || blockVoicePopover
    ),
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const state = shortcutHandlersRef.current;
      // Global modifier shortcuts (work even inside editor textarea)
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setSettingsOpen((open) => !open);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "/") {
        e.preventDefault();
        setHelpOpen((open) => !open);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        if (!state.modalsOpen && !state.isSynthesizing && state.activeTab === "docs") {
          e.preventDefault();
          void state.synthesize(false);
        }
        return;
      }

      if (state.modalsOpen || e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === "Space" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        state.togglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (e.shiftKey) {
          state.seek(state.currentTime - 5, state.isPlaying);
        } else {
          state.stepSentence(-1);
        }
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (e.shiftKey) {
          state.seek(state.currentTime + 5, state.isPlaying);
        } else {
          state.stepSentence(1);
        }
      } else if (e.key === "j" || e.key === "J" || e.key === "[") {
        e.preventDefault();
        state.stepSentence(-1);
      } else if (e.key === "l" || e.key === "L" || e.key === "]") {
        e.preventDefault();
        state.stepSentence(1);
      } else if (e.key === "-" || e.key === "_" || e.key === ",") {
        e.preventDefault();
        state.adjustSpeed(-1);
      } else if (e.key === "=" || e.key === "+" || e.key === ".") {
        e.preventDefault();
        state.adjustSpeed(1);
      } else if (e.key === "0") {
        e.preventDefault();
        state.resetSpeed();
      } else if (e.key === "?") {
        e.preventDefault();
        setHelpOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function updateActiveDoc(patch: Partial<StudioDocument>) {
    setDocs((prev) =>
      prev.map((d) =>
        d.id === activeDoc.id
          ? { ...d, ...patch, updatedAt: formatNowLabel() }
          : d
      )
    );
  }

  function handleDeleteDoc(id: string) {
    void deleteDocAudioCacheBridge(id).catch(() => {});
    setDocs((prev) => {
      const target = prev.find((d) => d.id === id);
      if (!target) return prev;
      const isQuickRead = target.kind === "quick-read";
      const remainingAuthored = prev.filter(
        (d) => (d.kind ?? "authored") === "authored"
      );
      if (!isQuickRead && remainingAuthored.length <= 1) {
        return prev;
      }
      const next = prev.filter((d) => d.id !== id);
      if (activeDocId === id) {
        const sameKind = next.find(
          (d) => (d.kind ?? "authored") === (target.kind ?? "authored")
        );
        const fallback = sameKind ?? next[0];
        if (fallback) {
          setActiveDocId(fallback.id);
          if (!sameKind && isQuickRead) {
            setDocLibraryTab("authored");
          }
        }
      }
      return next;
    });
  }

  function handlePromoteQuickRead(id: string) {
    setDocs((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              kind: "authored",
              updatedAt: formatNowLabel(),
            }
          : d
      )
    );
    setDocLibraryTab("authored");
  }

  function handleClearQuickReads() {
    setDocs((prev) => {
      for (const d of prev) {
        if (d.kind === "quick-read") {
          void deleteDocAudioCacheBridge(d.id).catch(() => {});
        }
      }
      const next = prev.filter((d) => d.kind !== "quick-read");
      if (next.length === 0) return prev;
      const activeWasQuick = prev.find((d) => d.id === activeDocId)?.kind === "quick-read";
      if (activeWasQuick) {
        setActiveDocId(next[0].id);
        setDocLibraryTab("authored");
      }
      return next;
    });
  }

  function importDocuments(items: Array<{ title: string; content: string }>) {
    if (items.length === 0) return;
    const now = Date.now();
    const created: StudioDocument[] = items.map((item, idx) => ({
      id: `doc-${now}-${idx}`,
      title: item.title,
      markdown: item.content,
      updatedAt: "Imported",
    }));
    setDocs((prev) => [...created, ...prev]);
    setActiveDocId(created[0].id);
    setActiveTab("docs");
    setSynthesis(null);
    setCurrentTime(0);
    setIsPlaying(false);
    stopSimLoop();
  }

  // Native Tauri OS file drag-and-drop listener
  useEffect(() => {
    if (!inTauri) return;
    let unlisten: (() => void) | null = null;
    let disposed = false;

    void getCurrentWindow()
      .onDragDropEvent((event) => {
        if (disposed) return;
        const payload = event.payload;
        if (payload.type === "enter" || payload.type === "over") {
          setIsDragOver(true);
        } else if (payload.type === "leave") {
          setIsDragOver(false);
        } else if (payload.type === "drop") {
          setIsDragOver(false);
          if (payload.paths.length > 0) {
            void readDroppedFilesBridge(payload.paths)
              .then((files) => {
                if (files.length > 0) {
                  importDocuments(files);
                }
              })
              .catch((err) => {
                setErrorMsg(err instanceof Error ? err.message : String(err));
              });
          }
        }
      })
      .then((fn) => {
        if (disposed) {
          fn();
        } else {
          unlisten = fn;
        }
      });

    return () => {
      disposed = true;
      if (unlisten) unlisten();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inTauri]);

  function handleHtmlDragOver(e: DragEvent<HTMLDivElement>) {
    if (inTauri) return;
    if (e.dataTransfer?.types.includes("Files")) {
      e.preventDefault();
      setIsDragOver(true);
    }
  }

  function handleHtmlDragLeave(e: DragEvent<HTMLDivElement>) {
    if (inTauri) return;
    if (e.currentTarget === e.target) {
      setIsDragOver(false);
    }
  }

  async function handleHtmlDrop(e: DragEvent<HTMLDivElement>) {
    if (inTauri) return;
    e.preventDefault();
    setIsDragOver(false);
    const files = Array.from(e.dataTransfer.files);
    const imported: Array<{ title: string; content: string }> = [];
    for (const file of files) {
      if (!/\.(md|markdown|txt|mdx|rst|srt|vtt)$/i.test(file.name)) continue;
      const content = await file.text();
      const title = file.name.replace(/\.[^.]+$/, "") || "Imported Script";
      imported.push({ title, content });
    }
    importDocuments(imported);
  }

  function handleNewDoc() {
    const id = `doc-${Date.now()}`;
    const next: StudioDocument = {
      id,
      title: `Untitled Script ${authoredDocs.length + 1}`,
      updatedAt: "Just now",
      kind: "authored",
      markdown: `# New Audio Article\n\nWrite or paste your Markdown content here, then click Synthesize to generate aligned MP3 and subtitles.`,
    };
    setDocs((prev) => [next, ...prev]);
    setDocLibraryTab("authored");
    setActiveDocId(id);
    setActiveTab("docs");
  }

  function handleSaveScenarioAsDocument(title: string, markdown: string) {
    const id = `doc-${Date.now()}`;
    const next: StudioDocument = {
      id,
      title: title.trim() || `Scenario Script ${authoredDocs.length + 1}`,
      updatedAt: "Just now",
      kind: "authored",
      markdown,
    };
    setDocs((prev) => [next, ...prev]);
    setDocLibraryTab("authored");
    setActiveDocId(id);
    setActiveScenarioRoute(null);
    setActiveTab("docs");
  }

  function scrollTextareaToOffset(
    textarea: HTMLTextAreaElement,
    startOffset: number,
    endOffset: number
  ) {
    const value = textarea.value;
    const clampedStart = Math.max(0, Math.min(startOffset, value.length));
    const clampedEnd = Math.max(clampedStart, Math.min(endOffset, value.length));

    const style = window.getComputedStyle(textarea);
    const mirror = document.createElement("div");
    mirror.style.position = "fixed";
    mirror.style.visibility = "hidden";
    mirror.style.pointerEvents = "none";
    mirror.style.top = "-9999px";
    mirror.style.left = "-9999px";
    mirror.style.whiteSpace = "pre-wrap";
    mirror.style.wordWrap = "break-word";
    mirror.style.overflowWrap = "break-word";
    mirror.style.boxSizing = style.boxSizing;
    mirror.style.width = `${textarea.clientWidth}px`;
    mirror.style.paddingTop = style.paddingTop;
    mirror.style.paddingRight = style.paddingRight;
    mirror.style.paddingBottom = style.paddingBottom;
    mirror.style.paddingLeft = style.paddingLeft;
    mirror.style.fontFamily = style.fontFamily;
    mirror.style.fontSize = style.fontSize;
    mirror.style.fontWeight = style.fontWeight;
    mirror.style.lineHeight = style.lineHeight;
    mirror.style.letterSpacing = style.letterSpacing;
    mirror.textContent = value.slice(0, clampedStart);

    document.body.appendChild(mirror);
    const targetY = mirror.scrollHeight;
    document.body.removeChild(mirror);

    const desiredScrollTop = Math.max(
      0,
      targetY - Math.round(textarea.clientHeight * 0.25)
    );

    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(clampedStart, clampedEnd);
    textarea.scrollTop = desiredScrollTop;
    // Re-apply after WebKit's post-selection internal scroll pass so the first click always lands cleanly.
    window.requestAnimationFrame(() => {
      textarea.scrollTop = desiredScrollTop;
    });
  }

  function handleJumpToBlock(blk: DocumentBlock) {
    setBlockVoicePopover(null);
    setFocusedBlockId(blk.id);
    if (focusedBlockTimerRef.current !== null) {
      window.clearTimeout(focusedBlockTimerRef.current);
    }
    focusedBlockTimerRef.current = window.setTimeout(() => {
      setFocusedBlockId((cur) => (cur === blk.id ? null : cur));
    }, 2600);

    const textarea = editorTextareaRef.current;
    if (
      textarea &&
      typeof blk.startOffset === "number" &&
      typeof blk.endOffset === "number"
    ) {
      scrollTextareaToOffset(textarea, blk.startOffset, blk.endOffset);
    }

    const previewEl = previewContainerRef.current?.querySelector<HTMLElement>(
      `[data-block-id="${blk.id}"]`
    );
    if (previewEl) {
      previewEl.scrollIntoView({ behavior: "auto", block: "center" });
    }
  }

  function handleSetBlockVoice(blk: DocumentBlock, nextVoice: string | null) {
    const updated = applyBlockVoiceOverride(
      activeDoc.markdown,
      blk,
      nextVoice,
      selectedVoice
    );
    if (updated !== activeDoc.markdown) {
      updateActiveDoc({ markdown: updated });
    }
    if (nextVoice) {
      setRecentVoiceIds((prev) =>
        [nextVoice, ...prev.filter((id) => id !== nextVoice)].slice(0, 6)
      );
    }
  }

  function handleBatchApplyBlockVoices(
    targetIds: Set<string>,
    nextVoice: string | null
  ) {
    const targets = parsedBlocks
      .filter((b) => targetIds.has(b.id))
      .sort((a, b) => (b.startLine ?? 0) - (a.startLine ?? 0));
    if (targets.length === 0) return;

    let md = activeDoc.markdown;
    for (const blk of targets) {
      md = applyBlockVoiceOverride(md, blk, nextVoice, selectedVoice);
    }
    if (md !== activeDoc.markdown) {
      updateActiveDoc({ markdown: md });
    }
    if (nextVoice) {
      setRecentVoiceIds((prev) =>
        [nextVoice, ...prev.filter((id) => id !== nextVoice)].slice(0, 6)
      );
    }
    setBatchBlockSelectMode(false);
    setSelectedBlockIds(new Set());
  }

  function handleInsertVoiceDirective(voiceShortName: string) {
    const textarea = editorTextareaRef.current;
    const md = activeDoc.markdown;
    if (textarea && typeof textarea.selectionStart === "number") {
      const cursor = textarea.selectionStart;
      const lineStart = md.lastIndexOf("\n", Math.max(0, cursor - 1)) + 1;
      const directive = `<!-- voice: ${voiceShortName} -->\n`;
      const nextMd = md.slice(0, lineStart) + directive + md.slice(lineStart);
      updateActiveDoc({ markdown: nextMd });
      window.requestAnimationFrame(() => {
        const nextPos = lineStart + directive.length;
        textarea.focus();
        textarea.setSelectionRange(nextPos, nextPos);
      });
      return;
    }
    const snippet = `\n\n<!-- voice: ${voiceShortName} -->\n`;
    updateActiveDoc({ markdown: md + snippet });
  }

  function triggerExportToast(label: string, revealPath?: string) {
    setExportToast({ label, revealPath });
    window.setTimeout(() => {
      setExportToast((cur) =>
        cur?.label === label && cur?.revealPath === revealPath ? null : cur
      );
    }, 6500);
  }

  async function handleDownloadMarkdownDoc(doc: StudioDocument) {
    const slug = slugifyTitle(doc.title || "document");
    try {
      const res = await exportSingleFileBridge({
        fileName: `${slug}.md`,
        text: doc.markdown,
        mime: "text/markdown;charset=utf-8",
        defaultExportDir: defaultExportDir || undefined,
      });
      if (!res) return;
      const revealPath = res.exportedPath ?? res.exportedDir;
      if (revealPath) {
        setLastExported({ label: res.fileName, path: revealPath });
      }
      triggerExportToast(res.fileName, revealPath);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }

  const formattedSrt = useMemo(() => {
    if (!synthesis) return "";
    if (synthesis.summary.cues.length === 0) return synthesis.summary.srt;
    return formatSubtitles(synthesis.summary.cues, "srt", subtitleOptions);
  }, [synthesis, subtitleOptions]);

  const formattedVtt = useMemo(() => {
    if (!synthesis) return "";
    if (synthesis.summary.cues.length === 0) return synthesis.summary.vtt;
    return formatSubtitles(synthesis.summary.cues, "vtt", subtitleOptions);
  }, [synthesis, subtitleOptions]);

  async function handleCopySubtitle(kind: "srt" | "vtt") {
    const content = kind === "srt" ? formattedSrt : formattedVtt;
    if (!content) return;
    await navigator.clipboard.writeText(content);
    setCopiedSubtitleKind(kind);
    triggerExportToast(kind.toUpperCase());
    window.setTimeout(() => {
      setCopiedSubtitleKind((cur) => (cur === kind ? null : cur));
    }, 2000);
  }

  async function handleExportFormat(
    kind: "mp3" | "srt" | "vtt" | "cues" | "standalone" | "playerjs"
  ) {
    if (!synthesis && kind !== "playerjs") return;
    const slug = slugifyTitle(activeDoc.title);
    const targetDir = defaultExportDir || undefined;

    try {
      let res: { exportedPath?: string; exportedDir?: string; fileName: string } | null = null;

      if (kind === "playerjs") {
        res = await exportSingleFileBridge({
          fileName: "voxfoundry-player.js",
          text: getBundledPlayerJs(),
          mime: "text/javascript;charset=utf-8",
          defaultExportDir: targetDir,
        });
      } else if (synthesis) {
        if (kind === "mp3") {
          if (!synthesis.audioBase64) return;
          res = await exportSingleFileBridge({
            fileName: `${slug}.mp3`,
            base64: synthesis.audioBase64,
            defaultExportDir: targetDir,
          });
        } else if (kind === "srt") {
          res = await exportSingleFileBridge({
            fileName: `${slug}.srt`,
            text: formattedSrt,
            defaultExportDir: targetDir,
          });
        } else if (kind === "vtt") {
          res = await exportSingleFileBridge({
            fileName: `${slug}.vtt`,
            text: formattedVtt,
            mime: "text/vtt;charset=utf-8",
            defaultExportDir: targetDir,
          });
        } else if (kind === "standalone") {
          const html = buildStandaloneHtml({
            title: activeDoc.title,
            cuesJson: synthesis.summary.cuesJson,
            audioBase64: synthesis.audioBase64,
            theme: embedTheme,
          });
          res = await exportSingleFileBridge({
            fileName: `${slug}.standalone.html`,
            text: html,
            mime: "text/html;charset=utf-8",
            defaultExportDir: targetDir,
          });
        } else {
          res = await exportSingleFileBridge({
            fileName: `${slug}.cues.json`,
            text: synthesis.summary.cuesJson,
            mime: "application/json;charset=utf-8",
            defaultExportDir: targetDir,
          });
        }
      }

      if (!res) return;
      const revealPath = res.exportedPath ?? res.exportedDir;
      if (revealPath) {
        setLastExported({ label: res.fileName, path: revealPath });
      }
      triggerExportToast(res.fileName, revealPath);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleExportWebBundle() {
    if (!synthesis) return;
    try {
      const res = await exportWebBundleBridge({
        title: activeDoc.title,
        audioBase64: synthesis.audioBase64,
        srt: formattedSrt,
        vtt: formattedVtt,
        cuesJson: synthesis.summary.cuesJson,
        theme: embedTheme,
        defaultExportDir: defaultExportDir || undefined,
      });
      if (!res) return;
      const label = res.exportedDir
        ? `${res.files.length} files`
        : res.files[0] ?? "web-bundle";
      if (res.exportedDir) {
        setLastExported({ label, path: res.exportedDir });
      }
      triggerExportToast(label, res.exportedDir);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  }

  const embedSnippet = useMemo(
    () =>
      buildEmbedSnippet({
        title: activeDoc.title,
        baseName: slugifyTitle(activeDoc.title),
        baseUrl: embedBaseUrl,
        hostingMode: embedHostingMode,
        theme: embedTheme,
      }),
    [activeDoc.title, embedBaseUrl, embedHostingMode, embedTheme]
  );

  async function handleCopyEmbed() {
    await navigator.clipboard.writeText(embedSnippet);
    setCopiedEmbed(true);
    triggerExportToast("<voxfoundry-player>");
    window.setTimeout(() => setCopiedEmbed(false), 2000);
  }

  async function handleUploadToS3() {
    if (!synthesis || !inTauri) return;
    if (!s3Ready) {
      setSettingsInitialSection("storage");
      setSettingsOpen(true);
      return;
    }
    setUploadingToS3(true);
    setS3UploadError(null);
    try {
      const baseName = slugifyTitle(activeDoc.title);
      const res = await uploadWebBundleToS3Bridge({
        baseName,
        audioBase64: synthesis.audioBase64,
        cuesJson: synthesis.summary.cuesJson,
        playerJs: getBundledPlayerJs(),
      });
      setLastS3Upload(res);
      const nextHosting: EmbedHostingMode = res.playerJsUrl
        ? "self-hosted"
        : "cdn";
      setEmbedBaseUrl(res.publicDirUrl);
      setEmbedHostingMode(nextHosting);
      const snippet = buildEmbedSnippet({
        title: activeDoc.title,
        baseName,
        baseUrl: res.publicDirUrl,
        hostingMode: nextHosting,
        theme: embedTheme,
      });
      await navigator.clipboard.writeText(snippet);
      setCopiedEmbed(true);
      triggerExportToast("R2 / S3 + <voxfoundry-player>");
      window.setTimeout(() => setCopiedEmbed(false), 2500);
    } catch (err) {
      setS3UploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingToS3(false);
    }
  }

  async function handleManualUpdateCheck() {
    setCheckingUpdate(true);
    setUpdateError(null);
    try {
      const info = await checkForAppUpdate({ throwOnError: true });
      setUpdateInfo(info);
      if (info) {
        setUpdateToastDismissed(false);
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setUpdateError(detail || t.updateFailed);
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function handleInstallUpdate() {
    if (!updateInfo || installingUpdate) return;
    setInstallingUpdate(true);
    setUpdateError(null);
    setUpdateProgress({ phase: "downloading", downloadedBytes: 0 });
    try {
      await updateInfo.install((progress) => {
        setUpdateProgress(progress);
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      setUpdateError(detail || t.updateFailed);
      setInstallingUpdate(false);
      setUpdateProgress(null);
    }
  }

  const cuesByBlock = useMemo(() => {
    const map = new Map<string, Cue[]>();
    for (const cue of synthesis?.summary.cues ?? []) {
      const list = map.get(cue.blockId) ?? [];
      list.push(cue);
      map.set(cue.blockId, list);
    }
    return map;
  }, [synthesis]);

  function stopVoicePreview() {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingPreviewVoice(null);
    setLoadingPreviewVoice(null);
  }

  async function handlePreviewVoice(v: VoiceInfo) {
    if (playingPreviewVoice === v.shortName) {
      stopVoicePreview();
      return;
    }

    stopVoicePreview();
    setErrorMsg(null);
    const sampleText =
      customPreviewText.trim() || getSampleTextForLocale(v.locale);

    if (inTauri) {
      setLoadingPreviewVoice(v.shortName);
      try {
        const audioUrl = await previewVoiceBridge(v.shortName, sampleText);
        if (!audioUrl) {
          setLoadingPreviewVoice(null);
          return;
        }
        const audio = new Audio(audioUrl);
        previewAudioRef.current = audio;
        audio.onended = () => {
          setPlayingPreviewVoice((cur) =>
            cur === v.shortName ? null : cur
          );
        };
        audio.onerror = () => {
          setPlayingPreviewVoice((cur) =>
            cur === v.shortName ? null : cur
          );
        };
        setLoadingPreviewVoice(null);
        setPlayingPreviewVoice(v.shortName);
        await audio.play();
      } catch (err) {
        setLoadingPreviewVoice(null);
        setPlayingPreviewVoice(null);
        setErrorMsg(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    // Browser preview fallback using Web Speech API
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const utter = new SpeechSynthesisUtterance(sampleText);
      utter.lang = v.locale;
      utter.onend = () =>
        setPlayingPreviewVoice((cur) => (cur === v.shortName ? null : cur));
      utter.onerror = () =>
        setPlayingPreviewVoice((cur) => (cur === v.shortName ? null : cur));
      setPlayingPreviewVoice(v.shortName);
      window.speechSynthesis.speak(utter);
    }
  }

  const aliasedVoiceCount = useMemo(
    () => Object.keys(voiceAliases).length,
    [voiceAliases]
  );

  function handleStartEditAlias(shortName: string) {
    setEditingAliasVoice(shortName);
    setAliasDraft(voiceAliases[shortName] ?? "");
  }

  function handleSaveAlias(shortName: string, rawValue: string) {
    const trimmed = rawValue.trim();
    setVoiceAliases((prev) => {
      const next = { ...prev };
      if (trimmed) {
        next[shortName] = trimmed;
      } else {
        delete next[shortName];
      }
      saveVoiceAliases(next);
      return next;
    });
    setEditingAliasVoice(null);
    setAliasDraft("");
  }

  function handleCancelEditAlias() {
    setEditingAliasVoice(null);
    setAliasDraft("");
  }

  const filteredVoices = useMemo(() => {
    const q = voiceSearch.trim().toLowerCase();
    const matched = allVoices.filter((v) => {
      if (voiceLocaleFilter === "local") {
        if (v.status !== "Local") return false;
      } else if (voiceLocaleFilter === "favorites") {
        if (!favoriteVoiceSet.has(v.shortName)) return false;
      } else if (voiceLocaleFilter === "aliased") {
        if (!voiceAliases[v.shortName]) return false;
      } else if (
        voiceLocaleFilter !== "all" &&
        !v.locale.toLowerCase().startsWith(voiceLocaleFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return getVoiceDisplayMeta(v, voiceAliases, locale).searchText.includes(q);
    });
    if (favoriteVoiceIds.length === 0) return matched;
    const favOrder = new Map(
      favoriteVoiceIds.map((id, idx) => [id, idx] as const)
    );
    return [...matched].sort((a, b) => {
      const aLocal = a.status === "Local" ? 0 : 1;
      const bLocal = b.status === "Local" ? 0 : 1;
      if (aLocal !== bLocal) return aLocal - bLocal;
      const aIdx = favOrder.get(a.shortName);
      const bIdx = favOrder.get(b.shortName);
      if (aIdx !== undefined && bIdx !== undefined) return aIdx - bIdx;
      if (aIdx !== undefined) return -1;
      if (bIdx !== undefined) return 1;
      return 0;
    });
  }, [
    allVoices,
    voiceSearch,
    voiceLocaleFilter,
    voiceAliases,
    locale,
    favoriteVoiceSet,
    favoriteVoiceIds,
  ]);

  const progressRatio = totalDuration > 0 ? currentTime / totalDuration : 0;
  const displayRatio = scrubRatio ?? progressRatio;
  const displayTime =
    scrubRatio !== null ? scrubRatio * totalDuration : currentTime;
  const previewRatio = scrubRatio ?? hoverRatio;
  const previewTime =
    previewRatio !== null && totalDuration > 0
      ? previewRatio * totalDuration
      : null;
  const previewCueText = useMemo(() => {
    if (previewTime === null || !synthesis || synthesis.summary.cues.length === 0) {
      return null;
    }
    const found =
      synthesis.summary.cues.find(
        (c) => previewTime >= c.start && previewTime <= c.end + 0.08
      ) ??
      synthesis.summary.cues.reduce<Cue | null>(
        (best, c) => (c.start <= previewTime ? c : best),
        null
      );
    return found?.text ?? null;
  }, [previewTime, synthesis]);

  function getWaveformRatio(clientX: number): number {
    const el = waveformRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  }

  function handleWaveformPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || totalDuration <= 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubWasPlayingRef.current = isPlaying;
    const ratio = getWaveformRatio(e.clientX);
    setScrubRatio(ratio);
    setHoverRatio(ratio);
  }

  function handleWaveformPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (totalDuration <= 0) return;
    const ratio = getWaveformRatio(e.clientX);
    setHoverRatio(ratio);
    if (scrubRatio !== null) {
      setScrubRatio(ratio);
    }
  }

  function handleWaveformPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (scrubRatio === null) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finalRatio = getWaveformRatio(e.clientX);
    setScrubRatio(null);
    handleSeek(finalRatio * totalDuration, scrubWasPlayingRef.current);
  }

  function handleWaveformPointerCancel(e: PointerEvent<HTMLDivElement>) {
    if (scrubRatio === null) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setScrubRatio(null);
  }

  // Theme-aware semantic utility classes (driven by CSS variables in index.css)
  const surfaceBorder = "border-[var(--border-subtle)]";
  const softBorder = "border-[var(--border-subtle)]";
  const panelBg = "bg-[var(--bg-panel)]";
  const controlCls =
    "rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none transition hover:border-[var(--border-focus)] focus:border-[var(--border-focus)]";

  return (
    <div
      onDragOver={handleHtmlDragOver}
      onDragLeave={handleHtmlDragLeave}
      onDrop={(e) => void handleHtmlDrop(e)}
      className="relative flex h-dvh w-screen overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200"
    >
      {/* Hidden native audio element for real MP3 playback */}
      {synthesis?.audioUrl && (
        <audio
          ref={audioRef}
          src={synthesis.audioUrl}
          onSeeked={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => setIsPlaying(false)}
        />
      )}

      {/* Left Sidebar (Desktop / Tablet, hidden on mobile phones and in immersive focus mode) */}
      {!immersive && (
        <aside
          className={`hidden w-64 shrink-0 flex-col border-r md:flex ${surfaceBorder} bg-[var(--bg-sidebar)]`}
        >
          {/* Integrated macOS Overlay Traffic-Light Drag Region */}
          <div
            onMouseDown={handleWindowDragMouseDown}
            className={`flex select-none items-center justify-between gap-2 border-b ${softBorder} px-4 pb-4 ${
              inTauri ? "pt-10" : "pt-4"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="/app-icon.png"
                alt="VoxFoundry"
                className="h-9 w-9 shrink-0 rounded-lg"
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  VoxFoundry
                </div>
                <div className="truncate text-[11px] text-[var(--text-muted)]">
                  {t.appTagline}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setImmersive(true)}
              title={t.immersiveMode}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="space-y-0.5 px-2.5 py-3">
            {(
              [
                { id: "docs", label: t.navDocs, icon: FileText },
                { id: "scenarios", label: t.navScenarios, icon: Sparkles },
                { id: "batch", label: t.navBatch, icon: Layers },
                { id: "voices", label: t.navVoices, icon: Mic },
                { id: "export", label: t.navExport, icon: Share2 },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: active
                      ? "var(--nav-active-bg)"
                      : undefined,
                    color: active
                      ? "var(--nav-active-text)"
                      : "var(--text-secondary)",
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Saved Documents & Quick-Read Clippings (Separated by Type) */}
          <div className={`flex-1 overflow-y-auto border-t ${softBorder} px-3 py-3`}>
            {/* Library Type Switcher */}
            <div
              className="mb-2.5 grid grid-cols-2 gap-1 rounded-lg border p-0.5 text-[11px]"
              style={{
                backgroundColor: "var(--bg-ctrl)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => setDocLibraryTab("authored")}
                className="flex items-center justify-center gap-1 rounded-md px-2 py-1 font-medium transition"
                style={{
                  backgroundColor:
                    docLibraryTab === "authored"
                      ? "var(--nav-active-bg)"
                      : undefined,
                  color:
                    docLibraryTab === "authored"
                      ? "var(--nav-active-text)"
                      : "var(--text-muted)",
                }}
              >
                <span className="truncate">
                  {locale === "zh-CN" ? "我的文档" : t.documents}
                </span>
                <span className="font-mono text-[10px] opacity-70">
                  {authoredDocs.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDocLibraryTab("quick-read")}
                className="flex items-center justify-center gap-1 rounded-md px-2 py-1 font-medium transition"
                style={{
                  backgroundColor:
                    docLibraryTab === "quick-read"
                      ? "var(--nav-active-bg)"
                      : undefined,
                  color:
                    docLibraryTab === "quick-read"
                      ? "var(--nav-active-text)"
                      : "var(--text-muted)",
                }}
              >
                <AudioLines className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {locale === "zh-CN" ? "划词摘录" : "Quick Reads"}
                </span>
                <span className="font-mono text-[10px] opacity-70">
                  {quickReadDocs.length}
                </span>
              </button>
            </div>

            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {docLibraryTab === "quick-read"
                  ? locale === "zh-CN"
                    ? "划词朗读记录"
                    : "Quick Read Clippings"
                  : t.documents}
              </span>
              {docLibraryTab === "authored" ? (
                <button
                  type="button"
                  onClick={handleNewDoc}
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium transition ${
                    isDark
                      ? "text-teal-400 hover:bg-teal-500/15"
                      : "text-teal-700 hover:bg-teal-50"
                  }`}
                >
                  <Plus className="h-3 w-3" />
                  {t.newDoc}
                </button>
              ) : (
                quickReadDocs.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearQuickReads}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-slate-500 transition hover:text-rose-400"
                  >
                    {locale === "zh-CN" ? "清空" : "Clear"}
                  </button>
                )
              )}
            </div>

            {visibleSidebarDocs.length === 0 && docLibraryTab === "quick-read" ? (
              <div
                className="rounded-lg border border-dashed p-3 text-center text-[11px] leading-relaxed"
                style={{
                  borderColor: "var(--border-ctrl)",
                  color: "var(--text-muted)",
                }}
              >
                <p>
                  {locale === "zh-CN"
                    ? "在任意软件划选文字或按 ⌥S 朗读，摘录会自动归档在这里，与新建文档完全分开。"
                    : `Select text in any app or press ${formatShortcutForDisplay(
                        quickReadSettings.shortcut,
                        quickReadPermissions?.platform
                      )} to read aloud. Clippings appear here separately from your authored docs.`}
                </p>
                {inTauri && (
                  <button
                    type="button"
                    onClick={() =>
                      void triggerQuickReadDemoBridge(
                        locale === "zh-CN"
                          ? "你好，这是全局划词朗读悬浮球演示，点击即可直接合成并播放。"
                          : "Hello! This is the Quick Read floating orb demo. Click to synthesize and play immediately.",
                        false
                      )
                    }
                    className="mt-2 inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition hover:border-[var(--border-focus)]"
                    style={{
                      borderColor: "var(--border-ctrl)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <AudioLines className="h-3 w-3" />
                    {locale === "zh-CN" ? "测试悬浮球" : "Test Floating Orb"}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                {visibleSidebarDocs.map((doc) => {
                  const selected = doc.id === activeDoc.id;
                  const isQuickRead = doc.kind === "quick-read";
                  const canDelete = isQuickRead || authoredDocs.length > 1;
                  return (
                    <div
                      key={doc.id}
                      className={`group flex items-center gap-1 rounded-lg px-2.5 py-2 transition ${
                        selected
                          ? isDark
                            ? "bg-slate-800/80 text-slate-50 ring-1 ring-slate-700/80"
                            : "bg-slate-100 text-slate-900"
                          : isDark
                            ? "text-slate-400 hover:bg-slate-800/40 hover:text-slate-200"
                            : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDocId(doc.id);
                          setActiveTab("docs");
                          if (doc.kind === "quick-read" && doc.sourceVoice) {
                            setSelectedVoice(doc.sourceVoice);
                          }
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-medium">
                            {doc.title}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
                          <span>{doc.updatedAt}</span>
                          {isQuickRead && doc.sourceVoice && (
                            <span className="truncate rounded bg-[var(--badge-bg)] px-1 py-0 text-[9px] text-[var(--badge-text)]">
                              {shortVoiceLabel(doc.sourceVoice)}
                            </span>
                          )}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDownloadMarkdownDoc(doc)}
                        title={locale === "zh-CN" ? "下载文档 (.md)" : "Download Markdown (.md)"}
                        className="opacity-0 transition group-hover:opacity-100 rounded p-1 text-slate-500 hover:text-[var(--text-primary)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc(doc.id)}
                          title="Delete"
                          className="opacity-0 transition group-hover:opacity-100 rounded p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Sidebar: Settings & Help Entry */}
          <div className={`flex items-center gap-1.5 border-t ${softBorder} p-3`}>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="flex min-w-0 flex-1 items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition hover:border-[var(--border-focus)]"
              style={{
                backgroundColor: settingsOpen
                  ? "var(--nav-active-bg)"
                  : "var(--bg-ctrl)",
                borderColor: settingsOpen
                  ? "var(--border-focus)"
                  : "var(--border-subtle)",
                color: settingsOpen
                  ? "var(--nav-active-text)"
                  : "var(--text-primary)",
              }}
            >
              <span className="inline-flex min-w-0 items-center gap-2">
                <Settings className="h-4 w-4 shrink-0" />
                <span className="truncate">{t.navSettings}</span>
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10px] opacity-70">
                {updateInfo && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: "var(--accent-dot)" }}
                    title={t.updateAvailable}
                  />
                )}
                v{appVersion}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              title={t.helpLabel}
              aria-label={t.helpLabel}
              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg border transition hover:border-[var(--border-focus)]"
              style={{
                backgroundColor: helpOpen
                  ? "var(--nav-active-bg)"
                  : "var(--bg-ctrl)",
                borderColor: helpOpen
                  ? "var(--border-focus)"
                  : "var(--border-subtle)",
                color: helpOpen
                  ? "var(--nav-active-text)"
                  : "var(--text-secondary)",
              }}
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </aside>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Compact Top Bar (< md) */}
        <header
          className={`safe-top flex select-none items-center justify-between gap-2 border-b px-3 py-2 md:hidden ${surfaceBorder} ${panelBg}`}
        >
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label={t.mobileMenuLabel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-primary)] transition active:scale-95"
          >
            <Menu className="h-4 w-4" />
          </button>

          <input
            type="text"
            value={activeDoc.title}
            onChange={(e) => updateActiveDoc({ title: e.target.value })}
            aria-label="Document title"
            className={`min-w-0 flex-1 truncate bg-transparent text-sm font-semibold outline-none focus:underline ${
              isDark ? "text-slate-100" : "text-slate-900"
            }`}
          />

          <button
            type="button"
            onClick={() => setMobileControlsOpen(true)}
            aria-label={t.mobileVoiceControlsLabel}
            title={t.mobileVoiceControlsLabel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-secondary)] transition active:scale-95"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => void handleSynthesize()}
            disabled={isSynthesizing}
            className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition active:scale-95 disabled:opacity-60"
            style={{
              backgroundColor: "var(--cta-bg)",
              color: "var(--cta-text)",
            }}
          >
            {isSynthesizing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{isSynthesizing ? t.synthesizing : t.synthesize}</span>
          </button>
        </header>

        {/* Integrated Immersive Top Bar (Desktop / Tablet) */}
        <header
          onMouseDown={handleWindowDragMouseDown}
          className={`hidden select-none flex-wrap items-center justify-between gap-2.5 border-b md:flex ${surfaceBorder} ${panelBg} py-3 pr-5 ${
            inTauri && immersive ? "pl-24" : "pl-5"
          }`}
        >
          <div className="flex min-w-[180px] flex-1 items-center gap-2">
            {immersive && (
              <>
                <button
                  type="button"
                  onClick={() => setImmersive(false)}
                  title={t.exitImmersive}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
                    isDark
                      ? "border-slate-700/70 bg-[#0F1924] text-teal-300 hover:border-teal-400/60"
                      : "border-slate-200 bg-slate-50 text-teal-700 hover:border-teal-600"
                  }`}
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
                <img
                  src="/app-icon.png"
                  alt="VoxFoundry"
                  className="h-6 w-6 shrink-0 rounded-md"
                />
              </>
            )}
            <input
              type="text"
              value={activeDoc.title}
              onChange={(e) => updateActiveDoc({ title: e.target.value })}
              aria-label="Document title"
              className={`min-w-0 flex-1 truncate bg-transparent text-sm font-semibold outline-none focus:underline ${
                isDark ? "text-slate-100" : "text-slate-900"
              }`}
            />
          </div>

          <div data-no-drag className="flex flex-wrap items-center gap-2">
            {/* Custom Voice Picker with Favorites, Recent History + Inline Audition */}
            <VoicePickerDropdown
              voices={allVoices}
              myVoices={myVoiceInfos}
              onOpenRecordMyVoice={
                inTauri ? () => setRecordMyVoiceOpen(true) : undefined
              }
              favoriteVoices={favoriteVoices}
              favoriteVoiceIds={favoriteVoiceSet}
              recentVoices={recentVoices}
              recommendedVoices={recommendedVoices}
              otherVoices={otherVoices}
              voiceAliases={voiceAliases}
              locale={locale}
              selectedVoice={selectedVoice}
              onSelect={handleSelectVoice}
              onPreview={(v) => void handlePreviewVoice(v)}
              onToggleFavorite={toggleFavoriteVoice}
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
              recommendedLabel={t.recommendedGroup}
              allVoicesLabel={t.allVoicesGroup}
              searchPlaceholder={t.voiceSearchPlaceholder}
              isDark={isDark}
            />

            {/* Azure BYOK progressive emotion style pill */}
            {isAzureCloudVoice(selectedVoice) && (
              <select
                value={cloudTtsConfig.azure.defaultStyle ?? ""}
                onChange={(e) => void handleQuickAzureStyleChange(e.target.value)}
                aria-label={locale === "zh-CN" ? "Azure 情绪风格" : "Azure Emotion Style"}
                className={controlCls}
              >
                {AZURE_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.value || "default"} value={opt.value}>
                    {locale === "zh-CN"
                      ? `语气 · ${opt.labelZh.split(" ")[0]}`
                      : `Style · ${opt.labelEn}`}
                  </option>
                ))}
              </select>
            )}

            {/* Rate & Pitch */}
            <select
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              aria-label={t.rateLabel}
              className={controlCls}
            >
              <option value="-20%">{t.rateLabel} 0.8x</option>
              <option value="-10%">{t.rateLabel} 0.9x</option>
              <option value="+0%">{t.rateLabel} 1.0x</option>
              <option value="+15%">{t.rateLabel} 1.15x</option>
              <option value="+30%">{t.rateLabel} 1.3x</option>
            </select>

            <select
              value={pitch}
              onChange={(e) => setPitch(e.target.value)}
              aria-label={t.pitchLabel}
              className={controlCls}
            >
              <option value="-4Hz">{t.pitchLabel} -4Hz</option>
              <option value="+0Hz">{t.pitchLabel} 0Hz</option>
              <option value="+4Hz">{t.pitchLabel} +4Hz</option>
            </select>

            {/* Language Switcher */}
            <div
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 ${
                isDark
                  ? "border-slate-700/70 bg-[#0F1924] text-slate-200"
                  : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              <Globe className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={locale}
                onChange={(e) => setLocale(e.target.value as LocaleCode)}
                aria-label="Language"
                className="bg-transparent text-xs font-medium outline-none"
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

            {/* Recent MCP Outputs Drawer Trigger */}
            {inTauri && (
              <button
                type="button"
                onClick={() => setMcpHistoryOpen(true)}
                title={t.mcpOutputsTitle}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:border-[var(--border-focus)]"
                style={{
                  backgroundColor: mcpHistoryOpen
                    ? "var(--nav-active-bg)"
                    : "var(--bg-ctrl)",
                  borderColor: mcpHistoryOpen
                    ? "var(--border-focus)"
                    : "var(--border-subtle)",
                  color: mcpHistoryOpen
                    ? "var(--nav-active-text)"
                    : "var(--text-primary)",
                }}
              >
                <History className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.mcpOutputsButton}</span>
                {mcpHistoryCount > 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold"
                    style={{
                      backgroundColor: "var(--badge-bg)",
                      color: "var(--badge-text)",
                    }}
                  >
                    {mcpHistoryCount}
                  </span>
                )}
              </button>
            )}

            {/* Theme Picker Dropdown with Visual Mini Previews */}
            <ThemePickerDropdown
              theme={theme}
              onChange={setTheme}
              t={t}
            />

            {/* Synthesize & Regenerate CTA */}
            {synthesis && !isSynthesizing && (
              <button
                type="button"
                onClick={() => void handleSynthesize(false, true)}
                title={
                  locale === "zh-CN"
                    ? "跳过缓存，强制重新合成当前文档（适合本地克隆音色重新抽卡）"
                    : "Bypass cache and regenerate this document fresh"
                }
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  isDark
                    ? "border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-secondary)] hover:border-teal-500/50 hover:text-[var(--text-primary)]"
                    : "border-slate-200 bg-white text-slate-700 hover:border-teal-600 hover:text-slate-900"
                }`}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{locale === "zh-CN" ? "重新生成" : "Regenerate"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSynthesize()}
              disabled={isSynthesizing}
              title={t.synthesizeShortcutHint}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition hover:opacity-90 disabled:opacity-60"
              style={{
                backgroundColor: "var(--cta-bg)",
                color: "var(--cta-text)",
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isSynthesizing ? t.synthesizing : t.synthesize}</span>
            </button>
          </div>
        </header>

        {/* Quick-Read Clipping Banner (clean dedicated strip, never crowds top title bar) */}
        {activeTab === "docs" && activeDoc.kind === "quick-read" && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-1.5 text-xs ${softBorder}`}
            style={{ backgroundColor: "var(--bg-sidebar)" }}
          >
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: "var(--badge-bg)",
                  color: "var(--badge-text)",
                }}
              >
                <AudioLines className="h-3 w-3" />
                {locale === "zh-CN" ? "划词摘录" : "Quick Read"}
              </span>
              <span>
                {locale === "zh-CN"
                  ? "此内容来自全局划词朗读，与你的正式文档独立管理"
                  : "Captured from Global Quick Read, kept separate from authored docs"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handlePromoteQuickRead(activeDoc.id)}
              className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition hover:border-[var(--border-focus)]"
              style={{
                borderColor: "var(--border-ctrl)",
                color: "var(--text-primary)",
                backgroundColor: "var(--bg-ctrl)",
              }}
            >
              <ArrowRightCircle className="h-3 w-3" />
              <span>{locale === "zh-CN" ? "转为正式文档" : "Promote to Doc"}</span>
            </button>
          </div>
        )}

        {/* Browser Preview Notice */}
        {!inTauri && (
          <div
            className={`border-b px-5 py-1.5 text-[11px] ${
              isDark
                ? "border-amber-500/20 bg-amber-500/10 text-amber-300"
                : "border-amber-200 bg-amber-50 text-amber-800"
            }`}
          >
            {t.browserPreviewNote}
          </div>
        )}

        {errorMsg && (
          <div
            className={`border-b px-5 py-2 text-xs ${
              isDark
                ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {errorMsg}
          </div>
        )}

        {/* Workspace Content */}
        <main className="min-h-0 flex-1 overflow-hidden">
          {activeTab === "scenarios" && (
            <div className="flex h-full flex-col overflow-hidden">
              <ScenarioCenterPanel
                locale={locale}
                t={t}
                isDark={isDark}
                onGoToDocs={() => setActiveTab("docs")}
                onOpenScenario={(def, projectId) =>
                  setActiveScenarioRoute({ def, projectId })
                }
              />
            </div>
          )}

          {activeTab === "docs" && (
            <div className="flex h-full flex-col overflow-hidden">
              {/* Mobile / Portrait Segmented Switcher for Editor vs Live Preview (< lg) */}
              <div
                className={`flex shrink-0 items-center gap-1.5 border-b px-3 py-2 lg:hidden ${softBorder}`}
                style={{ backgroundColor: "var(--bg-sidebar)" }}
              >
                <button
                  type="button"
                  onClick={() => setMobileDocsPane("editor")}
                  className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                  style={{
                    backgroundColor:
                      mobileDocsPane === "editor"
                        ? "var(--nav-active-bg)"
                        : "var(--bg-ctrl)",
                    borderColor:
                      mobileDocsPane === "editor"
                        ? "var(--border-focus)"
                        : "var(--border-subtle)",
                    color:
                      mobileDocsPane === "editor"
                        ? "var(--nav-active-text)"
                        : "var(--text-secondary)",
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>{t.mobileEditorTab}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDocsPane("preview")}
                  className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                  style={{
                    backgroundColor:
                      mobileDocsPane === "preview"
                        ? "var(--nav-active-bg)"
                        : "var(--bg-ctrl)",
                    borderColor:
                      mobileDocsPane === "preview"
                        ? "var(--border-focus)"
                        : "var(--border-subtle)",
                    color:
                      mobileDocsPane === "preview"
                        ? "var(--nav-active-text)"
                        : "var(--text-secondary)",
                  }}
                >
                  <AudioLines className="h-3.5 w-3.5" />
                  <span>{t.mobilePreviewTab}</span>
                  {synthesis && synthesis.summary.cues.length > 0 && (
                    <span
                      className="rounded-full px-1.5 py-0.5 font-mono text-[10px]"
                      style={{
                        backgroundColor: "var(--badge-bg)",
                        color: "var(--badge-text)",
                      }}
                    >
                      {synthesis.summary.cues.length}
                    </span>
                  )}
                </button>
              </div>

              <div
                className={`grid min-h-0 flex-1 grid-cols-1 divide-y lg:grid-cols-2 lg:divide-x lg:divide-y-0 ${
                  isDark ? "divide-slate-800/80" : "divide-slate-200"
                }`}
              >
                {/* Center: Markdown / Script Editor */}
                <section
                  className={`${
                    mobileDocsPane === "editor" ? "flex" : "hidden lg:flex"
                  } min-h-0 flex-col overflow-hidden bg-[var(--bg-panel)]`}
                >
                <div
                  className={`flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b ${softBorder} px-5 py-2.5`}
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        isDark ? "text-slate-200" : "text-slate-700"
                      }`}
                    >
                      {t.editorTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setBlocksBarMode((m) =>
                          m === "hidden" ? "compact" : "hidden"
                        )
                      }
                      title={
                        blocksBarMode === "hidden"
                          ? t.showBlocksBar
                          : t.hideBlocksBar
                      }
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                        isDark
                          ? "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                      }`}
                    >
                      <span>
                        {parsedBlocks.length} {t.blocksCount}
                      </span>
                      {blocksBarMode === "hidden" ? (
                        <ChevronDown className="h-3 w-3 opacity-70" />
                      ) : (
                        <ChevronUp className="h-3 w-3 opacity-70" />
                      )}
                    </button>
                    {customVoiceBlockCount > 0 && (
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          isDark
                            ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/25"
                            : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                        }`}
                      >
                        {customVoiceBlockCount} {t.customVoicesCount}
                      </span>
                    )}
                    <span
                      title={`${t.rawCharsTooltip}: ${rawCharCount.toLocaleString()}`}
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                        isDark
                          ? "bg-slate-800 text-slate-400"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {speakableCharCount.toLocaleString()} {t.charsCount}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDownloadMarkdownDoc(activeDoc)}
                      title={
                        locale === "zh-CN"
                          ? "下载当前文档 (.md)"
                          : "Download document (.md)"
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                        isDark
                          ? "border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-[var(--border-focus)] hover:text-white"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400 hover:text-slate-900"
                      }`}
                    >
                      <Download className="h-3 w-3" />
                      <span>{locale === "zh-CN" ? "下载文档" : "Download"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (batchBlockSelectMode) {
                          setBatchBlockSelectMode(false);
                          setSelectedBlockIds(new Set());
                        } else {
                          setBlockVoicePopover(null);
                          setBlocksBarMode("expanded");
                          setSelectedBlockIds(
                            new Set(parsedBlocks.map((b) => b.id))
                          );
                          setBatchTargetVoice(
                            myVoiceInfos[0]?.shortName ?? selectedVoice
                          );
                          setBatchBlockSelectMode(true);
                        }
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                        batchBlockSelectMode
                          ? "border-teal-500/60 bg-teal-500/15 text-teal-400"
                          : isDark
                            ? "border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-teal-400/60 hover:text-teal-300"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-600 hover:text-teal-700"
                      }`}
                    >
                      <span>
                        {batchBlockSelectMode
                          ? locale === "zh-CN"
                            ? "退出批量"
                            : "Done"
                          : locale === "zh-CN"
                            ? "批量改音色"
                            : "Batch Voices"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleInsertVoiceDirective(selectedVoice)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                        isDark
                          ? "border-slate-700/80 bg-slate-900/80 text-slate-300 hover:border-teal-400/60 hover:text-teal-300"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:border-teal-600 hover:text-teal-700"
                      }`}
                    >
                      <Mic className="h-3 w-3" />
                      <span>+ {t.insertVoiceChip}</span>
                    </button>
                  </div>
                </div>

                {/* Detected Block Voice Chips (bounded height + scrollable + jump & quick voice switch) */}
                {blocksBarMode !== "hidden" && parsedBlocks.length > 0 && (
                  <div
                    className={`shrink-0 border-b ${softBorder} ${
                      isDark ? "bg-slate-950/40" : "bg-slate-50/70"
                    }`}
                  >
                    {batchBlockSelectMode && (
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2 text-[11px] ${softBorder}`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-teal-400">
                            {locale === "zh-CN"
                              ? `已选 ${selectedBlockIds.size}/${parsedBlocks.length} 段`
                              : `${selectedBlockIds.size}/${parsedBlocks.length} selected`}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedBlockIds(
                                new Set(parsedBlocks.map((b) => b.id))
                              )
                            }
                            className="cursor-pointer rounded border border-[var(--border-ctrl)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            {locale === "zh-CN" ? "全选" : "All"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedBlockIds((prev) => {
                                const next = new Set<string>();
                                for (const b of parsedBlocks) {
                                  if (!prev.has(b.id)) next.add(b.id);
                                }
                                return next;
                              })
                            }
                            className="cursor-pointer rounded border border-[var(--border-ctrl)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            {locale === "zh-CN" ? "反选" : "Invert"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedBlockIds(new Set())}
                            className="cursor-pointer rounded border border-[var(--border-ctrl)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            {locale === "zh-CN" ? "清空" : "None"}
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={batchTargetVoice || selectedVoice}
                            onChange={(e) => setBatchTargetVoice(e.target.value)}
                            className="max-w-[180px] rounded-md border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2 py-1 text-[11px] text-[var(--text-primary)] outline-none"
                          >
                            {myVoiceInfos.length > 0 && (
                              <optgroup
                                label={
                                  locale === "zh-CN" ? "我的声音 (本地)" : "My Voices (Local)"
                                }
                              >
                                {myVoiceInfos.map((v) => (
                                  <option key={v.shortName} value={v.shortName}>
                                    {getVoiceDisplayMeta(v, voiceAliases, locale).displayName}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup
                              label={locale === "zh-CN" ? "常用 / 推荐音色" : "Recommended"}
                            >
                              {[...favoriteVoices, ...recommendedVoices]
                                .filter(
                                  (v, idx, arr) =>
                                    v.status !== "Local" &&
                                    arr.findIndex((x) => x.shortName === v.shortName) === idx
                                )
                                .map((v) => (
                                  <option key={v.shortName} value={v.shortName}>
                                    {getVoiceDisplayMeta(v, voiceAliases, locale).compactLabel}
                                  </option>
                                ))}
                            </optgroup>
                          </select>
                          <button
                            type="button"
                            disabled={selectedBlockIds.size === 0}
                            onClick={() =>
                              handleBatchApplyBlockVoices(
                                selectedBlockIds,
                                batchTargetVoice || selectedVoice
                              )
                            }
                            className="cursor-pointer rounded-md bg-teal-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-teal-500 disabled:opacity-40"
                          >
                            {locale === "zh-CN" ? "批量应用" : "Apply"}
                          </button>
                          <button
                            type="button"
                            disabled={selectedBlockIds.size === 0}
                            onClick={() =>
                              handleBatchApplyBlockVoices(selectedBlockIds, null)
                            }
                            className="cursor-pointer rounded-md border border-[var(--border-ctrl)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                          >
                            {locale === "zh-CN" ? "重置为默认" : "Reset Default"}
                          </button>
                        </div>
                      </div>
                    )}

                    <div
                      className={`flex flex-wrap gap-1.5 overflow-y-auto px-5 py-2 transition-[max-height] ${
                        blocksBarMode === "expanded"
                          ? "max-h-[200px]"
                          : "max-h-[82px]"
                      }`}
                    >
                      {parsedBlocks.map((blk) => {
                        const voiceObj = voiceById.get(blk.voice);
                        const voiceLabel = voiceObj
                          ? getVoiceDisplayMeta(voiceObj, voiceAliases, locale)
                              .displayName
                          : shortVoiceLabel(blk.voice);
                        const isFocused = focusedBlockId === blk.id;
                        const isPopoverOpen =
                          blockVoicePopover?.blockId === blk.id;
                        const hasOverride = Boolean(blk.hasVoiceOverride);
                        const isBatchChecked = selectedBlockIds.has(blk.id);

                        if (batchBlockSelectMode) {
                          return (
                            <button
                              key={blk.id}
                              type="button"
                              onClick={() =>
                                setSelectedBlockIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(blk.id)) next.delete(blk.id);
                                  else next.add(blk.id);
                                  return next;
                                })
                              }
                              className={`inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
                                isBatchChecked
                                  ? "border-teal-400/70 bg-teal-500/20 text-teal-300"
                                  : "border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              }`}
                            >
                              <span
                                className={`flex h-3.5 w-3.5 items-center justify-center rounded border text-[9px] ${
                                  isBatchChecked
                                    ? "border-teal-400 bg-teal-500 text-slate-950 font-bold"
                                    : "border-[var(--border-ctrl)]"
                                }`}
                              >
                                {isBatchChecked ? "✓" : ""}
                              </span>
                              <span className="font-mono text-[10px] opacity-80">
                                {blk.id}
                              </span>
                              <span className="max-w-[90px] truncate font-medium">
                                {voiceLabel}
                              </span>
                            </button>
                          );
                        }

                        return (
                          <div
                            key={blk.id}
                            className={`inline-flex select-none items-center overflow-hidden rounded-full border text-[11px] transition ${
                              isFocused || isPopoverOpen
                                ? isDark
                                  ? "border-teal-400/70 bg-teal-500/15 ring-1 ring-teal-400/35"
                                  : "border-teal-500 bg-teal-50 ring-1 ring-teal-400/40"
                                : hasOverride
                                  ? isDark
                                    ? "border-amber-500/45 bg-amber-500/10"
                                    : "border-amber-300 bg-amber-50/80"
                                  : isDark
                                    ? "border-slate-800 bg-[#0F1924]"
                                    : "border-slate-200 bg-white"
                            }`}
                          >
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => handleJumpToBlock(blk)}
                              title={`${t.jumpToBlockHint} · ${Array.from(blk.plainText).length.toLocaleString()} ${t.charsCount}\n${blk.plainText.slice(0, 80)}`}
                              className={`cursor-pointer px-2.5 py-1 font-mono text-[10px] transition ${
                                isDark
                                  ? "text-slate-400 hover:bg-slate-800/80 hover:text-slate-100"
                                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              }`}
                            >
                              {blk.id}
                            </button>
                            <button
                              type="button"
                              data-block-voice-trigger={blk.id}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                const rect =
                                  e.currentTarget.getBoundingClientRect();
                                setBlockVoicePopover((cur) =>
                                  cur?.blockId === blk.id
                                    ? null
                                    : { blockId: blk.id, anchorRect: rect }
                                );
                              }}
                              title={`${t.switchBlockVoiceHint} (${blk.voice})`}
                              className={`inline-flex cursor-pointer items-center gap-0.5 border-l px-2 py-1 font-medium transition ${
                                isDark
                                  ? "border-slate-800/90 hover:bg-slate-800/80"
                                  : "border-slate-200 hover:bg-slate-100"
                              } ${
                                hasOverride
                                  ? isDark
                                    ? "text-amber-300"
                                    : "text-amber-700"
                                  : isDark
                                    ? "text-teal-400"
                                    : "text-teal-700"
                              }`}
                            >
                              <span className="max-w-[96px] truncate">
                                {voiceLabel}
                              </span>
                              <ChevronDown className="h-2.5 w-2.5 shrink-0 opacity-70" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {parsedBlocks.length > 6 && (
                      <div
                        className={`flex justify-end border-t px-5 py-1 ${softBorder}`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setBlocksBarMode((m) =>
                              m === "expanded" ? "compact" : "expanded"
                            )
                          }
                          title={
                            blocksBarMode === "expanded"
                              ? t.collapseBlocksBar
                              : t.expandBlocksBar
                          }
                          className={`inline-flex cursor-pointer items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                            isDark
                              ? "text-slate-400 hover:bg-slate-800/80 hover:text-slate-200"
                              : "text-slate-500 hover:bg-slate-200/70 hover:text-slate-800"
                          }`}
                        >
                          {blocksBarMode === "expanded" ? (
                            <>
                              <ChevronUp className="h-3 w-3" />
                              <span>{t.collapseBlocksBar}</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="h-3 w-3" />
                              <span>{t.expandBlocksBar}</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {activePopoverBlock && blockVoicePopover && (
                  <BlockVoicePopover
                    block={activePopoverBlock}
                    anchorRect={blockVoicePopover.anchorRect}
                    defaultVoice={selectedVoice}
                    voices={allVoices}
                    myVoices={myVoiceInfos}
                    favoriteVoices={favoriteVoices}
                    favoriteVoiceIds={favoriteVoiceSet}
                    recentVoices={recentVoices}
                    recommendedVoices={recommendedVoices}
                    otherVoices={otherVoices}
                    voiceAliases={voiceAliases}
                    locale={locale}
                    onSelectVoice={(shortName) =>
                      handleSetBlockVoice(activePopoverBlock, shortName)
                    }
                    onPreview={(v) => void handlePreviewVoice(v)}
                    onToggleFavorite={toggleFavoriteVoice}
                    onClose={() => setBlockVoicePopover(null)}
                    loadingPreviewVoice={loadingPreviewVoice}
                    playingPreviewVoice={playingPreviewVoice}
                    favoritesTabLabel={t.favoriteVoicesFilter}
                    recentTabLabel={t.voiceTabRecent}
                    recommendedTabLabel={t.voiceTabRecommended}
                    allTabLabel={t.voiceTabAll}
                    emptyFavoritesHint={t.noFavoriteVoicesHint}
                    starVoiceLabel={t.starVoice}
                    unstarVoiceLabel={t.unstarVoice}
                    searchPlaceholder={t.voiceSearchPlaceholder}
                    resetToDefaultLabel={t.resetBlockVoice}
                  />
                )}

                {/* Smart Split Notice when a single block is very long (>= 600 chars) */}
                {longBlockWarnings.length > 0 && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2 text-[11px] ${softBorder} ${
                      isDark
                        ? "bg-teal-500/10 text-teal-200"
                        : "bg-teal-50 text-teal-900"
                    }`}
                  >
                    <span>
                      {locale === "zh-CN"
                        ? `检测到 ${longBlockWarnings[0].id} 单段较长（${Array.from(longBlockWarnings[0].plainText).length.toLocaleString()} 字）${
                            longBlockWarnings.length > 1
                              ? ` 等 ${longBlockWarnings.length} 段`
                              : ""
                          }，建议智能分块以开启段落级缓存、加快合成与局部修改。`
                        : `${longBlockWarnings[0].id} is long (${Array.from(longBlockWarnings[0].plainText).length.toLocaleString()} chars). Smart-splitting enables per-block SHA-256 caching and faster edits.`}
                    </span>
                    <button
                      type="button"
                      onClick={handleSmartSplitLongBlocks}
                      className={`shrink-0 cursor-pointer rounded-md border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        isDark
                          ? "border-teal-400/45 bg-teal-500/20 text-teal-200 hover:bg-teal-500/30"
                          : "border-teal-300 bg-white text-teal-800 hover:bg-teal-100"
                      }`}
                    >
                      {locale === "zh-CN" ? "一键智能分块" : "Smart Split"}
                    </button>
                  </div>
                )}

                {/* Auto-fallback Notice when local ZH/EN voice meets Japanese/Korean blocks */}
                {localFallbackWarnings.length > 0 && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2 text-[11px] ${softBorder} ${
                      isDark
                        ? "bg-amber-500/10 text-amber-200"
                        : "bg-amber-50 text-amber-900"
                    }`}
                  >
                    <span>
                      {locale === "zh-CN"
                        ? `检测到 ${localFallbackWarnings
                            .map((w) => `${w.block.id} (${w.langNameZh})`)
                            .join("、")} 超出本地模型中英范围，合成时将自动切为 ${localFallbackWarnings[0].fallbackLabelZh} 朗读。`
                        : `Detected ${localFallbackWarnings
                            .map((w) => `${w.block.id} (${w.langNameEn})`)
                            .join(", ")} outside local ZH/EN support — will auto-switch to ${localFallbackWarnings[0].fallbackLabelEn} on synthesis.`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const sorted = [...localFallbackWarnings].sort(
                          (a, b) =>
                            (b.block.startLine ?? 0) - (a.block.startLine ?? 0)
                        );
                        let md = activeDoc.markdown;
                        for (const item of sorted) {
                          md = applyBlockVoiceOverride(
                            md,
                            item.block,
                            item.fallbackVoice,
                            selectedVoice
                          );
                        }
                        if (md !== activeDoc.markdown) {
                          updateActiveDoc({ markdown: md });
                        }
                      }}
                      className={`shrink-0 cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                        isDark
                          ? "border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                          : "border-amber-300 bg-white text-amber-800 hover:bg-amber-100"
                      }`}
                    >
                      {locale === "zh-CN"
                        ? "直接写入段落音色"
                        : "Apply to Markdown"}
                    </button>
                  </div>
                )}

                {/* Fish Audio progressive inline emotion toolbar */}
                {(isFishAudioVoice(selectedVoice) ||
                  parsedBlocks.some((b) => isFishAudioVoice(b.voice))) && (
                  <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)]/70 px-5 py-1.5 text-[11px]">
                    <span className="text-[var(--text-muted)]">
                      {locale === "zh-CN" ? "插入情绪：" : "Emotion:"}
                    </span>
                    {FISH_EMOTION_PRESETS.map((preset) => (
                      <button
                        key={preset.tag}
                        type="button"
                        onClick={() => handleInsertFishEmotionTag(preset.tag)}
                        className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] transition ${
                          isDark
                            ? "border-teal-500/30 bg-teal-500/10 text-teal-300 hover:bg-teal-500/20"
                            : "border-teal-600/25 bg-teal-50 text-teal-700 hover:bg-teal-100"
                        }`}
                      >
                        {locale === "zh-CN" ? preset.labelZh : preset.labelEn}
                      </button>
                    ))}
                    <span className="ml-auto hidden text-[10px] text-[var(--text-muted)] sm:inline">
                      {locale === "zh-CN"
                        ? "字幕导出自动去标签"
                        : "Auto-stripped in subtitles"}
                    </span>
                  </div>
                )}

                <textarea
                  ref={editorTextareaRef}
                  value={activeDoc.markdown}
                  onChange={(e) => updateActiveDoc({ markdown: e.target.value })}
                  spellCheck={false}
                  className={`min-h-0 flex-1 resize-none bg-transparent p-5 font-mono text-[13px] leading-6 outline-none ${
                    isDark ? "text-slate-200" : "text-slate-800"
                  }`}
                />
              </section>

              {/* Right: Live Interactive Reader Preview */}
              <section
                className={`${
                  mobileDocsPane === "preview" ? "flex" : "hidden lg:flex"
                } min-h-0 flex-col`}
              >
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-5 py-2.5">
                  <div>
                    <span
                      className={`text-xs font-semibold ${
                        isDark ? "text-slate-200" : "text-slate-800"
                      }`}
                    >
                      {t.previewTitle}
                    </span>
                    <span className="ml-2 text-[11px] text-slate-500">
                      {t.clickToJumpHint}
                    </span>
                  </div>
                  {synthesis && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                        isDark
                          ? "bg-teal-500/15 text-teal-300 ring-1 ring-teal-400/25"
                          : "bg-teal-50 text-teal-800"
                      }`}
                    >
                      {synthesis.summary.cacheHits} cached ·{" "}
                      {synthesis.summary.synthesizedCount} new
                    </span>
                  )}
                </div>

                <div
                  ref={previewContainerRef}
                  className="flex-1 overflow-y-auto px-7 py-6"
                >
                  <article className="mx-auto max-w-2xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-article)] p-7 transition">
                    {synthesis && synthesis.summary.blocks.length > 0 ? (
                      <div className="space-y-4">
                        {synthesis.summary.blocks.map((blk) => {
                          const blkCues = cuesByBlock.get(blk.id) ?? [];
                          const isHeading = blk.kind.type === "heading";
                          const isQuote = blk.kind.type === "quote";
                          const isList = blk.kind.type === "listItem";
                          const isFocusedBlock = focusedBlockId === blk.id;
                          return (
                            <div
                              key={blk.id}
                              data-block-id={blk.id}
                              className={`${
                                isHeading
                                  ? "text-xl font-bold tracking-tight text-[var(--text-primary)]"
                                  : isQuote
                                    ? "border-l-2 border-[var(--border-focus)] pl-4 text-[15px] italic leading-8 text-[var(--text-secondary)]"
                                    : isList
                                      ? "pl-4 text-[15px] leading-8 text-[var(--text-secondary)] before:mr-2 before:text-[var(--text-muted)] before:content-['•']"
                                      : "text-[15px] leading-8 text-[var(--text-secondary)]"
                              } rounded-lg transition-all ${
                                isFocusedBlock
                                  ? "bg-[var(--nav-active-bg)] px-2 py-1 ring-1 ring-[var(--border-focus)]"
                                  : ""
                              }`}
                            >
                              {blkCues.map((cue) => {
                                const isActive = cue.id === activeCueId;
                                return (
                                  <span
                                    key={cue.id}
                                    data-cue-id={cue.id}
                                    onClick={() => handleCueClick(cue)}
                                    title={`${formatClock(cue.start)} – ${formatClock(cue.end)}`}
                                    className="cursor-pointer rounded-md px-1 py-0.5 transition hover:bg-[var(--bg-hover)]"
                                    style={
                                      isActive
                                        ? {
                                            backgroundColor: "var(--cue-bg)",
                                            color: "var(--cue-text)",
                                            boxShadow:
                                              "0 0 0 1px var(--cue-ring)",
                                          }
                                        : undefined
                                    }
                                  >
                                    {cue.text}{" "}
                                  </span>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    ) : parsedBlocks.length > 0 ? (
                      <div className="space-y-4">
                        {parsedBlocks.map((blk) => {
                          const isHeading = blk.kind.type === "heading";
                          const isQuote = blk.kind.type === "quote";
                          const isList = blk.kind.type === "listItem";
                          const isFocusedBlock = focusedBlockId === blk.id;
                          return (
                            <div
                              key={blk.id}
                              data-block-id={blk.id}
                              className={`${
                                isHeading
                                  ? "text-xl font-bold tracking-tight text-[var(--text-primary)]"
                                  : isQuote
                                    ? "border-l-2 border-[var(--border-focus)] pl-4 text-[15px] italic leading-8 text-[var(--text-secondary)]"
                                    : isList
                                      ? "pl-4 text-[15px] leading-8 text-[var(--text-secondary)] before:mr-2 before:text-[var(--text-muted)] before:content-['•']"
                                      : "text-[15px] leading-8 text-[var(--text-secondary)]"
                              } rounded-lg transition-all ${
                                isFocusedBlock
                                  ? "bg-[var(--nav-active-bg)] px-2 py-1 ring-1 ring-[var(--border-focus)]"
                                  : ""
                              }`}
                            >
                              {stripEmotionTags(blk.plainText)}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-sm text-[var(--text-muted)]">
                        {t.clickToJumpHint}
                      </p>
                    )}
                  </article>
                </div>
              </section>
              </div>
            </div>
          )}

          {activeTab === "batch" && (
            <BatchQueuePanel
              docs={docs}
              activeDocId={activeDoc.id}
              parsedBlocks={parsedBlocks}
              defaultVoice={selectedVoice}
              rate={rate}
              pitch={pitch}
              defaultExportDir={defaultExportDir}
              isDark={isDark}
              t={t}
              getCachedSynthesis={(doc) => {
                const fp = computeDocSynthesisFingerprint({
                  markdown: doc.markdown,
                  defaultVoice: selectedVoice,
                  defaultRate: rate,
                  defaultPitch: pitch,
                });
                return docSynthesisCacheRef.current.get(fp);
              }}
              onSynthesisComplete={(doc, res) => {
                const fp = computeDocSynthesisFingerprint({
                  markdown: doc.markdown,
                  defaultVoice: selectedVoice,
                  defaultRate: rate,
                  defaultPitch: pitch,
                });
                docSynthesisCacheRef.current.set(fp, res);
                if (
                  activeDocIdRef.current === doc.id &&
                  activeFingerprintRef.current === fp
                ) {
                  setSynthesis(res);
                }
              }}
              onOpenDocument={(docId, autoPlay) => {
                setActiveDocId(docId);
                setActiveTab("docs");
                if (autoPlay) {
                  pendingAutoPlayRef.current = true;
                }
              }}
              onImportMarkdownFiles={() => {
                void pickMarkdownFilesBridge()
                  .then((files) => {
                    if (files.length > 0) {
                      importDocuments(files);
                    }
                  })
                  .catch((err) => {
                    setErrorMsg(
                      err instanceof Error ? err.message : String(err)
                    );
                  });
              }}
              onNotify={(msg) => triggerExportToast(msg)}
            />
          )}

          {activeTab === "voices" && (
            <div className="h-full overflow-y-auto p-6">
              <div className="mx-auto max-w-5xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2
                      className={`text-base font-semibold ${
                        isDark ? "text-slate-100" : "text-slate-900"
                      }`}
                    >
                      {t.voicesHeading}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {t.voicesDescription}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {inTauri && (
                      <button
                        type="button"
                        onClick={() => setRecordMyVoiceOpen(true)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                          isDark
                            ? "border border-teal-500/35 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25"
                            : "bg-teal-600 text-white hover:bg-teal-500"
                        }`}
                      >
                        <Mic className="h-3.5 w-3.5" />
                        {locale === "zh-CN" ? "录制我的音色" : "Record My Voice"}
                      </button>
                    )}
                    <input
                      type="search"
                      value={voiceSearch}
                      onChange={(e) => setVoiceSearch(e.target.value)}
                      placeholder={t.voiceSearchPlaceholder}
                      className={`w-full sm:w-64 ${controlCls}`}
                    />
                  </div>
                </div>

                {/* Locale Filter Pills + Custom Audition Line */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: `All (${allVoices.length})` },
                        ...(inTauri
                          ? [
                              {
                                id: "local",
                                label:
                                  locale === "zh-CN"
                                    ? `🎙 我的声音 (${myVoiceInfos.length})`
                                    : `🎙 My Voices (${myVoiceInfos.length})`,
                              } as const,
                            ]
                          : []),
                        {
                          id: "favorites",
                          label: `★ ${t.favoriteVoicesFilter} (${favoriteVoices.length})`,
                        },
                        {
                          id: "aliased",
                          label: `${t.voiceAliasFilter} (${aliasedVoiceCount})`,
                        },
                        { id: "zh", label: "中文" },
                        { id: "en", label: "English" },
                        { id: "ja", label: "日本語" },
                        { id: "ko", label: "한국어" },
                        { id: "es", label: "Español" },
                        { id: "fr", label: "Français" },
                      ] as const
                    ).map((chip) => {
                      const active = voiceLocaleFilter === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setVoiceLocaleFilter(chip.id)}
                          className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                            active
                              ? isDark
                                ? "bg-teal-500 text-slate-950 shadow-[0_0_12px_rgba(45,212,191,0.3)]"
                                : "bg-teal-700 text-white"
                              : isDark
                                ? "border border-slate-800 bg-[#0D1520] text-slate-400 hover:border-slate-700 hover:text-slate-200"
                                : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    value={customPreviewText}
                    onChange={(e) => setCustomPreviewText(e.target.value)}
                    placeholder={t.previewTextPlaceholder}
                    className={`min-w-[260px] flex-1 max-w-md ${controlCls}`}
                  />
                </div>

                {/* My Personal Cloned Voices Studio Bar */}
                {inTauri && (
                  <div
                    className="rounded-xl border p-3.5"
                    style={{
                      backgroundColor: "var(--bg-article)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-teal-400">
                        <Mic className="h-3.5 w-3.5" />
                        <span>
                          {locale === "zh-CN"
                            ? `我的个人音色 · 本地克隆 (${localVoices.length})`
                            : `My Personal Voices · Local Clone (${localVoices.length})`}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSettingsInitialSection("localvoice");
                            setSettingsOpen(true);
                          }}
                          className="rounded-lg border px-2.5 py-1 text-[11px] font-medium transition hover:border-teal-500/50"
                          style={{
                            borderColor: "var(--border-ctrl)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {locale === "zh-CN" ? "本地模型设置" : "Local Engine"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRecordMyVoiceOpen(true)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                            isDark
                              ? "border border-teal-500/35 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25"
                              : "bg-teal-600 text-white hover:bg-teal-500"
                          }`}
                        >
                          <Plus className="h-3 w-3" />
                          {locale === "zh-CN" ? "录制新音色" : "Record New"}
                        </button>
                      </div>
                    </div>

                    {localVoices.length === 0 ? (
                      <p
                        className="mt-2 text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {locale === "zh-CN"
                          ? "还没有录制个人音色。只需 10 秒干声或导入本地 WAV/MP3，即可离线复刻专属音色，并与微软 Edge 音色混排使用。"
                          : "No personal voices yet. Record 10s of clean speech or import a WAV/MP3 to clone your voice offline and mix it with Microsoft Edge voices."}
                      </p>
                    ) : (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {localVoices.map((lv) => {
                          const shortName = `local:${lv.id}`;
                          const isSelected = selectedVoice === shortName;
                          const voiceObj = myVoiceInfos.find(
                            (v) => v.shortName === shortName
                          );
                          const isPlaying = playingPreviewVoice === shortName;
                          return (
                            <div
                              key={lv.id}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                                isSelected
                                  ? isDark
                                    ? "border-teal-400/50 bg-teal-500/15 text-teal-200"
                                    : "border-teal-600 bg-teal-50 text-teal-900"
                                  : isDark
                                    ? "border-indigo-500/30 bg-indigo-500/10 text-slate-200"
                                    : "border-indigo-200 bg-indigo-50/70 text-slate-800"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleSelectVoice(shortName)}
                                className="inline-flex items-center gap-1.5 font-medium hover:underline"
                              >
                                <span>{lv.name}</span>
                                <span className="rounded px-1 py-0.5 text-[9px] font-semibold bg-indigo-500/20 text-indigo-400">
                                  {lv.durationSecs > 0
                                    ? `${lv.durationSecs}s`
                                    : locale === "zh-CN"
                                      ? "本地"
                                      : "Local"}
                                </span>
                              </button>
                              {voiceObj && (
                                <button
                                  type="button"
                                  onClick={() => void handlePreviewVoice(voiceObj)}
                                  title={t.previewVoice}
                                  className={`rounded p-0.5 transition ${
                                    isPlaying
                                      ? "text-teal-300"
                                      : "text-slate-400 hover:text-teal-300"
                                  }`}
                                >
                                  {isPlaying ? (
                                    <Square className="h-2.5 w-2.5 fill-current" />
                                  ) : (
                                    <Volume2 className="h-3 w-3" />
                                  )}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Favorite / Pinned Voices Quick Bar */}
                {favoriteVoices.length > 0 && (
                  <div
                    className={`rounded-xl border p-3 ${surfaceBorder} ${
                      isDark ? "bg-[#0B141E]/80" : "bg-white"
                    }`}
                  >
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-amber-400">
                      <Star className="h-3.5 w-3.5 fill-amber-400" />
                      <span>{t.favoriteVoicesGroup}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {favoriteVoices.map((v) => {
                        const isSelected = v.shortName === selectedVoice;
                        const isPlaying = playingPreviewVoice === v.shortName;
                        const meta = getVoiceDisplayMeta(v, voiceAliases, locale);
                        return (
                          <div
                            key={v.shortName}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                              isSelected
                                ? isDark
                                  ? "border-teal-400/50 bg-teal-500/15 text-teal-200"
                                  : "border-teal-600 bg-teal-50 text-teal-900"
                                : isDark
                                  ? "border-amber-500/30 bg-amber-500/5 text-slate-200"
                                  : "border-amber-300 bg-amber-50/70 text-slate-800"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectVoice(v.shortName)}
                              title={v.shortName}
                              className="inline-flex items-center gap-1 font-medium hover:underline"
                            >
                              {meta.hasCustomAlias && (
                                <Tag className="h-3 w-3 shrink-0 text-amber-400" />
                              )}
                              <span>{meta.compactLabel}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handlePreviewVoice(v)}
                              title={t.previewVoice}
                              className={`rounded p-0.5 transition ${
                                isPlaying
                                  ? "text-teal-300"
                                  : "text-slate-400 hover:text-teal-300"
                              }`}
                            >
                              {isPlaying ? (
                                <Square className="h-2.5 w-2.5 fill-current" />
                              ) : (
                                <Volume2 className="h-3 w-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleFavoriteVoice(v.shortName)}
                              title={t.unstarVoice}
                              aria-label={t.unstarVoice}
                              className="rounded p-0.5 text-amber-400 transition hover:text-amber-300"
                            >
                              <Star className="h-3 w-3 fill-amber-400" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Recently Used Voices Quick Bar */}
                {recentVoices.length > 0 && (
                  <div
                    className={`rounded-xl border p-3 ${surfaceBorder} ${
                      isDark ? "bg-[#0B141E]/80" : "bg-white"
                    }`}
                  >
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-cyan-400">
                      <Clock className="h-3.5 w-3.5" />
                      <span>{t.recentVoicesGroup}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {recentVoices.map((v) => {
                        const isSelected = v.shortName === selectedVoice;
                        const isPlaying = playingPreviewVoice === v.shortName;
                        const meta = getVoiceDisplayMeta(v, voiceAliases, locale);
                        return (
                          <div
                            key={v.shortName}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                              isSelected
                                ? isDark
                                  ? "border-teal-400/50 bg-teal-500/15 text-teal-200"
                                  : "border-teal-600 bg-teal-50 text-teal-900"
                                : isDark
                                  ? "border-slate-800 bg-[#0F1924] text-slate-300"
                                  : "border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => handleSelectVoice(v.shortName)}
                              title={v.shortName}
                              className="inline-flex items-center gap-1 font-medium hover:underline"
                            >
                              {meta.hasCustomAlias && (
                                <Tag className="h-3 w-3 shrink-0 text-amber-400" />
                              )}
                              <span>{meta.compactLabel}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handlePreviewVoice(v)}
                              title={t.previewVoice}
                              className={`rounded p-0.5 transition ${
                                isPlaying
                                  ? "text-teal-300"
                                  : "text-slate-400 hover:text-teal-300"
                              }`}
                            >
                              {isPlaying ? (
                                <Square className="h-2.5 w-2.5 fill-current" />
                              ) : (
                                <Volume2 className="h-3 w-3" />
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredVoices.map((v) => {
                    const isRec = recommendedVoiceSet.has(v.shortName);
                    const isFavorite = favoriteVoiceSet.has(v.shortName);
                    const isSelected = selectedVoice === v.shortName;
                    const isPreviewLoading = loadingPreviewVoice === v.shortName;
                    const isPreviewPlaying = playingPreviewVoice === v.shortName;
                    const isEditingAlias = editingAliasVoice === v.shortName;
                    const meta = getVoiceDisplayMeta(v, voiceAliases, locale);
                    return (
                      <div
                        key={v.shortName}
                        className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                          isSelected || isPreviewPlaying
                            ? isDark
                              ? "border-teal-400/60 bg-teal-500/10 shadow-[0_0_18px_rgba(20,184,166,0.16)]"
                              : "border-teal-600 bg-teal-50/50"
                            : isDark
                              ? "border-slate-800 bg-[#0D1520]/85 hover:border-slate-700"
                              : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div>
                          {isEditingAlias ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                handleSaveAlias(v.shortName, aliasDraft);
                              }}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={aliasDraft}
                                onChange={(e) => setAliasDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Escape") {
                                    e.preventDefault();
                                    handleCancelEditAlias();
                                  }
                                }}
                                placeholder={t.voiceAliasPlaceholder}
                                maxLength={32}
                                className={`min-w-0 flex-1 rounded-md border px-2 py-1 text-xs outline-none ${
                                  isDark
                                    ? "border-teal-500/60 bg-slate-900 text-slate-100 placeholder:text-slate-500"
                                    : "border-teal-600 bg-white text-slate-900 placeholder:text-slate-400"
                                }`}
                              />
                              <button
                                type="submit"
                                title={t.voiceAliasSave}
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition ${
                                  isDark
                                    ? "bg-teal-500 text-slate-950 hover:bg-teal-400"
                                    : "bg-teal-700 text-white hover:bg-teal-600"
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  meta.hasCustomAlias && aliasDraft.trim() !== ""
                                    ? handleSaveAlias(v.shortName, "")
                                    : handleCancelEditAlias()
                                }
                                title={
                                  meta.hasCustomAlias
                                    ? t.voiceAliasClear
                                    : t.dismiss
                                }
                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border transition ${
                                  isDark
                                    ? "border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200"
                                    : "border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-800"
                                }`}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </form>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                {meta.hasCustomAlias && (
                                  <Tag className="h-3 w-3 shrink-0 text-amber-400" />
                                )}
                                <span
                                  title={v.friendlyName}
                                  className={`truncate text-xs font-semibold ${
                                    isDark ? "text-slate-100" : "text-slate-900"
                                  }`}
                                >
                                  {meta.displayName}
                                </span>
                                {meta.personaTag && (
                                  <span
                                    className={`shrink-0 truncate max-w-[110px] rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                                      isDark
                                        ? "bg-slate-800/90 text-slate-300"
                                        : "bg-slate-100 text-slate-600"
                                    }`}
                                  >
                                    {meta.personaTag}
                                  </span>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                {isRec && (
                                  <span
                                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                                      isDark
                                        ? "bg-teal-500/20 text-teal-300"
                                        : "bg-teal-100 text-teal-800"
                                    }`}
                                  >
                                    ★
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => toggleFavoriteVoice(v.shortName)}
                                  title={
                                    isFavorite ? t.unstarVoice : t.starVoice
                                  }
                                  aria-label={
                                    isFavorite ? t.unstarVoice : t.starVoice
                                  }
                                  className={`flex h-6 w-6 items-center justify-center rounded-md transition ${
                                    isFavorite
                                      ? isDark
                                        ? "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                                        : "bg-amber-100 text-amber-600 hover:bg-amber-200"
                                      : isDark
                                        ? "text-slate-500 hover:bg-slate-800 hover:text-amber-300"
                                        : "text-slate-400 hover:bg-slate-100 hover:text-amber-600"
                                  }`}
                                >
                                  <Star
                                    className={`h-3 w-3 ${
                                      isFavorite ? "fill-current" : ""
                                    }`}
                                  />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditAlias(v.shortName)}
                                  title={t.voiceAliasEdit}
                                  className={`flex h-6 w-6 items-center justify-center rounded-md transition ${
                                    meta.hasCustomAlias
                                      ? isDark
                                        ? "bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                                        : "bg-amber-100 text-amber-700 hover:bg-amber-200"
                                      : isDark
                                        ? "text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                                        : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                  }`}
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          )}
                          <div className="mt-1 truncate font-mono text-[11px] text-slate-500">
                            {meta.hasCustomAlias
                              ? `${meta.defaultName} · ${v.shortName}`
                              : v.shortName}
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
                            <span>{v.locale}</span>
                            <span>·</span>
                            <span>{v.gender}</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handlePreviewVoice(v)}
                              disabled={isPreviewLoading}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-60 ${
                                isPreviewPlaying
                                  ? isDark
                                    ? "bg-teal-400 text-slate-950 shadow-[0_0_12px_rgba(45,212,191,0.4)]"
                                    : "bg-teal-700 text-white"
                                  : isDark
                                    ? "border border-slate-700/80 bg-slate-900/90 text-teal-300 hover:border-teal-400/60"
                                    : "border border-slate-200 bg-slate-50 text-teal-700 hover:border-teal-600"
                              }`}
                            >
                              {isPreviewLoading ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : isPreviewPlaying ? (
                                <Square className="h-2.5 w-2.5 fill-current" />
                              ) : (
                                <Volume2 className="h-3 w-3" />
                              )}
                              <span>
                                {isPreviewLoading
                                  ? t.loadingPreview
                                  : isPreviewPlaying
                                    ? t.stopPreview
                                    : t.previewVoice}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleSelectVoice(v.shortName)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                                isSelected
                                  ? isDark
                                    ? "bg-teal-500/20 text-teal-300 ring-1 ring-teal-400/40"
                                    : "bg-teal-100 text-teal-800"
                                  : isDark
                                    ? "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
                                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                              }`}
                            >
                              {isSelected ? t.selectedVoice : t.useVoice}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === "export" && (
            <div className="h-full overflow-y-auto p-6">
              <div className="mx-auto max-w-3xl space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2
                      className={`text-base font-semibold ${
                        isDark ? "text-slate-100" : "text-slate-900"
                      }`}
                    >
                      {t.exportHeading}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      {t.exportDescription}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportFormat("standalone")}
                      disabled={!synthesis}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                        isDark
                          ? "border-slate-700 bg-[#0F1924] text-slate-200 hover:border-teal-400/60 hover:text-teal-300"
                          : "border-slate-200 bg-white text-slate-800 hover:border-teal-600 hover:text-teal-700"
                      }`}
                    >
                      <FileCode2
                        className={`h-4 w-4 ${
                          isDark ? "text-teal-400" : "text-teal-700"
                        }`}
                      />
                      <span>{t.exportStandaloneHtml}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportWebBundle()}
                      disabled={!synthesis}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                        isDark
                          ? "bg-gradient-to-r from-teal-500 to-cyan-400 text-slate-950 shadow-[0_0_18px_rgba(45,212,191,0.3)] hover:brightness-110"
                          : "bg-teal-700 text-white shadow-xs hover:bg-teal-800"
                      }`}
                    >
                      <FolderDown className="h-4 w-4" />
                      <span>{t.exportWebBundle}</span>
                    </button>
                    {inTauri && s3Ready && (
                      <button
                        type="button"
                        onClick={() => void handleUploadToS3()}
                        disabled={!synthesis || uploadingToS3}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition disabled:opacity-50 ${
                          isDark
                            ? "border-teal-400/50 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25"
                            : "border-teal-600/40 bg-teal-50 text-teal-800 hover:bg-teal-100"
                        }`}
                      >
                        {uploadingToS3 ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <HardDriveUpload className="h-4 w-4" />
                        )}
                        <span>
                          {uploadingToS3 ? t.r2Uploading : t.r2UploadBtn}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {inTauri && defaultExportDir && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2 text-xs ${
                      isDark
                        ? "border-slate-800 bg-[#0B121C]/80 text-slate-300"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <FolderOpen
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isDark ? "text-teal-400" : "text-teal-700"
                        }`}
                      />
                      <span className="shrink-0 font-medium">
                        {t.directExportHint}:
                      </span>
                      <span
                        className="truncate font-mono text-[11px] opacity-85"
                        title={defaultExportDir}
                      >
                        {defaultExportDir}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void revealInFileManagerBridge(defaultExportDir)
                      }
                      className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                        isDark
                          ? "bg-slate-800 text-teal-300 hover:bg-slate-700"
                          : "bg-white text-teal-700 ring-1 ring-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      {t.openFolderBtn}
                    </button>
                  </div>
                )}

                {lastExported && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
                      isDark
                        ? "border-teal-500/30 bg-teal-500/10 text-teal-200"
                        : "border-teal-200 bg-teal-50 text-teal-900"
                    }`}
                  >
                    <div className="min-w-0 flex-1 break-all">
                      {t.exportedToLabel}{" "}
                      <span className="font-mono font-medium">
                        {lastExported.path}
                      </span>
                    </div>
                    {inTauri && (
                      <button
                        type="button"
                        onClick={() =>
                          void revealInFileManagerBridge(lastExported.path)
                        }
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                          isDark
                            ? "bg-teal-500/20 text-teal-200 hover:bg-teal-500/30"
                            : "bg-teal-700 text-white hover:bg-teal-800"
                        }`}
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        <span>{t.revealInFolderBtn}</span>
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {(
                    [
                      { id: "mp3", label: t.exportMp3, icon: FileAudio },
                      { id: "srt", label: t.exportSrt, icon: Download },
                      { id: "vtt", label: t.exportVtt, icon: Download },
                      { id: "cues", label: "cues.json", icon: Download },
                      { id: "playerjs", label: t.exportPlayerJs, icon: FileCode2 },
                    ] as const
                  ).map((btn) => {
                    const Icon = btn.icon;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleExportFormat(btn.id)}
                        disabled={!synthesis && btn.id !== "playerjs"}
                        className={`flex flex-col items-center gap-1.5 rounded-xl border p-3.5 text-xs font-semibold transition disabled:opacity-50 ${
                          isDark
                            ? "border-slate-800 bg-[#0D1520]/90 text-slate-200 hover:border-teal-400/60"
                            : "border-slate-200 bg-white text-slate-800 hover:border-teal-600"
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 ${
                            isDark ? "text-teal-400" : "text-teal-700"
                          }`}
                        />
                        <span>{btn.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Subtitle Export Options & Live Preview */}
                <div
                  className={`space-y-3 rounded-xl border p-4 ${surfaceBorder} ${
                    isDark ? "bg-[#0D1520]/90" : "bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        isDark ? "text-slate-100" : "text-slate-800"
                      }`}
                    >
                      {t.subtitleOptionsTitle}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSubtitlePreviewFormat("srt")}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                          subtitlePreviewFormat === "srt"
                            ? isDark
                              ? "bg-teal-500 text-slate-950"
                              : "bg-teal-700 text-white"
                            : isDark
                              ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        SRT
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubtitlePreviewFormat("vtt")}
                        className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                          subtitlePreviewFormat === "vtt"
                            ? isDark
                              ? "bg-teal-500 text-slate-950"
                              : "bg-teal-700 text-white"
                            : isDark
                              ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        VTT
                      </button>
                      <button
                        type="button"
                        disabled={!synthesis}
                        onClick={() =>
                          void handleCopySubtitle(subtitlePreviewFormat)
                        }
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                          isDark
                            ? "bg-slate-100 text-slate-950 hover:bg-white"
                            : "bg-slate-900 text-white hover:bg-slate-800"
                        }`}
                      >
                        {copiedSubtitleKind === subtitlePreviewFormat ? (
                          <Check className="h-3.5 w-3.5 text-teal-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {copiedSubtitleKind === subtitlePreviewFormat
                            ? t.subtitleCopied
                            : subtitlePreviewFormat === "srt"
                              ? t.subtitleCopySrt
                              : t.subtitleCopyVtt}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
                    <label className="inline-flex items-center gap-2">
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {t.subtitleWrapLabel}
                      </span>
                      <select
                        value={subtitleOptions.maxLineWidth}
                        onChange={(e) =>
                          setSubtitleOptions((prev) => ({
                            ...prev,
                            maxLineWidth: Number(e.target.value) as
                              | 0
                              | 32
                              | 42
                              | 60,
                          }))
                        }
                        className={controlCls}
                      >
                        <option value={0}>{t.subtitleWrapNone}</option>
                        <option value={32}>{t.subtitleWrap32}</option>
                        <option value={42}>{t.subtitleWrap42}</option>
                        <option value={60}>{t.subtitleWrap60}</option>
                      </select>
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={subtitleOptions.stripTrailingPunctuation}
                        onChange={(e) =>
                          setSubtitleOptions((prev) => ({
                            ...prev,
                            stripTrailingPunctuation: e.target.checked,
                          }))
                        }
                        className="h-3.5 w-3.5 rounded accent-teal-500"
                      />
                      <span>{t.subtitleStripPunct}</span>
                    </label>

                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={subtitleOptions.includeBom}
                        onChange={(e) =>
                          setSubtitleOptions((prev) => ({
                            ...prev,
                            includeBom: e.target.checked,
                          }))
                        }
                        className="h-3.5 w-3.5 rounded accent-teal-500"
                      />
                      <span>{t.subtitleBomLabel}</span>
                    </label>
                  </div>

                  {synthesis && (
                    <div>
                      <div className="mb-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                        {t.subtitlePreviewLabel} ·{" "}
                        {synthesis.summary.cues.length} cues
                      </div>
                      <pre className="max-h-36 overflow-auto rounded-lg border border-slate-800 bg-[#05090E] p-3 font-mono text-[11px] leading-5 text-slate-200">
                        <code>
                          {(subtitlePreviewFormat === "srt"
                            ? formattedSrt
                            : formattedVtt
                          )
                            .replace(/^\uFEFF/, "")
                            .split("\n")
                            .slice(0, 18)
                            .join("\n")}
                        </code>
                      </pre>
                    </div>
                  )}
                </div>

                <div
                  className={`space-y-3 rounded-xl border p-4 ${surfaceBorder} ${
                    isDark ? "bg-[#0D1520]/90" : "bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        isDark ? "text-slate-100" : "text-slate-800"
                      }`}
                    >
                      &lt;voxfoundry-player&gt;
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEmbedHostingMode("self-hosted")}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                          embedHostingMode === "self-hosted"
                            ? isDark
                              ? "bg-teal-500 text-slate-950"
                              : "bg-teal-700 text-white"
                            : isDark
                              ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {t.hostingSelfHosted}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmbedHostingMode("cdn")}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                          embedHostingMode === "cdn"
                            ? isDark
                              ? "bg-teal-500 text-slate-950"
                              : "bg-teal-700 text-white"
                            : isDark
                              ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                              : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                        }`}
                      >
                        {t.hostingCdn}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEmbedTheme((cur) =>
                            cur === "light" ? "dark" : "light"
                          )
                        }
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                          isDark
                            ? "border-slate-700 bg-slate-900 text-slate-300 hover:border-teal-400"
                            : "border-slate-200 bg-white text-slate-600 hover:border-teal-600"
                        }`}
                      >
                        {embedTheme === "light" ? "Light" : "Dark"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyEmbed()}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                          isDark
                            ? "bg-slate-100 text-slate-950 hover:bg-white"
                            : "bg-slate-900 text-white hover:bg-slate-800"
                        }`}
                      >
                        {copiedEmbed ? (
                          <Check className="h-3.5 w-3.5 text-teal-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedEmbed ? t.copiedEmbed : t.copyEmbed}</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">
                      {t.baseUrlLabel}
                    </label>
                    <input
                      type="text"
                      value={embedBaseUrl}
                      onChange={(e) => setEmbedBaseUrl(e.target.value)}
                      placeholder="./audio or https://cdn.yoursite.com/audio"
                      className={`w-full font-mono ${controlCls}`}
                    />
                  </div>

                  <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#05090E] p-3 text-[11px] leading-5 text-teal-200">
                    <code>{embedSnippet}</code>
                  </pre>

                  <div
                    className={`rounded-lg p-3 text-[11px] leading-5 ${
                      isDark
                        ? "bg-slate-900/70 text-slate-400"
                        : "bg-slate-50 text-slate-600"
                    }`}
                  >
                    <div
                      className={`font-semibold ${
                        isDark ? "text-slate-200" : "text-slate-800"
                      }`}
                    >
                      {t.embedHowToTitle}
                    </div>
                    <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                      <li>{t.embedStep1}</li>
                      <li>{t.embedStep2}</li>
                      <li>{t.embedStep3}</li>
                    </ol>
                  </div>
                </div>

                {/* Cloudflare R2 / S3 One-Click Publish Card */}
                <div
                  className={`space-y-3 rounded-xl border p-4 ${surfaceBorder} ${
                    isDark ? "bg-[#0D1520]/90" : "bg-white"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <HardDriveUpload
                        className={`h-4 w-4 ${
                          isDark ? "text-teal-400" : "text-teal-700"
                        }`}
                      />
                      <span
                        className={`text-xs font-semibold ${
                          isDark ? "text-slate-100" : "text-slate-800"
                        }`}
                      >
                        {t.r2CardTitle}
                      </span>
                      {s3Ready && (
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                            isDark
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {s3StorageConfig.bucket}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsInitialSection("storage");
                          setSettingsOpen(true);
                        }}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
                          isDark
                            ? "border-slate-700 bg-slate-900 text-slate-300 hover:border-teal-400 hover:text-teal-200"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-600 hover:text-teal-700"
                        }`}
                      >
                        <Settings className="h-3 w-3" />
                        <span>
                          {s3Ready ? t.r2OpenSettingsBtn : t.r2ConfigureBtn}
                        </span>
                      </button>
                      {inTauri && s3Ready && (
                        <button
                          type="button"
                          onClick={() => void handleUploadToS3()}
                          disabled={!synthesis || uploadingToS3}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                            isDark
                              ? "bg-teal-500 text-slate-950 hover:bg-teal-400"
                              : "bg-teal-700 text-white hover:bg-teal-800"
                          }`}
                        >
                          {uploadingToS3 ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <HardDriveUpload className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {uploadingToS3 ? t.r2Uploading : t.r2UploadBtn}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  <p
                    className={`text-[11px] leading-5 ${
                      isDark ? "text-slate-400" : "text-slate-600"
                    }`}
                  >
                    {t.r2CardDesc}
                  </p>

                  {s3UploadError && (
                    <div
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        isDark
                          ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      {s3UploadError}
                    </div>
                  )}

                  {lastS3Upload && (
                    <div
                      className={`space-y-2 rounded-lg border px-3 py-2.5 text-xs ${
                        isDark
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                          : "border-emerald-200 bg-emerald-50 text-emerald-900"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <Check className="h-3.5 w-3.5" />
                          <span>{t.r2UploadSuccess}</span>
                        </span>
                        <span className="font-mono text-[10px] opacity-80">
                          {lastS3Upload.uploadedFiles.length} files ·{" "}
                          {lastS3Upload.latencyMs} ms
                        </span>
                      </div>
                      <p className="text-[11px] opacity-85">
                        {t.r2UploadCopiedHint}
                      </p>
                      <div className="space-y-1 pt-0.5">
                        {lastS3Upload.uploadedFiles.map((f) => (
                          <div
                            key={f.key}
                            className="flex items-center justify-between gap-2 font-mono text-[10px]"
                          >
                            <button
                              type="button"
                              onClick={() => void openExternalUrl(f.url)}
                              className="truncate text-left underline decoration-dotted hover:opacity-80"
                              title={f.url}
                            >
                              {f.url}
                            </button>
                            <span className="shrink-0 opacity-75">
                              {Math.max(1, Math.round(f.sizeBytes / 1024))} KB
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>

        {/* Mobile Compact Player Bar (< md) */}
        <footer
          className={`safe-bottom flex items-center gap-2.5 border-t px-3 py-2 md:hidden ${surfaceBorder} ${panelBg}`}
        >
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={isSynthesizing}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-70"
            style={{
              backgroundColor: "var(--play-bg)",
              color: "var(--play-text)",
            }}
          >
            {isSynthesizing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-4 w-4" />
            ) : (
              <Play className="ml-0.5 h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobilePlayerExpanded(true)}
            className="flex min-w-0 flex-1 flex-col gap-1.5 py-1 text-left"
          >
            <div
              className="h-1.5 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: "var(--wave-idle)" }}
            >
              <div
                className="h-full rounded-full transition-[width] duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, displayRatio * 100))}%`,
                  backgroundColor: "var(--wave-played)",
                }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
              <span>{formatClock(displayTime)}</span>
              {synthesis && synthesis.summary.cues.length > 0 && (
                <span>
                  {activeCueIndex >= 0 ? activeCueIndex + 1 : 0} /{" "}
                  {synthesis.summary.cues.length}
                </span>
              )}
              <span>{formatClock(totalDuration)}</span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setPlaybackSpeedIdx((i) => (i + 1) % SPEEDS.length)}
            className={`h-10 shrink-0 font-mono font-semibold ${controlCls}`}
          >
            {SPEEDS[playbackSpeedIdx]}x
          </button>

          <button
            type="button"
            onClick={() => setMobilePlayerExpanded(true)}
            aria-label={t.mobileExpandPlayer}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-secondary)] transition active:scale-95"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
        </footer>

        {/* Desktop / Tablet Bottom Waveform Player Bar */}
        <footer
          className={`hidden flex-wrap items-center gap-3 border-t md:flex ${surfaceBorder} ${panelBg} px-5 py-3`}
        >
          {/* Transport Controls: Prev Sentence / Play-Pause / Next Sentence */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleStepSentence(-1)}
              disabled={!synthesis || synthesis.summary.cues.length === 0}
              title={t.prevSentence}
              aria-label={t.prevSentence}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-secondary)] transition hover:border-[var(--border-focus)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={isSynthesizing}
              title={t.playPauseHint}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:opacity-90 disabled:opacity-70"
              style={{
                backgroundColor: "var(--play-bg)",
                color: "var(--play-text)",
              }}
            >
              {isSynthesizing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="ml-0.5 h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleStepSentence(1)}
              disabled={!synthesis || synthesis.summary.cues.length === 0}
              title={t.nextSentence}
              aria-label={t.nextSentence}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-secondary)] transition hover:border-[var(--border-focus)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Smooth Pointer-Capture Waveform Scrubber */}
          <div className="relative flex min-w-[200px] flex-1 flex-col gap-1">
            {previewTime !== null && previewRatio !== null && (
              <div
                className="pointer-events-none absolute -top-9 z-20 -translate-x-1/2 whitespace-nowrap rounded-md border px-2 py-1 text-[10px] shadow-lg backdrop-blur-md"
                style={{
                  left: `${Math.max(8, Math.min(92, previewRatio * 100))}%`,
                  backgroundColor: "var(--bg-panel)",
                  borderColor: "var(--border-ctrl)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="font-mono font-semibold">
                  {formatClock(previewTime)}
                </span>
                {previewCueText && (
                  <span className="ml-1.5 max-w-[220px] truncate align-bottom text-[var(--text-muted)]">
                    {previewCueText.slice(0, 36)}
                    {previewCueText.length > 36 ? "…" : ""}
                  </span>
                )}
              </div>
            )}
            <div
              ref={waveformRef}
              role="slider"
              tabIndex={0}
              aria-label="Audio timeline"
              aria-valuemin={0}
              aria-valuemax={Math.round(totalDuration)}
              aria-valuenow={Math.round(displayTime)}
              onPointerDown={handleWaveformPointerDown}
              onPointerMove={handleWaveformPointerMove}
              onPointerUp={handleWaveformPointerUp}
              onPointerCancel={handleWaveformPointerCancel}
              onPointerLeave={() => {
                if (scrubRatio === null) setHoverRatio(null);
              }}
              className="group relative flex h-7 touch-none select-none cursor-ew-resize items-end gap-[3px]"
            >
              {WAVEFORM_BARS.map((height, idx) => {
                const barRatio = (idx + 0.5) / WAVEFORM_BARS.length;
                const played = barRatio <= displayRatio;
                const hovered =
                  hoverRatio !== null &&
                  barRatio <= hoverRatio &&
                  barRatio > displayRatio;
                return (
                  <div
                    key={idx}
                    style={{
                      height: `${Math.max(20, height)}%`,
                      backgroundColor: played
                        ? "var(--wave-played)"
                        : hovered
                          ? "var(--border-focus)"
                          : "var(--wave-idle)",
                    }}
                    className="flex-1 rounded-full transition-[background-color] duration-75"
                  />
                );
              })}
              {/* Crisp Playhead Line */}
              {totalDuration > 0 && (
                <div
                  className="pointer-events-none absolute bottom-0 top-0 w-[2px] -translate-x-1/2 rounded-full"
                  style={{
                    left: `${Math.max(0, Math.min(100, displayRatio * 100))}%`,
                    backgroundColor: "var(--accent-dot)",
                    boxShadow:
                      scrubRatio !== null
                        ? "0 0 8px var(--accent-dot)"
                        : undefined,
                  }}
                />
              )}
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
              <span>{formatClock(displayTime)}</span>
              {synthesis && synthesis.summary.cues.length > 0 && (
                <span className="text-[10px] opacity-80">
                  {activeCueIndex >= 0 ? activeCueIndex + 1 : 0} /{" "}
                  {synthesis.summary.cues.length}
                </span>
              )}
              <span>{formatClock(totalDuration)}</span>
            </div>
          </div>

          {/* Speed Selector */}
          <button
            type="button"
            onClick={() => setPlaybackSpeedIdx((i) => (i + 1) % SPEEDS.length)}
            title={t.playbackSpeedHint}
            className={`font-mono font-semibold ${controlCls}`}
          >
            {SPEEDS[playbackSpeedIdx]}x
          </button>

          {/* Quick Export Actions */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleExportFormat("mp3")}
              className={`font-medium ${controlCls}`}
            >
              {t.exportMp3}
            </button>
            <button
              type="button"
              onClick={() => handleExportFormat("srt")}
              className={`font-medium ${controlCls}`}
            >
              {t.exportSrt}
            </button>
            <button
              type="button"
              onClick={() => void handleExportWebBundle()}
              disabled={!synthesis}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--nav-active-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--nav-active-text)] transition hover:border-[var(--border-focus)] disabled:opacity-50"
            >
              <FolderDown className="h-3.5 w-3.5" />
              <span>{t.exportWebBundle}</span>
            </button>
          </div>
        </footer>
      </div>

      {/* Mobile Slide-Over Navigation & Document Drawer (< md) */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.mobileMenuLabel}
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside
            className={`animate-drawer-in safe-top safe-bottom relative z-10 flex h-full w-[min(84vw,300px)] flex-col border-r shadow-2xl ${surfaceBorder} bg-[var(--bg-sidebar)]`}
          >
            {/* Brand & Close */}
            <div
              className={`flex items-center justify-between gap-2 border-b px-4 py-3 ${softBorder}`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src="/app-icon.png"
                  alt="VoxFoundry"
                  className="h-8 w-8 shrink-0 rounded-lg"
                />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                    VoxFoundry
                  </div>
                  <div className="truncate text-[11px] text-[var(--text-muted)]">
                    {t.appTagline}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Navigation */}
            <nav className="space-y-1 px-2.5 py-2.5">
              {(
                [
                  { id: "docs", label: t.navDocs, icon: FileText },
                  { id: "scenarios", label: t.navScenarios, icon: Sparkles },
                  { id: "batch", label: t.navBatch, icon: Layers },
                  { id: "voices", label: t.navVoices, icon: Mic },
                  { id: "export", label: t.navExport, icon: Share2 },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-medium transition hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: active
                        ? "var(--nav-active-bg)"
                        : undefined,
                      color: active
                        ? "var(--nav-active-text)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Documents & Quick-Read Clippings */}
            <div className={`flex-1 overflow-y-auto border-t px-3 py-3 ${softBorder}`}>
              <div
                className="mb-2.5 grid grid-cols-2 gap-1 rounded-lg border p-0.5 text-[11px]"
                style={{
                  backgroundColor: "var(--bg-ctrl)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => setDocLibraryTab("authored")}
                  className="flex min-h-[34px] items-center justify-center gap-1 rounded-md px-2 py-1 font-medium transition"
                  style={{
                    backgroundColor:
                      docLibraryTab === "authored"
                        ? "var(--nav-active-bg)"
                        : undefined,
                    color:
                      docLibraryTab === "authored"
                        ? "var(--nav-active-text)"
                        : "var(--text-muted)",
                  }}
                >
                  <span className="truncate">
                    {locale === "zh-CN" ? "我的文档" : t.documents}
                  </span>
                  <span className="font-mono text-[10px] opacity-70">
                    {authoredDocs.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setDocLibraryTab("quick-read")}
                  className="flex min-h-[34px] items-center justify-center gap-1 rounded-md px-2 py-1 font-medium transition"
                  style={{
                    backgroundColor:
                      docLibraryTab === "quick-read"
                        ? "var(--nav-active-bg)"
                        : undefined,
                    color:
                      docLibraryTab === "quick-read"
                        ? "var(--nav-active-text)"
                        : "var(--text-muted)",
                  }}
                >
                  <AudioLines className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {locale === "zh-CN" ? "划词摘录" : "Quick Reads"}
                  </span>
                  <span className="font-mono text-[10px] opacity-70">
                    {quickReadDocs.length}
                  </span>
                </button>
              </div>

              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {docLibraryTab === "quick-read"
                    ? locale === "zh-CN"
                      ? "划词朗读记录"
                      : "Quick Read Clippings"
                    : t.documents}
                </span>
                {docLibraryTab === "authored" && (
                  <button
                    type="button"
                    onClick={() => {
                      handleNewDoc();
                      setMobileNavOpen(false);
                    }}
                    className={`inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
                      isDark
                        ? "text-teal-400 hover:bg-teal-500/15"
                        : "text-teal-700 hover:bg-teal-50"
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t.newDoc}
                  </button>
                )}
              </div>

              <div className="space-y-1">
                {visibleSidebarDocs.map((doc) => {
                  const selected = doc.id === activeDoc.id;
                  const isQuickRead = doc.kind === "quick-read";
                  const canDelete = isQuickRead || authoredDocs.length > 1;
                  return (
                    <div
                      key={doc.id}
                      className={`flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 py-2 transition ${
                        selected
                          ? isDark
                            ? "bg-slate-800/80 text-slate-50 ring-1 ring-slate-700/80"
                            : "bg-slate-100 text-slate-900"
                          : isDark
                            ? "text-slate-400 hover:bg-slate-800/40 hover:text-slate-200"
                            : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDocId(doc.id);
                          setActiveTab("docs");
                          if (doc.kind === "quick-read" && doc.sourceVoice) {
                            setSelectedVoice(doc.sourceVoice);
                          }
                          setMobileNavOpen(false);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-xs font-medium">
                          {doc.title}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          {doc.updatedAt}
                        </div>
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc(doc.id)}
                          aria-label="Delete"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Actions: Settings & Help */}
            <div className={`flex items-center gap-2 border-t p-3 ${softBorder}`}>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setSettingsOpen(true);
                }}
                className="flex min-h-[44px] min-w-0 flex-1 items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: "var(--bg-ctrl)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Settings className="h-4 w-4 shrink-0" />
                  <span className="truncate">{t.navSettings}</span>
                </span>
                <span className="font-mono text-[10px] opacity-70">
                  v{appVersion}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setHelpOpen(true);
                }}
                aria-label={t.helpLabel}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: "var(--bg-ctrl)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile Voice & Audio Controls Collapsible Bottom Sheet (< md) */}
      {mobileControlsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.mobileVoiceControlsLabel}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileControlsOpen(false);
          }}
        >
          <div
            className="animate-sheet-up safe-bottom flex max-h-[85dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t shadow-2xl"
            style={{
              backgroundColor: "var(--bg-panel)",
              borderColor: "var(--border-ctrl)",
              color: "var(--text-primary)",
            }}
          >
            <div className="flex shrink-0 justify-center pb-1 pt-2.5">
              <div className="h-1 w-10 rounded-full bg-[var(--border-ctrl)]" />
            </div>
            <div
              className="flex shrink-0 items-center justify-between border-b px-4 py-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="text-sm font-semibold">
                {t.mobileVoiceControlsLabel}
              </span>
              <button
                type="button"
                onClick={() => setMobileControlsOpen(false)}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto px-4 py-4">
              {/* Voice Picker */}
              <div>
                <VoicePickerDropdown
                  fullWidth
                  voices={allVoices}
                  myVoices={myVoiceInfos}
                  onOpenRecordMyVoice={
                    inTauri
                      ? () => {
                          setMobileControlsOpen(false);
                          setRecordMyVoiceOpen(true);
                        }
                      : undefined
                  }
                  favoriteVoices={favoriteVoices}
                  favoriteVoiceIds={favoriteVoiceSet}
                  recentVoices={recentVoices}
                  recommendedVoices={recommendedVoices}
                  otherVoices={otherVoices}
                  voiceAliases={voiceAliases}
                  locale={locale}
                  selectedVoice={selectedVoice}
                  onSelect={handleSelectVoice}
                  onPreview={(v) => void handlePreviewVoice(v)}
                  onToggleFavorite={toggleFavoriteVoice}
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
                  recommendedLabel={t.recommendedGroup}
                  allVoicesLabel={t.allVoicesGroup}
                  searchPlaceholder={t.voiceSearchPlaceholder}
                  isDark={isDark}
                />
              </div>

              {/* Azure BYOK progressive emotion style pill */}
            {isAzureCloudVoice(selectedVoice) && (
              <select
                value={cloudTtsConfig.azure.defaultStyle ?? ""}
                onChange={(e) => void handleQuickAzureStyleChange(e.target.value)}
                aria-label={locale === "zh-CN" ? "Azure 情绪风格" : "Azure Emotion Style"}
                className={controlCls}
              >
                {AZURE_STYLE_OPTIONS.map((opt) => (
                  <option key={opt.value || "default"} value={opt.value}>
                    {locale === "zh-CN"
                      ? `语气 · ${opt.labelZh.split(" ")[0]}`
                      : `Style · ${opt.labelEn}`}
                  </option>
                ))}
              </select>
            )}

            {/* Rate & Pitch */}
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  aria-label={t.rateLabel}
                  className={`min-h-[42px] w-full ${controlCls}`}
                >
                  <option value="-20%">{t.rateLabel} 0.8x</option>
                  <option value="-10%">{t.rateLabel} 0.9x</option>
                  <option value="+0%">{t.rateLabel} 1.0x</option>
                  <option value="+15%">{t.rateLabel} 1.15x</option>
                  <option value="+30%">{t.rateLabel} 1.3x</option>
                </select>
                <select
                  value={pitch}
                  onChange={(e) => setPitch(e.target.value)}
                  aria-label={t.pitchLabel}
                  className={`min-h-[42px] w-full ${controlCls}`}
                >
                  <option value="-4Hz">{t.pitchLabel} -4Hz</option>
                  <option value="+0Hz">{t.pitchLabel} 0Hz</option>
                  <option value="+4Hz">{t.pitchLabel} +4Hz</option>
                </select>
              </div>

              {/* Language & Theme */}
              <div className="flex items-center justify-between gap-2.5">
                <div
                  className={`inline-flex min-h-[42px] flex-1 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 ${
                    isDark
                      ? "border-slate-700/70 bg-[#0F1924] text-slate-200"
                      : "border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <select
                    value={locale}
                    onChange={(e) => setLocale(e.target.value as LocaleCode)}
                    aria-label="Language"
                    className="w-full bg-transparent text-xs font-medium outline-none"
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
                <ThemePickerDropdown theme={theme} onChange={setTheme} t={t} />
              </div>

              {/* Extra Actions: Regenerate & MCP History */}
              <div className="flex flex-wrap items-center gap-2">
                {synthesis && !isSynthesizing && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileControlsOpen(false);
                      void handleSynthesize(false, true);
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{locale === "zh-CN" ? "重新生成" : "Regenerate"}</span>
                  </button>
                )}
                {inTauri && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileControlsOpen(false);
                      setMcpHistoryOpen(true);
                    }}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-3 py-2 text-xs font-medium text-[var(--text-primary)]"
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>{t.mcpOutputsButton}</span>
                    {mcpHistoryCount > 0 && (
                      <span
                        className="rounded-full px-1.5 py-0.5 font-mono text-[10px]"
                        style={{
                          backgroundColor: "var(--badge-bg)",
                          color: "var(--badge-text)",
                        }}
                      >
                        {mcpHistoryCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Collapsible Player & Quick Export Bottom Sheet (< md) */}
      {mobilePlayerExpanded && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t.mobilePlayerSheetTitle}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobilePlayerExpanded(false);
          }}
        >
          <div
            className="animate-sheet-up safe-bottom flex w-full flex-col overflow-hidden rounded-t-2xl border-t shadow-2xl"
            style={{
              backgroundColor: "var(--bg-panel)",
              borderColor: "var(--border-ctrl)",
              color: "var(--text-primary)",
            }}
          >
            <div className="flex shrink-0 justify-center pb-1 pt-2.5">
              <div className="h-1 w-10 rounded-full bg-[var(--border-ctrl)]" />
            </div>
            <div
              className="flex items-center justify-between border-b px-4 py-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="truncate text-sm font-semibold">
                {t.mobilePlayerSheetTitle}
              </span>
              <button
                type="button"
                onClick={() => setMobilePlayerExpanded(false)}
                aria-label={t.mobileCollapsePlayer}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 px-4 py-4">
              {/* Touch-Friendly Waveform Scrubber */}
              <div className="space-y-1.5">
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="Audio timeline"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(totalDuration)}
                  aria-valuenow={Math.round(displayTime)}
                  onClick={(e) => {
                    if (totalDuration <= 0) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(
                      0,
                      Math.min(1, (e.clientX - rect.left) / rect.width)
                    );
                    handleSeek(ratio * totalDuration);
                  }}
                  className="relative flex h-10 touch-none select-none items-end gap-[3px]"
                >
                  {WAVEFORM_BARS.map((height, idx) => {
                    const barRatio = (idx + 0.5) / WAVEFORM_BARS.length;
                    const played = barRatio <= displayRatio;
                    return (
                      <div
                        key={idx}
                        style={{
                          height: `${Math.max(22, height)}%`,
                          backgroundColor: played
                            ? "var(--wave-played)"
                            : "var(--wave-idle)",
                        }}
                        className="flex-1 rounded-full"
                      />
                    );
                  })}
                  {totalDuration > 0 && (
                    <div
                      className="pointer-events-none absolute bottom-0 top-0 w-[2px] -translate-x-1/2 rounded-full"
                      style={{
                        left: `${Math.max(0, Math.min(100, displayRatio * 100))}%`,
                        backgroundColor: "var(--accent-dot)",
                      }}
                    />
                  )}
                </div>
                <div className="flex items-center justify-between font-mono text-xs text-[var(--text-muted)]">
                  <span>{formatClock(displayTime)}</span>
                  {synthesis && synthesis.summary.cues.length > 0 && (
                    <span>
                      {activeCueIndex >= 0 ? activeCueIndex + 1 : 0} /{" "}
                      {synthesis.summary.cues.length}
                    </span>
                  )}
                  <span>{formatClock(totalDuration)}</span>
                </div>
              </div>

              {/* Large Touch Transport Controls */}
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => handleStepSentence(-1)}
                  disabled={!synthesis || synthesis.summary.cues.length === 0}
                  aria-label={t.prevSentence}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-secondary)] disabled:opacity-40"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  disabled={isSynthesizing}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-70"
                  style={{
                    backgroundColor: "var(--play-bg)",
                    color: "var(--play-text)",
                  }}
                >
                  {isSynthesizing ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-5 w-5" />
                  ) : (
                    <Play className="ml-0.5 h-5 w-5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleStepSentence(1)}
                  disabled={!synthesis || synthesis.summary.cues.length === 0}
                  aria-label={t.nextSentence}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-secondary)] disabled:opacity-40"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPlaybackSpeedIdx((i) => (i + 1) % SPEEDS.length)
                  }
                  className={`h-11 min-w-[56px] font-mono font-semibold ${controlCls}`}
                >
                  {SPEEDS[playbackSpeedIdx]}x
                </button>
              </div>

              {/* Quick Export Actions */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobilePlayerExpanded(false);
                    handleExportFormat("mp3");
                  }}
                  className={`min-h-[44px] font-medium ${controlCls}`}
                >
                  {t.exportMp3}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobilePlayerExpanded(false);
                    handleExportFormat("srt");
                  }}
                  className={`min-h-[44px] font-medium ${controlCls}`}
                >
                  {t.exportSrt}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobilePlayerExpanded(false);
                    void handleExportWebBundle();
                  }}
                  disabled={!synthesis}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--nav-active-bg)] px-2.5 py-2 text-xs font-semibold text-[var(--nav-active-text)] disabled:opacity-50"
                >
                  <FolderDown className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t.exportWebBundle}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal with Side Navigation */}
      <SettingsModal
        open={settingsOpen}
        initialSection={settingsInitialSection}
        onClose={() => {
          setSettingsOpen(false);
          setSettingsInitialSection("general");
        }}
        onOpenRecordMyVoice={() => setRecordMyVoiceOpen(true)}
        isDark={isDark}
        t={t}
        locale={locale}
        onChangeLocale={setLocale}
        theme={theme}
        onChangeTheme={setTheme}
        defaultExportDir={defaultExportDir}
        onChangeDefaultExportDir={setDefaultExportDir}
        customMcpBinaryPath={customMcpBinaryPath}
        onChangeCustomMcpBinaryPath={setCustomMcpBinaryPath}
        appVersion={appVersion}
        updateInfo={updateInfo}
        checkingUpdate={checkingUpdate}
        installingUpdate={installingUpdate}
        updateProgress={updateProgress}
        updateError={updateError}
        onCheckUpdate={() => void handleManualUpdateCheck()}
        onInstallUpdate={() => void handleInstallUpdate()}
        controlCls={controlCls}
        inTauri={inTauri}
        voices={allVoices}
        myVoices={myVoiceInfos}
        favoriteVoices={favoriteVoices}
        favoriteVoiceIds={favoriteVoiceSet}
        onToggleFavoriteVoice={toggleFavoriteVoice}
        voiceAliases={voiceAliases}
        onPreviewVoice={(v) => void handlePreviewVoice(v)}
        loadingPreviewVoice={loadingPreviewVoice}
        playingPreviewVoice={playingPreviewVoice}
        quickReadSettings={quickReadSettings}
        quickReadPermissions={quickReadPermissions}
        onChangeQuickReadSettings={(next) =>
          void handleUpdateQuickReadSettings(next)
        }
        onRefreshQuickReadPermissions={() =>
          handleRefreshQuickReadPermissions()
        }
        onRequestQuickReadPermission={() =>
          handleRequestQuickReadPermission()
        }
        onAudioCacheCleared={() => {
          docSynthesisCacheRef.current.clear();
        }}
        cloudVoicesCount={cloudVoices.length}
        onCloudConfigChanged={() => {
          void refreshCloudVoices();
          docSynthesisCacheRef.current.clear();
        }}
        s3StorageReady={s3Ready}
        onS3ConfigChanged={() => {
          void refreshS3StorageConfig();
        }}
      />

      {/* Record My Voice Modal */}
      <RecordMyVoiceModal
        open={recordMyVoiceOpen}
        onClose={() => setRecordMyVoiceOpen(false)}
        locale={locale}
        localVoices={localVoices}
        onVoicesChanged={refreshLocalVoices}
        onSelectVoice={(voiceId) => handleSelectVoice(voiceId)}
        onOpenLocalSettings={() => {
          setSettingsInitialSection("localvoice");
          setSettingsOpen(true);
        }}
      />

      {/* Recent MCP Outputs Slide-Over Drawer */}
      <McpHistoryDrawer
        open={mcpHistoryOpen}
        onClose={() => setMcpHistoryOpen(false)}
        onOpenSettings={() => setSettingsOpen(true)}
        onEntriesCountChange={setMcpHistoryCount}
        t={t}
        isDark={isDark}
      />

      {/* Help & Usage Limits Modal */}
      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        locale={locale}
      />

      {/* Full-Window Drag & Drop Import Overlay */}
      {isDragOver && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-teal-400/70 bg-[#0B141E]/95 px-10 py-8 text-center shadow-[0_0_50px_rgba(45,212,191,0.22)]">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-500/15 text-teal-300 ring-1 ring-teal-400/40">
              <FileUp className="h-6 w-6" />
            </div>
            <div className="text-sm font-semibold text-slate-100">
              {t.dropOverlayTitle}
            </div>
            <div className="text-xs text-slate-400">
              {t.dropOverlaySubtitle}
            </div>
          </div>
        </div>
      )}

      {/* Top-Right Auto-Updater Toast */}
      {updateInfo && !updateToastDismissed && (
        <div
          className={`fixed right-4 top-14 z-50 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border p-4 shadow-xl ${
            isDark
              ? "border-teal-500/30 bg-[#0D1622]/95 text-slate-100 backdrop-blur-xl"
              : "border-teal-200 bg-white text-slate-900"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div
                className={`text-xs font-semibold ${
                  isDark ? "text-teal-300" : "text-teal-800"
                }`}
              >
                {t.updateAvailable}: v{updateInfo.version}
              </div>
              {updateInfo.body && (
                <p className="mt-1 line-clamp-3 break-words text-[11px] leading-4 text-slate-400 [overflow-wrap:anywhere]">
                  {updateInfo.body}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={installingUpdate}
              onClick={() => setUpdateToastDismissed(true)}
              className="shrink-0 text-slate-500 hover:text-slate-300 disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {installingUpdate && (
            <div className="mt-2.5">
              <div
                className={`h-1.5 w-full overflow-hidden rounded-full ${
                  isDark ? "bg-slate-800" : "bg-slate-200"
                }`}
              >
                <div
                  className={`h-full rounded-full bg-teal-400 transition-all duration-200 ${
                    updateProgress?.percent === undefined ? "animate-pulse" : ""
                  }`}
                  style={{
                    width: `${
                      updateProgress?.phase === "installing"
                        ? 100
                        : (updateProgress?.percent ?? 30)
                    }%`,
                  }}
                />
              </div>
            </div>
          )}
          {updateError && (
            <p className="mt-2 break-words text-[11px] leading-4 text-rose-400 [overflow-wrap:anywhere]">
              {t.updateFailed}: {updateError}
            </p>
          )}
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={installingUpdate}
              onClick={() => setUpdateToastDismissed(true)}
              className="rounded-lg px-2.5 py-1 text-xs text-slate-400 hover:bg-slate-800/60 disabled:opacity-40"
            >
              {t.dismiss}
            </button>
            <button
              type="button"
              disabled={installingUpdate}
              onClick={() => void handleInstallUpdate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:cursor-wait disabled:opacity-75"
            >
              {installingUpdate && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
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
          </div>
        </div>
      )}

      {/* Export-Complete Toast with Reveal & Buy Me a Coffee */}
      {exportToast && (
        <div
          className={`fixed bottom-20 right-4 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-xl border p-4 shadow-xl ${
            isDark
              ? "border-slate-700/80 bg-[#0D1622]/95 text-slate-100 backdrop-blur-xl"
              : "border-slate-200 bg-white text-slate-900"
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="break-words text-xs font-semibold">
                {t.exportCompleteTitle} ({exportToast.label})
              </div>
              <p className="mt-0.5 break-words text-[11px] text-slate-400">
                {t.exportCompleteBody}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setExportToast(null)}
              className="shrink-0 text-slate-500 hover:text-slate-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {exportToast.revealPath && inTauri && (
            <button
              type="button"
              onClick={() =>
                void revealInFileManagerBridge(exportToast.revealPath!)
              }
              className={`mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                isDark
                  ? "bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/40 hover:bg-teal-500/30"
                  : "bg-teal-700 text-white hover:bg-teal-800"
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="truncate">{t.revealInFolderBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void openExternalUrl(BUY_ME_A_COFFEE_URL)}
            className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#FFDD00] px-3 py-1.5 text-xs font-semibold text-slate-950 hover:brightness-95"
          >
            <Coffee className="h-3.5 w-3.5" />
            <span>{t.supportProject}</span>
          </button>
        </div>
      )}

      {/* Scenario Studio Modal Window Overlay */}
      {activeScenarioRoute && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm sm:p-5 md:p-7 ${
            closingScenarioModal
              ? "animate-scenario-backdrop-out"
              : "animate-scenario-backdrop-in"
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeScenarioModalSmoothly();
            }
          }}
        >
          <div
            className={`flex h-full w-full max-w-[1380px] flex-col overflow-hidden rounded-2xl border border-[var(--border-ctrl)] bg-[var(--bg-canvas)] shadow-2xl ${
              closingScenarioModal
                ? "animate-scenario-modal-out"
                : "animate-scenario-modal-in"
            }`}
          >
            {activeScenarioRoute.def.kind === "wechat-dialogue" && (
              <WeChatDialogueStudio
                locale={locale}
                t={t}
                isDark={isDark}
                inTauri={inTauri}
                allVoices={allVoices}
                myVoices={myVoiceInfos}
                favoriteVoices={favoriteVoices}
                favoriteVoiceIds={favoriteVoiceSet}
                recentVoices={recentVoices}
                recommendedVoices={recommendedVoices}
                otherVoices={otherVoices}
                voiceAliases={voiceAliases}
                loadingPreviewVoice={loadingPreviewVoice}
                playingPreviewVoice={playingPreviewVoice}
                onPreviewVoice={(v) => void handlePreviewVoice(v)}
                onToggleFavoriteVoice={toggleFavoriteVoice}
                onOpenRecordMyVoice={
                  inTauri ? () => setRecordMyVoiceOpen(true) : undefined
                }
                defaultVoice={selectedVoice}
                defaultRate={rate}
                defaultPitch={pitch}
                defaultExportDir={defaultExportDir || undefined}
                initialProjectId={activeScenarioRoute.projectId}
                onBack={closeScenarioModalSmoothly}
                onSaveAsDocument={handleSaveScenarioAsDocument}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
