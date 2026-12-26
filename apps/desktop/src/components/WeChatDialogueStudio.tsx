import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Film,
  FolderOpen,
  Loader2,
  MessageSquarePlus,
  Palette,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { LocaleCode, TranslationDict } from "../i18n/locales";
import type { SynthesisResponse, VoiceInfo } from "../lib/types";
import {
  compileScenarioProject,
  deleteScenarioProject,
  exportDialogueMp4Bridge,
  getScenarioProject,
  getScenariosDirBridge,
  listScenarioProjects,
  saveScenarioProject,
  type DialogueMp4Frame,
  type ScenarioItem,
  type ScenarioProject,
  type ScenarioProjectSummary,
  type ScenarioVoiceCast,
} from "../lib/scenariosBridge";
import {
  openLocalPathBridge,
  revealInFileManagerBridge,
  saveSingleFileWithDialogBridge,
  synthesizeDocumentBridge,
} from "../lib/ttsBridge";
import {
  encodeDialogueMp4BuiltIn,
  isBuiltInMp4Supported,
} from "../lib/dialogueMp4Encoder";
import { VoicePickerDropdown } from "./VoicePickerDropdown";
import type { VoiceAliasMap } from "../lib/voiceAliases";

export type ChatSkinId =
  | "wechat-dark"
  | "wechat-light"
  | "imessage"
  | "qq-classic"
  | "slack-work"
  | "discord";

interface ChatSkinSpec {
  id: ChatSkinId;
  names: Record<LocaleCode, string>;
  layout: "bubbles" | "thread";
  stageBg: string;
  headerBg: string;
  headerBorder: string;
  headerText: string;
  mutedText: string;
  leftBubbleBg: string;
  leftBubbleText: string;
  leftBubbleBorder: string;
  rightBubbleBg: string;
  rightBubbleText: string;
  composerBg: string;
  composerInputBg: string;
  composerInputText: string;
  bubbleRadius: string;
  swatchLeft: string;
  swatchRight: string;
  accentColor: string;
}

export const CHAT_SKINS: ChatSkinSpec[] = [
  {
    id: "wechat-dark",
    names: {
      en: "WeChat Dark",
      "zh-CN": "微信深色",
      ja: "WeChat ダーク",
      ko: "위챗 다크",
      es: "WeChat Oscuro",
      fr: "WeChat Sombre",
    },
    layout: "bubbles",
    stageBg: "#111111",
    headerBg: "#191919",
    headerBorder: "rgba(255,255,255,0.07)",
    headerText: "#f3f4f6",
    mutedText: "#8e8e93",
    leftBubbleBg: "#2c2c2c",
    leftBubbleText: "#f3f4f6",
    leftBubbleBorder: "rgba(255,255,255,0.05)",
    rightBubbleBg: "#2aae67",
    rightBubbleText: "#051b0e",
    composerBg: "#191919",
    composerInputBg: "#262626",
    composerInputText: "#f3f4f6",
    bubbleRadius: "8px",
    swatchLeft: "#2c2c2c",
    swatchRight: "#2aae67",
    accentColor: "#2aae67",
  },
  {
    id: "wechat-light",
    names: {
      en: "WeChat Light",
      "zh-CN": "微信浅色",
      ja: "WeChat ライト",
      ko: "위챗 라이트",
      es: "WeChat Claro",
      fr: "WeChat Clair",
    },
    layout: "bubbles",
    stageBg: "#ededed",
    headerBg: "#f7f7f7",
    headerBorder: "rgba(0,0,0,0.08)",
    headerText: "#111827",
    mutedText: "#6b7280",
    leftBubbleBg: "#ffffff",
    leftBubbleText: "#111827",
    leftBubbleBorder: "rgba(0,0,0,0.06)",
    rightBubbleBg: "#95ec69",
    rightBubbleText: "#111827",
    composerBg: "#f7f7f7",
    composerInputBg: "#ffffff",
    composerInputText: "#111827",
    bubbleRadius: "8px",
    swatchLeft: "#ffffff",
    swatchRight: "#95ec69",
    accentColor: "#07c160",
  },
  {
    id: "imessage",
    names: {
      en: "iMessage",
      "zh-CN": "iMessage 蓝",
      ja: "iMessage",
      ko: "iMessage",
      es: "iMessage",
      fr: "iMessage",
    },
    layout: "bubbles",
    stageBg: "#000000",
    headerBg: "#121214",
    headerBorder: "rgba(255,255,255,0.09)",
    headerText: "#ffffff",
    mutedText: "#8e8e93",
    leftBubbleBg: "#26262a",
    leftBubbleText: "#ffffff",
    leftBubbleBorder: "transparent",
    rightBubbleBg: "#007aff",
    rightBubbleText: "#ffffff",
    composerBg: "#121214",
    composerInputBg: "#1c1c1e",
    composerInputText: "#ffffff",
    bubbleRadius: "18px",
    swatchLeft: "#26262a",
    swatchRight: "#007aff",
    accentColor: "#007aff",
  },
  {
    id: "qq-classic",
    names: {
      en: "QQ Classic",
      "zh-CN": "QQ 经典蓝",
      ja: "QQ クラシック",
      ko: "QQ 클래식",
      es: "QQ Clásico",
      fr: "QQ Classique",
    },
    layout: "bubbles",
    stageBg: "#eef2f7",
    headerBg: "#ffffff",
    headerBorder: "rgba(15,23,42,0.08)",
    headerText: "#0f172a",
    mutedText: "#64748b",
    leftBubbleBg: "#ffffff",
    leftBubbleText: "#0f172a",
    leftBubbleBorder: "rgba(15,23,42,0.06)",
    rightBubbleBg: "#12b7f5",
    rightBubbleText: "#ffffff",
    composerBg: "#ffffff",
    composerInputBg: "#f1f5f9",
    composerInputText: "#0f172a",
    bubbleRadius: "14px",
    swatchLeft: "#ffffff",
    swatchRight: "#12b7f5",
    accentColor: "#12b7f5",
  },
  {
    id: "slack-work",
    names: {
      en: "Slack Thread",
      "zh-CN": "Slack 职场群",
      ja: "Slack ワーク",
      ko: "Slack 워크",
      es: "Slack Equipo",
      fr: "Slack Équipe",
    },
    layout: "thread",
    stageBg: "#1a1d21",
    headerBg: "#19171d",
    headerBorder: "rgba(255,255,255,0.09)",
    headerText: "#d1d2d3",
    mutedText: "#9b9d9f",
    leftBubbleBg: "rgba(255,255,255,0.03)",
    leftBubbleText: "#d1d2d3",
    leftBubbleBorder: "rgba(255,255,255,0.06)",
    rightBubbleBg: "rgba(54,197,240,0.08)",
    rightBubbleText: "#e8eaed",
    composerBg: "#222529",
    composerInputBg: "#1a1d21",
    composerInputText: "#d1d2d3",
    bubbleRadius: "8px",
    swatchLeft: "#3f0e40",
    swatchRight: "#36c5f0",
    accentColor: "#36c5f0",
  },
  {
    id: "discord",
    names: {
      en: "Discord Voice",
      "zh-CN": "Discord 频道",
      ja: "Discord",
      ko: "Discord",
      es: "Discord",
      fr: "Discord",
    },
    layout: "thread",
    stageBg: "#313338",
    headerBg: "#2b2d31",
    headerBorder: "rgba(0,0,0,0.28)",
    headerText: "#f2f3f5",
    mutedText: "#949ba4",
    leftBubbleBg: "rgba(255,255,255,0.02)",
    leftBubbleText: "#dbdee1",
    leftBubbleBorder: "transparent",
    rightBubbleBg: "rgba(88,101,242,0.12)",
    rightBubbleText: "#f2f3f5",
    composerBg: "#313338",
    composerInputBg: "#383a40",
    composerInputText: "#dbdee1",
    bubbleRadius: "8px",
    swatchLeft: "#313338",
    swatchRight: "#5865f2",
    accentColor: "#5865f2",
  },
];

const AVATAR_COLORS = [
  "#2aae67",
  "#3b82f6",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#14b8a6",
  "#ef4444",
];

const PAUSE_PRESETS = [0, 200, 350, 600, 1000];
const RATE_PRESETS = ["-20%", "-10%", "+0%", "+15%", "+30%"];

function extractSkinFromProfile(exportProfile: string): ChatSkinId {
  if (exportProfile.startsWith("dialogue:")) {
    const raw = exportProfile.slice("dialogue:".length) as ChatSkinId;
    if (CHAT_SKINS.some((s) => s.id === raw)) return raw;
  }
  return "wechat-dark";
}

function renderDialogueFrameCanvas(params: {
  skin: ChatSkinSpec;
  title: string;
  items: {
    name: string;
    initial: string;
    avatarBg: string;
    isRight: boolean;
    text: string;
  }[];
  visibleCount: number;
  activeIdx: number;
}): HTMLCanvasElement {
  const W = 720;
  const H = 1280;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  const { skin, title, items, visibleCount, activeIdx } = params;

  const drawRoundRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ) => {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  };

  const wrapText = (text: string, maxWidth: number): string[] => {
    const lines: string[] = [];
    let current = "";
    for (const ch of text) {
      if (ch === "\n") {
        lines.push(current);
        current = "";
        continue;
      }
      const test = current + ch;
      if (ctx.measureText(test).width > maxWidth && current.length > 0) {
        lines.push(current);
        current = ch;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines.length > 0 ? lines : [""];
  };

  // Stage background
  ctx.fillStyle = skin.stageBg;
  ctx.fillRect(0, 0, W, H);

  // Header bar (status bar + chat title)
  const headerH = 140;
  ctx.fillStyle = skin.headerBg;
  ctx.fillRect(0, 0, W, headerH);

  // Status bar
  ctx.fillStyle = skin.headerText;
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText("9:41", 36, 36);
  ctx.textAlign = "right";
  ctx.globalAlpha = 0.78;
  ctx.fillText("5G  100%", W - 36, 36);
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";

  // Chat title
  ctx.font = '600 30px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillStyle = skin.headerText;
  const displayTitle = skin.layout === "thread" ? `# ${title}` : title;
  ctx.fillText(displayTitle.slice(0, 22), 36, 102);

  // Subtle divider
  ctx.fillStyle = "rgba(128,128,128,0.22)";
  ctx.fillRect(0, headerH - 1, W, 1);

  // Measure visible messages so we can auto-scroll if they exceed viewport height
  const padX = 32;
  const avatarSize = 62;
  const bubbleMaxW = 480;
  const bubblePadX = 24;
  const bubblePadY = 18;
  const lineH = 38;
  const bubbleRadius = parseInt(skin.bubbleRadius, 10) * 1.6 || 14;

  ctx.font = '400 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const visibleItems = items.slice(0, visibleCount);
  const measured = visibleItems.map((it) => {
    const lines = wrapText(it.text, bubbleMaxW - bubblePadX * 2);
    const textW = Math.max(...lines.map((l) => ctx.measureText(l).width), 40);
    const boxW = Math.min(bubbleMaxW, textW + bubblePadX * 2);
    const boxH = lines.length * lineH + bubblePadY * 2;
    const totalH = 26 + boxH + 28; // speaker name + bubble + vertical gap
    return { ...it, lines, boxW, boxH, totalH };
  });

  const footerH = 112;
  const availH = H - headerH - footerH - 48;
  const contentH = measured.reduce((sum, m) => sum + m.totalH, 0);
  const scrollOffset = contentH > availH ? contentH - availH : 0;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, headerH, W, H - headerH - footerH);
  ctx.clip();

  let y = headerH + 34 - scrollOffset;
  measured.forEach((m, idx) => {
    const isRight = skin.layout === "bubbles" && m.isRight;
    const isSpeaking = idx === activeIdx;
    const avatarX = isRight ? W - padX - avatarSize : padX;
    const avatarY = y + 8;

    // Avatar
    ctx.fillStyle = m.avatarBg;
    drawRoundRect(
      avatarX,
      avatarY,
      avatarSize,
      avatarSize,
      skin.id === "imessage" || skin.id === "qq-classic" ? avatarSize / 2 : 14,
    );
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = '700 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(m.initial, avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 1);

    // Speaker name
    ctx.font = '500 21px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillStyle = skin.id === "discord" ? m.avatarBg : skin.mutedText;
    const nameX = isRight ? avatarX - 18 : avatarX + avatarSize + 18;
    ctx.textAlign = isRight ? "right" : "left";
    ctx.textBaseline = "top";
    ctx.fillText(m.name, nameX, y);

    // Bubble box
    const boxX = isRight ? avatarX - 18 - m.boxW : avatarX + avatarSize + 18;
    const boxY = y + 28;
    drawRoundRect(boxX, boxY, m.boxW, m.boxH, bubbleRadius);
    ctx.fillStyle = isRight ? skin.rightBubbleBg : skin.leftBubbleBg;
    ctx.fill();

    if (isSpeaking) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = skin.accentColor;
      ctx.stroke();
    }

    // Bubble text
    ctx.font = '400 26px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    ctx.fillStyle = isRight ? skin.rightBubbleText : skin.leftBubbleText;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    m.lines.forEach((line, li) => {
      ctx.fillText(line, boxX + bubblePadX, boxY + bubblePadY + li * lineH);
    });

    y += m.totalH;
  });

  ctx.restore();

  // Authentic Bottom Chat Input Bar + iOS Home Indicator (anchors the full 9:16 phone frame visually)
  const footerY = H - footerH;
  ctx.fillStyle = skin.composerBg;
  ctx.fillRect(0, footerY, W, footerH);
  ctx.fillStyle = "rgba(128,128,128,0.22)";
  ctx.fillRect(0, footerY, W, 1);

  // Input pill
  const inputX = 32;
  const inputY = footerY + 18;
  const inputW = W - 132;
  const inputH = 54;
  drawRoundRect(inputX, inputY, inputW, inputH, 27);
  ctx.fillStyle = skin.composerInputBg;
  ctx.fill();

  // Send accent button
  const btnX = W - 84;
  const btnY = footerY + 21;
  drawRoundRect(btnX, btnY, 48, 48, 24);
  ctx.fillStyle = skin.accentColor;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("↑", btnX + 24, btnY + 24);

  // Home indicator pill at bottom
  drawRoundRect(W / 2 - 110, H - 20, 220, 8, 4);
  ctx.fillStyle = skin.mutedText;
  ctx.globalAlpha = 0.45;
  ctx.fill();
  ctx.globalAlpha = 1;

  return canvas;
}

let sharedSfxCtx: AudioContext | null = null;

/** Zero-dependency Web Audio chat send / receive subtle sound effects. */
function playChatSfx(kind: "send" | "receive") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedSfxCtx) {
      sharedSfxCtx = new AudioCtx();
    }
    if (sharedSfxCtx.state === "suspended") {
      void sharedSfxCtx.resume();
    }
    const ctx = sharedSfxCtx;
    const now = ctx.currentTime;

    if (kind === "send") {
      // Crisp upward pop/whoosh (WeChat / iMessage style send)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.075);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.13, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.095);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    } else {
      // Soft two-tone incoming chime (receive)
      const notes = [
        { freq: 660, start: 0, dur: 0.075 },
        { freq: 880, start: 0.055, dur: 0.11 },
      ];
      for (const n of notes) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(n.freq, now + n.start);
        gain.gain.setValueAtTime(0.001, now + n.start);
        gain.gain.linearRampToValueAtTime(0.1, now + n.start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + n.start + n.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + n.start);
        osc.stop(now + n.start + n.dur + 0.01);
      }
    }
  } catch {
    // ignore audio autoplay restrictions
  }
}

function createStarterDialogueProject(
  locale: LocaleCode,
  skin: ChatSkinId = "wechat-dark",
): ScenarioProject {
  const isZh = locale === "zh-CN";
  const now = Date.now();
  return {
    id: `chat-${now}`,
    kind: "wechat-dialogue",
    title: isZh ? "新品上线双人访谈" : "Product Launch Chat",
    createdAtMs: now,
    updatedAtMs: now,
    voiceCast: [
      {
        id: "char-a",
        name: isZh ? "林致" : "Alex",
        voice: isZh ? "zh-CN-YunxiNeural" : "en-US-AndrewMultilingualNeural",
        rate: "+0%",
        pitch: "+0Hz",
        color: "#3b82f6",
      },
      {
        id: "char-b",
        name: isZh ? "苏晴" : "Maya",
        voice: isZh ? "zh-CN-XiaoxiaoNeural" : "en-US-AvaMultilingualNeural",
        rate: "+0%",
        pitch: "+0Hz",
        color: "#2aae67",
      },
    ],
    items: [
      {
        id: "msg-1",
        roleId: "char-a",
        label: "left",
        text: isZh
          ? "哈喽苏晴，今天我们来聊聊 VoxFoundry 的多皮肤聊天对话工坊！"
          : "Hey Maya! Ready to test the new multi-skin Chat Dialogue Studio in VoxFoundry?",
        pauseBeforeMs: 0,
      },
      {
        id: "msg-2",
        roleId: "char-b",
        label: "right",
        text: isZh
          ? "太棒了！左边可以直接切换微信、iMessage、QQ、Slack 和 Discord 配色，每条气泡都能单独点播试听。"
          : "Yes! Switching between WeChat, iMessage, QQ, Slack, and Discord themes is instant, and every bubble plays on click.",
        pauseBeforeMs: 350,
      },
      {
        id: "msg-3",
        roleId: "char-a",
        label: "left",
        text: isZh
          ? "而且双击任意气泡改字时，只重跑这一句，其余对话全部命中 SHA-256 缓存。"
          : "And if you double-click any bubble to tweak a line, only that turn re-synthesizes while everything else hits cache.",
        pauseBeforeMs: 350,
      },
      {
        id: "msg-4",
        roleId: "char-b",
        label: "right",
        text: isZh
          ? "完成后还能一键导出整段 MP3 和精准 SRT 字幕，做播客切片和短视频太顺手了！"
          : "Then one click exports the full MP3 and synced SRT captions — super clean for clips and podcasts!",
        pauseBeforeMs: 350,
      },
    ],
    rules: {
      autoDialogueVoices: true,
    },
    exportProfile: `dialogue:${skin}`,
  };
}

interface WeChatDialogueStudioProps {
  locale: LocaleCode;
  t: TranslationDict;
  isDark: boolean;
  inTauri: boolean;
  allVoices: VoiceInfo[];
  myVoices: VoiceInfo[];
  favoriteVoices: VoiceInfo[];
  favoriteVoiceIds: Set<string>;
  recentVoices: VoiceInfo[];
  recommendedVoices: VoiceInfo[];
  otherVoices: VoiceInfo[];
  voiceAliases: VoiceAliasMap;
  loadingPreviewVoice: string | null;
  playingPreviewVoice: string | null;
  onPreviewVoice: (voice: VoiceInfo) => void;
  onToggleFavoriteVoice: (shortName: string) => void;
  onOpenRecordMyVoice?: () => void;
  defaultVoice: string;
  defaultRate: string;
  defaultPitch: string;
  defaultExportDir?: string;
  initialProjectId?: string;
  onBack: () => void;
  onSaveAsDocument: (title: string, markdown: string) => void;
  onWindowDragMouseDown?: (e: React.MouseEvent<HTMLElement>) => void;
}

export const WeChatDialogueStudio: React.FC<WeChatDialogueStudioProps> = ({
  locale,
  t,
  isDark,
  inTauri: _inTauri,
  allVoices,
  myVoices,
  favoriteVoices,
  favoriteVoiceIds,
  recentVoices,
  recommendedVoices,
  otherVoices,
  voiceAliases,
  loadingPreviewVoice,
  playingPreviewVoice,
  onPreviewVoice,
  onToggleFavoriteVoice,
  onOpenRecordMyVoice,
  defaultVoice,
  defaultRate,
  defaultPitch,
  defaultExportDir,
  initialProjectId,
  onBack,
  onSaveAsDocument,
  onWindowDragMouseDown,
}) => {
  const [projects, setProjects] = useState<ScenarioProjectSummary[]>([]);
  const [project, setProject] = useState<ScenarioProject>(() =>
    createStarterDialogueProject(locale),
  );
  const [skinId, setSkinId] = useState<ChatSkinId>("wechat-dark");
  const [activeSpeakerId, setActiveSpeakerId] = useState<string>("char-b");
  const [composerText, setComposerText] = useState("");
  const [defaultPauseMs, setDefaultPauseMs] = useState<number>(350);
  const [autoAudition, setAutoAudition] = useState<boolean>(false);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(true);
  const lastPreviewBlockRef = useRef<number>(-1);

  // Inline bubble editing
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>("");

  // Per-bubble cached audio URLs (keyed by `${item.id}:${voice}:${rate}:${text}`)
  const [bubbleAudioCache, setBubbleAudioCache] = useState<
    Record<string, { url: string; durationSecs: number }>
  >({});
  const [loadingBubbleId, setLoadingBubbleId] = useState<string | null>(null);
  const [playingBubbleId, setPlayingBubbleId] = useState<string | null>(null);
  const bubbleAudioRef = useRef<HTMLAudioElement | null>(null);

  // Full-dialogue synthesis & playback
  const [synthesizingFull, setSynthesizingFull] = useState(false);
  const [fullResult, setFullResult] = useState<SynthesisResponse | null>(null);
  const [fullPlaying, setFullPlaying] = useState(false);
  const [fullTime, setFullTime] = useState(0);
  const fullAudioRef = useRef<HTMLAudioElement | null>(null);

  const [saving, setSaving] = useState(false);
  const [exportingMp4, setExportingMp4] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"edit" | "preview">("edit");
  const [leftPanelTab, setLeftPanelTab] = useState<"settings" | "chats">("settings");
  const [chatSearch, setChatSearch] = useState<string>("");
  const [revealInSync, setRevealInSync] = useState<boolean>(true);
  const [previewLiveEdit, setPreviewLiveEdit] = useState<boolean>(true);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);

  const skin = useMemo(
    () => CHAT_SKINS.find((s) => s.id === skinId) ?? CHAT_SKINS[0],
    [skinId],
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const refreshProjects = useCallback(async () => {
    try {
      const list = await listScenarioProjects("wechat-dialogue");
      setProjects(list);
      return list;
    } catch {
      return [];
    }
  }, []);

  // Load initial project (by initialProjectId, or latest saved, or starter)
  useEffect(() => {
    let mounted = true;
    void (async () => {
      const list = await refreshProjects();
      if (!mounted) return;
      const targetId = initialProjectId ?? list[0]?.id;
      if (targetId) {
        const loaded = await getScenarioProject("wechat-dialogue", targetId);
        if (mounted && loaded) {
          setProject(loaded);
          setSkinId(extractSkinFromProfile(loaded.exportProfile));
          setActiveSpeakerId(
            loaded.voiceCast[loaded.voiceCast.length - 1]?.id ??
              loaded.voiceCast[0]?.id ??
              "",
          );
          return;
        }
      }
      // Save starter project independently under scenarios/wechat-dialogue/
      const starter = createStarterDialogueProject(locale);
      const saved = await saveScenarioProject(starter);
      if (mounted) {
        setProject(saved);
        setSkinId(extractSkinFromProfile(saved.exportProfile));
        setActiveSpeakerId(saved.voiceCast[1]?.id ?? saved.voiceCast[0]?.id ?? "");
        void refreshProjects();
      }
    })();
    return () => {
      mounted = false;
    };
  }, [initialProjectId, locale, refreshProjects]);

  const roleMap = useMemo(
    () => new Map(project.voiceCast.map((r) => [r.id, r])),
    [project.voiceCast],
  );

  const bubbleFingerprint = useCallback(
    (item: ScenarioItem) => {
      const role = item.roleId ? roleMap.get(item.roleId) : undefined;
      const v = item.voice || role?.voice || defaultVoice;
      const r = item.rate || role?.rate || defaultRate;
      return `${item.id}|${v}|${r}|${item.text.trim()}`;
    },
    [roleMap, defaultVoice, defaultRate],
  );

  // 60fps playhead sync while full preview audio is playing so even very short messages always pop up on time
  useEffect(() => {
    if (!fullPlaying) return;
    let rafId = 0;
    const tick = () => {
      const audio = fullAudioRef.current;
      if (audio && !audio.paused) {
        setFullTime(audio.currentTime);
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [fullPlaying]);

  // Map each project item index -> spoken block index (skipping blank items so indices never drift)
  const itemToBlockIdx = useMemo(() => {
    const map = new Map<number, number>();
    let spokenIdx = 0;
    project.items.forEach((it, idx) => {
      if (it.text.trim().length > 0) {
        map.set(idx, spokenIdx);
        spokenIdx += 1;
      }
    });
    return map;
  }, [project.items]);

  // Determine which bubble is currently speaking & how far progressive reveal has reached (monotonic, never flickers during inter-turn pauses)
  const { activeFullBlockIdx, revealedBlockIdx } = useMemo(() => {
    if (!fullResult?.summary.cues?.length) {
      return { activeFullBlockIdx: -1, revealedBlockIdx: -1 };
    }
    const cues = fullResult.summary.cues;
    const blocks = fullResult.summary.blocks;

    // Exact currently speaking cue (for highlight ring)
    const activeCue = fullPlaying
      ? cues.find((c) => fullTime >= c.start && fullTime <= c.end + 0.08)
      : undefined;
    const activeIdx = activeCue
      ? blocks.findIndex((b) => b.id === activeCue.blockId)
      : -1;

    // Monotonic revealed index: last cue whose start <= fullTime + 0.08s (holds steady across pauses!)
    let lastStartedIdx = fullPlaying ? 0 : -1;
    if (fullPlaying) {
      for (const c of cues) {
        if (c.start <= fullTime + 0.08) {
          const bIdx = blocks.findIndex((b) => b.id === c.blockId);
          if (bIdx > lastStartedIdx) lastStartedIdx = bIdx;
        }
      }
    }
    return { activeFullBlockIdx: activeIdx, revealedBlockIdx: lastStartedIdx };
  }, [fullPlaying, fullResult, fullTime]);

  // Trigger subtle send/receive chime & reliable inner-container auto-scroll as each bubble reveals during Preview playback
  useEffect(() => {
    if (viewMode !== "preview" || !fullPlaying) {
      if (!fullPlaying) lastPreviewBlockRef.current = -1;
      return;
    }
    if (revealedBlockIdx >= 0 && revealedBlockIdx !== lastPreviewBlockRef.current) {
      lastPreviewBlockRef.current = revealedBlockIdx;
      if (sfxEnabled) {
        const item = project.items[revealedBlockIdx];
        if (item) {
          const role =
            (item.roleId && roleMap.get(item.roleId)) || project.voiceCast[0];
          const roleIdx = Math.max(
            0,
            project.voiceCast.findIndex((c) => c.id === role?.id),
          );
          const isRight =
            item.label === "right" || (!item.label && roleIdx % 2 === 1);
          playChatSfx(isRight ? "send" : "receive");
        }
      }
      window.requestAnimationFrame(() => {
        const el = previewScrollRef.current;
        if (el) {
          el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        }
      });
    }
  }, [viewMode, fullPlaying, revealedBlockIdx, sfxEnabled, project.items, project.voiceCast, roleMap]);

  // Also auto-scroll preview container when switching into preview or adding a new item
  useEffect(() => {
    if (viewMode !== "preview") return;
    window.requestAnimationFrame(() => {
      const el = previewScrollRef.current;
      if (el) {
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
      }
    });
  }, [viewMode, project.items.length]);

  const handleSelectSkin = (nextSkin: ChatSkinId) => {
    setSkinId(nextSkin);
    setProject((prev) => ({ ...prev, exportProfile: `dialogue:${nextSkin}` }));
  };

  const handleOpenScenariosFolder = async () => {
    try {
      const dir = await getScenariosDirBridge("wechat-dialogue");
      if (dir) {
        await openLocalPathBridge(dir);
      }
    } catch (err) {
      showToast(String(err));
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await saveScenarioProject({
        ...project,
        exportProfile: `dialogue:${skinId}`,
      });
      setProject(saved);
      void refreshProjects();

      const safeName =
        saved.title.trim().replace(/[\\/:*?"<>|]/g, "-") || "dialogue-project";
      const exported = await saveSingleFileWithDialogBridge({
        fileName: `${safeName}.json`,
        text: JSON.stringify(saved, null, 2),
        mime: "application/json;charset=utf-8",
        filterName: "VoxFoundry Scenario Project",
        extensions: ["json"],
      });
      if (exported) {
        showToast(`${t.chatSavedToast}: ${exported.fileName}`);
        if (exported.exportedPath) {
          void revealInFileManagerBridge(exported.exportedPath);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleNewProject = async () => {
    const starter = createStarterDialogueProject(locale, skinId);
    const saved = await saveScenarioProject(starter);
    setProject(saved);
    setFullResult(null);
    setActiveSpeakerId(saved.voiceCast[1]?.id ?? saved.voiceCast[0]?.id ?? "");
    void refreshProjects();
    showToast(t.chatNewProjectCreated);
  };

  const handleOpenProject = async (id: string) => {
    const loaded = await getScenarioProject("wechat-dialogue", id);
    if (!loaded) return;
    setProject(loaded);
    setSkinId(extractSkinFromProfile(loaded.exportProfile));
    setFullResult(null);
    setActiveSpeakerId(
      loaded.voiceCast[loaded.voiceCast.length - 1]?.id ??
        loaded.voiceCast[0]?.id ??
        "",
    );
  };

  const handleDeleteProject = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteScenarioProject("wechat-dialogue", id);
    const remaining = await refreshProjects();
    if (project.id === id) {
      if (remaining[0]) {
        void handleOpenProject(remaining[0].id);
      } else {
        void handleNewProject();
      }
    }
  };

  const playBubble = useCallback(
    async (item: ScenarioItem) => {
      if (!item.text.trim()) return;

      // Stop if clicking currently playing bubble
      if (playingBubbleId === item.id && bubbleAudioRef.current) {
        bubbleAudioRef.current.pause();
        setPlayingBubbleId(null);
        return;
      }

      const fp = bubbleFingerprint(item);
      const cached = bubbleAudioCache[fp];
      const playUrl = (url: string) => {
        if (fullAudioRef.current && !fullAudioRef.current.paused) {
          fullAudioRef.current.pause();
          setFullPlaying(false);
        }
        if (!bubbleAudioRef.current) {
          bubbleAudioRef.current = new Audio();
        }
        const audio = bubbleAudioRef.current;
        audio.src = url;
        audio.onended = () => setPlayingBubbleId(null);
        audio.onerror = () => setPlayingBubbleId(null);
        setPlayingBubbleId(item.id);
        void audio.play().catch(() => setPlayingBubbleId(null));
      };

      if (cached) {
        playUrl(cached.url);
        return;
      }

      const role = item.roleId ? roleMap.get(item.roleId) : undefined;
      const itemVoice = item.voice || role?.voice || defaultVoice;
      const itemRate = item.rate || role?.rate || defaultRate;
      const itemPitch = item.pitch || role?.pitch || defaultPitch;

      setLoadingBubbleId(item.id);
      try {
        const res = await synthesizeDocumentBridge({
          title: `${project.title}-${item.id}`,
          markdown: item.text.trim(),
          defaultVoice: itemVoice,
          defaultRate: itemRate,
          defaultPitch: itemPitch,
        });
        if (res.audioUrl) {
          setBubbleAudioCache((prev) => ({
            ...prev,
            [fp]: { url: res.audioUrl, durationSecs: res.summary.durationSecs },
          }));
          playUrl(res.audioUrl);
        }
      } catch (err) {
        showToast(String(err));
      } finally {
        setLoadingBubbleId(null);
      }
    },
    [
      playingBubbleId,
      bubbleFingerprint,
      bubbleAudioCache,
      roleMap,
      defaultVoice,
      defaultRate,
      defaultPitch,
      project.title,
      showToast,
    ],
  );

  const handleSendBubble = () => {
    const text = composerText.trim();
    if (!text) return;
    const speakerIdx = project.voiceCast.findIndex((c) => c.id === activeSpeakerId);
    const side = speakerIdx % 2 === 1 ? "right" : "left";
    const newItem: ScenarioItem = {
      id: `msg-${Date.now()}`,
      roleId: activeSpeakerId || project.voiceCast[0]?.id || null,
      label: side,
      text,
      pauseBeforeMs: project.items.length === 0 ? 0 : defaultPauseMs,
    };
    setProject((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
    }));
    setComposerText("");
    setFullResult(null);

    if (sfxEnabled) {
      playChatSfx(side === "right" ? "send" : "receive");
    }

    // Auto-alternate speaker for rapid dialogue scripting
    if (project.voiceCast.length === 2) {
      const other = project.voiceCast.find((c) => c.id !== activeSpeakerId);
      if (other) setActiveSpeakerId(other.id);
    }

    window.setTimeout(() => {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 40);

    if (autoAudition) {
      void playBubble(newItem);
    }
  };

  const effectiveDefaultVoice = useMemo(() => {
    const firstCastVoice = project.voiceCast[0]?.voice?.trim();
    if (firstCastVoice) return firstCastVoice;
    if (defaultVoice && !defaultVoice.startsWith("local:")) return defaultVoice;
    return locale === "zh-CN"
      ? "zh-CN-YunxiNeural"
      : "en-US-AndrewMultilingualNeural";
  }, [project.voiceCast, defaultVoice, locale]);

  const handleSynthesizeFull = async () => {
    if (project.items.length === 0) return;
    setSynthesizingFull(true);
    try {
      const compiled = await compileScenarioProject(
        project,
        effectiveDefaultVoice,
        defaultRate,
        defaultPitch,
      );
      const res = await synthesizeDocumentBridge({
        docId: `scenario-${project.id}`,
        title: project.title,
        markdown: compiled.markdown,
        defaultVoice: effectiveDefaultVoice,
        defaultRate,
        defaultPitch,
      });
      setFullResult(res);
      setFullTime(0);
      if (res.audioUrl) {
        if (!fullAudioRef.current) {
          fullAudioRef.current = new Audio();
        }
        const audio = fullAudioRef.current;
        audio.src = res.audioUrl;
        audio.ontimeupdate = () => setFullTime(audio.currentTime);
        audio.onended = () => setFullPlaying(false);
        setFullPlaying(true);
        void audio.play().catch(() => setFullPlaying(false));
      }
    } catch (err) {
      showToast(String(err));
    } finally {
      setSynthesizingFull(false);
    }
  };

  const handleExportMp3 = async () => {
    let res = fullResult;
    if (!res) {
      setSynthesizingFull(true);
      try {
        const compiled = await compileScenarioProject(
          project,
          effectiveDefaultVoice,
          defaultRate,
          defaultPitch,
        );
        res = await synthesizeDocumentBridge({
          docId: `scenario-${project.id}`,
          title: project.title,
          markdown: compiled.markdown,
          defaultVoice: effectiveDefaultVoice,
          defaultRate,
          defaultPitch,
        });
        setFullResult(res);
      } catch (err) {
        showToast(String(err));
        return;
      } finally {
        setSynthesizingFull(false);
      }
    }
    if (!res.audioBase64) return;
    const safeName = project.title.trim().replace(/[\\/:*?"<>|]/g, "-") || "dialogue";
    const saved = await saveSingleFileWithDialogBridge({
      fileName: `${safeName}.mp3`,
      base64: res.audioBase64,
      mime: "audio/mpeg",
      filterName: "MP3 Audio",
      extensions: ["mp3"],
    });
    if (saved) {
      showToast(`${t.chatExported}: ${saved.fileName}`);
      if (saved.exportedPath) void revealInFileManagerBridge(saved.exportedPath);
    }
  };

  const handleExportSrt = async () => {
    if (!fullResult?.summary.srt) {
      showToast(t.chatSynthesizeFirst);
      return;
    }
    const safeName = project.title.trim().replace(/[\\/:*?"<>|]/g, "-") || "dialogue";
    const saved = await saveSingleFileWithDialogBridge({
      fileName: `${safeName}.srt`,
      text: fullResult.summary.srt,
      mime: "text/plain;charset=utf-8",
      filterName: "SRT Subtitles",
      extensions: ["srt"],
    });
    if (saved) {
      showToast(`${t.chatExported}: ${saved.fileName}`);
      if (saved.exportedPath) void revealInFileManagerBridge(saved.exportedPath);
    }
  };

  const handleExportMp4 = async () => {
    if (project.items.length === 0) return;
    setExportingMp4(true);
    try {
      let res = fullResult;
      if (!res) {
        const compiled = await compileScenarioProject(
          project,
          effectiveDefaultVoice,
          defaultRate,
          defaultPitch,
        );
        res = await synthesizeDocumentBridge({
          docId: `scenario-${project.id}`,
          title: project.title,
          markdown: compiled.markdown,
          defaultVoice: effectiveDefaultVoice,
          defaultRate,
          defaultPitch,
        });
        setFullResult(res);
      }

      if (!res?.audioBase64) {
        showToast("No audio available for MP4 export.");
        return;
      }

      const renderItems = project.items.map((item) => {
        const role =
          (item.roleId && roleMap.get(item.roleId)) || project.voiceCast[0];
        const roleIdx = Math.max(
          0,
          project.voiceCast.findIndex((c) => c.id === role?.id),
        );
        const isRight =
          skin.layout === "bubbles" &&
          (item.label === "right" || (!item.label && roleIdx % 2 === 1));
        return {
          name: role?.name || "Speaker",
          initial: (role?.name || "?").slice(0, 1).toUpperCase(),
          avatarBg: role?.color || AVATAR_COLORS[roleIdx % AVATAR_COLORS.length],
          isRight,
          text: item.text.trim(),
        };
      });

      const blocks = res.summary.blocks;
      const cues = res.summary.cues;
      const totalDur = Math.max(res.summary.durationSecs, 1);

      // Compute start time of each bubble from cues so every keyframe holds its exact duration
      const starts = renderItems.map((_, idx) => {
        const blk = blocks[idx];
        const firstCue = blk ? cues.find((c) => c.blockId === blk.id) : undefined;
        return firstCue ? firstCue.start : (idx / renderItems.length) * totalDur;
      });

      const canvasFrames = renderItems.map((_, idx) => {
        const start = idx === 0 ? 0 : starts[idx];
        const end = idx + 1 < starts.length ? starts[idx + 1] : totalDur + 0.4;
        const durationSecs = Math.max(0.2, end - start);
        const canvas = renderDialogueFrameCanvas({
          skin,
          title: project.title,
          items: renderItems,
          visibleCount: idx + 1,
          activeIdx: idx,
        });
        return { canvas, durationSecs };
      });

      const safeName =
        project.title.trim().replace(/[\\/:*?"<>|]/g, "-") || "dialogue";

      // Primary: 100% built-in WebCodecs + mp4-muxer (zero external FFmpeg required!)
      if (isBuiltInMp4Supported()) {
        try {
          const mp4Base64 = await encodeDialogueMp4BuiltIn({
            frames: canvasFrames,
            audioBase64: res.audioBase64,
          });
          const saved = await saveSingleFileWithDialogBridge({
            fileName: `${safeName}.mp4`,
            base64: mp4Base64,
            mime: "video/mp4",
            filterName: "MP4 Video",
            extensions: ["mp4"],
          });
          if (saved) {
            showToast(`${t.chatExported}: ${saved.fileName}`);
            if (saved.exportedPath) {
              void revealInFileManagerBridge(saved.exportedPath);
            }
          }
          return;
        } catch (builtInErr) {
          console.warn("Built-in WebCodecs MP4 failed, falling back to ffmpeg:", builtInErr);
        }
      }

      // Fallback: local ffmpeg if WebCodecs is unavailable on this platform
      const frames: DialogueMp4Frame[] = canvasFrames.map((f) => ({
        pngBase64: f.canvas.toDataURL("image/png"),
        durationSecs: f.durationSecs,
      }));
      const outPath = await exportDialogueMp4Bridge({
        fileName: `${safeName}.mp4`,
        frames,
        audioBase64: res.audioBase64,
        defaultExportDir,
      });
      showToast(`${t.chatExported}: ${safeName}.mp4`);
      void revealInFileManagerBridge(outPath);
    } catch (err) {
      showToast(String(err));
    } finally {
      setExportingMp4(false);
    }
  };

  const handleSaveAsMarkdownDoc = async () => {
    const compiled = await compileScenarioProject(
      project,
      defaultVoice,
      defaultRate,
      defaultPitch,
    );
    onSaveAsDocument(project.title, compiled.markdown);
  };

  const handleCopyTranscript = async () => {
    const lines = project.items
      .filter((it) => it.text.trim())
      .map((it) => {
        const role = it.roleId ? roleMap.get(it.roleId) : undefined;
        return `${role?.name || "Speaker"}: ${it.text.trim()}`;
      });
    await navigator.clipboard.writeText(lines.join("\n"));
    showToast(t.chatCopiedToast);
  };

  const handleShareStandaloneHtml = async () => {
    let res = fullResult;
    if (!res) {
      setSynthesizingFull(true);
      try {
        const compiled = await compileScenarioProject(
          project,
          effectiveDefaultVoice,
          defaultRate,
          defaultPitch,
        );
        res = await synthesizeDocumentBridge({
          docId: `scenario-${project.id}`,
          title: project.title,
          markdown: compiled.markdown,
          defaultVoice: effectiveDefaultVoice,
          defaultRate,
          defaultPitch,
        });
        setFullResult(res);
      } catch (err) {
        showToast(String(err));
        return;
      } finally {
        setSynthesizingFull(false);
      }
    }

    const esc = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const payloadItems = project.items.map((item, idx) => {
      const role =
        (item.roleId && roleMap.get(item.roleId)) || project.voiceCast[0];
      const roleIdx = Math.max(
        0,
        project.voiceCast.findIndex((c) => c.id === role?.id),
      );
      const isRight =
        skin.layout === "bubbles" &&
        (item.label === "right" || (!item.label && roleIdx % 2 === 1));
      const block = res?.summary.blocks[idx];
      const cues = (res?.summary.cues ?? []).filter(
        (c) => block && c.blockId === block.id,
      );
      const start = cues.length ? cues[0].start : idx * 2.5;
      const end = cues.length ? cues[cues.length - 1].end : start + 2.4;
      return {
        name: role?.name || "Speaker",
        initial: (role?.name || "?").slice(0, 1).toUpperCase(),
        avatarBg: role?.color || AVATAR_COLORS[roleIdx % AVATAR_COLORS.length],
        isRight,
        text: item.text.trim(),
        start,
        end,
      };
    });

    const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${esc(project.title)} · VoxFoundry</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#090a0d;color:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Inter,sans-serif}
  .frame{width:100%;max-width:${skin.layout === "thread" ? "640px" : "420px"};height:min(760px,88vh);min-height:540px;border-radius:28px;overflow:hidden;border:1px solid rgba(255,255,255,.14);box-shadow:0 24px 60px rgba(0,0,0,.55);background:${skin.stageBg};display:flex;flex-direction:column}
  .status{padding:10px 22px 4px;background:${skin.headerBg};color:${skin.headerText};font-size:11px;font-weight:600;display:flex;align-items:center;justify-content:space-between}
  .hdr{padding:14px 18px;background:${skin.headerBg};border-bottom:1px solid ${skin.headerBorder};color:${skin.headerText};font-size:14px;font-weight:600;display:flex;align-items:center;justify-content:space-between}
  .msgs{flex:1;overflow-y:auto;padding:18px;display:flex;flex-direction:column;gap:14px}
  .row{display:flex;gap:10px;align-items:flex-start;transition:opacity .25s,transform .25s}
  .row.right{flex-direction:row-reverse}
  .av{width:34px;height:34px;border-radius:${skin.id === "imessage" || skin.id === "qq-classic" ? "999px" : "8px"};display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:700;flex-shrink:0}
  .col{display:flex;flex-direction:column;max-width:78%}
  .row.right .col{align-items:flex-end}
  .name{font-size:11px;color:${skin.mutedText};margin-bottom:4px;padding:0 2px}
  .bub{padding:10px 14px;font-size:14px;line-height:1.55;border-radius:${skin.bubbleRadius};background:${skin.leftBubbleBg};color:${skin.leftBubbleText};border:1px solid ${skin.leftBubbleBorder};transition:box-shadow .2s,transform .2s;cursor:pointer}
  .row.right .bub{background:${skin.rightBubbleBg};color:${skin.rightBubbleText};border-color:transparent}
  .row.active .bub{box-shadow:0 0 0 2px ${skin.accentColor};transform:scale(1.01)}
  .bar{padding:12px 16px;background:${skin.headerBg};border-top:1px solid ${skin.headerBorder};display:flex;align-items:center;gap:12px}
  .play{width:36px;height:36px;border-radius:999px;border:none;background:${skin.accentColor};color:#fff;font-size:14px;cursor:pointer;flex-shrink:0}
  input[type=range]{flex:1;accent-color:${skin.accentColor}}
  .time{font-size:11px;font-family:monospace;color:${skin.mutedText}}
</style>
</head>
<body>
<div class="frame">
  ${skin.layout === "bubbles" ? `<div class="status"><span>9:41</span><span style="opacity:.7">5G · 100%</span></div>` : ""}
  <div class="hdr"><span>${esc(skin.layout === "thread" ? `# ${project.title}` : project.title)}</span><span style="font-size:11px;opacity:.6">VoxFoundry</span></div>
  <div class="msgs" id="msgs"></div>
  <div class="bar">
    <button class="play" id="playBtn">▶</button>
    <input type="range" id="seek" min="0" max="100" step="0.05" value="0" />
    <span class="time" id="time">0.0s</span>
  </div>
</div>
<audio id="audio" src="data:audio/mpeg;base64,${res?.audioBase64 || ""}"></audio>
<script>
const ITEMS = ${JSON.stringify(payloadItems)};
const msgs = document.getElementById("msgs");
const audio = document.getElementById("audio");
const playBtn = document.getElementById("playBtn");
const seek = document.getElementById("seek");
const timeEl = document.getElementById("time");
ITEMS.forEach((it, idx) => {
  const row = document.createElement("div");
  row.className = "row" + (it.isRight ? " right" : "");
  row.dataset.idx = idx;
  row.innerHTML = '<div class="av" style="background:'+it.avatarBg+'">'+it.initial+'</div><div class="col"><div class="name"></div><div class="bub"></div></div>';
  row.querySelector(".name").textContent = it.name;
  row.querySelector(".bub").textContent = it.text;
  row.querySelector(".bub").onclick = () => { audio.currentTime = it.start; audio.play(); };
  msgs.appendChild(row);
});
audio.onloadedmetadata = () => { seek.max = audio.duration || 1; };
audio.ontimeupdate = () => {
  const t = audio.currentTime;
  seek.value = t;
  timeEl.textContent = t.toFixed(1) + "s";
  let active = -1;
  ITEMS.forEach((it, i) => { if (t >= it.start && t <= it.end + 0.1) active = i; });
  document.querySelectorAll(".row").forEach((el, i) => {
    el.classList.toggle("active", i === active);
    if (i === active) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });
};
audio.onplay = () => { playBtn.textContent = "❚❚"; };
audio.onpause = () => { playBtn.textContent = "▶"; };
playBtn.onclick = () => audio.paused ? audio.play() : audio.pause();
seek.oninput = () => { audio.currentTime = Number(seek.value); };
</script>
</body>
</html>`;

    const safeName =
      project.title.trim().replace(/[\\/:*?"<>|]/g, "-") || "dialogue-share";
    const saved = await saveSingleFileWithDialogBridge({
      fileName: `${safeName}.html`,
      text: html,
      mime: "text/html;charset=utf-8",
      filterName: "Standalone HTML",
      extensions: ["html"],
    });
    if (saved) {
      showToast(`${t.chatExported}: ${saved.fileName}`);
      if (saved.exportedPath) void revealInFileManagerBridge(saved.exportedPath);
    }
  };

  const updateCharacter = (id: string, patch: Partial<ScenarioVoiceCast>) => {
    setProject((prev) => ({
      ...prev,
      voiceCast: prev.voiceCast.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
    setFullResult(null);
  };

  const addCharacter = () => {
    const idx = project.voiceCast.length;
    const newChar: ScenarioVoiceCast = {
      id: `char-${Date.now()}`,
      name: locale === "zh-CN" ? `角色 ${idx + 1}` : `Speaker ${idx + 1}`,
      voice: defaultVoice,
      rate: "+0%",
      pitch: "+0Hz",
      color: AVATAR_COLORS[idx % AVATAR_COLORS.length],
    };
    setProject((prev) => ({
      ...prev,
      voiceCast: [...prev.voiceCast, newChar],
    }));
    setActiveSpeakerId(newChar.id);
  };

  const removeCharacter = (id: string) => {
    if (project.voiceCast.length <= 1) return;
    const nextCast = project.voiceCast.filter((c) => c.id !== id);
    const fallbackId = nextCast[0].id;
    setProject((prev) => ({
      ...prev,
      voiceCast: nextCast,
      items: prev.items.map((it) =>
        it.roleId === id ? { ...it, roleId: fallbackId } : it,
      ),
    }));
    if (activeSpeakerId === id) setActiveSpeakerId(fallbackId);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= project.items.length) return;
    const next = [...project.items];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setProject((prev) => ({ ...prev, items: next }));
    setFullResult(null);
  };

  const cycleItemPause = (idx: number) => {
    const current = project.items[idx].pauseBeforeMs;
    const nextIdx = (PAUSE_PRESETS.indexOf(current) + 1) % PAUSE_PRESETS.length;
    const nextPause = PAUSE_PRESETS[nextIdx];
    setProject((prev) => ({
      ...prev,
      items: prev.items.map((it, i) =>
        i === idx ? { ...it, pauseBeforeMs: nextPause } : it,
      ),
    }));
    setFullResult(null);
  };

  const toggleItemSide = (idx: number) => {
    setProject((prev) => ({
      ...prev,
      items: prev.items.map((it, i) =>
        i === idx
          ? { ...it, label: it.label === "right" ? "left" : "right" }
          : it,
      ),
    }));
  };

  const commitInlineEdit = () => {
    if (!editingItemId) return;
    const trimmed = editingText.trim();
    if (trimmed) {
      setProject((prev) => ({
        ...prev,
        items: prev.items.map((it) =>
          it.id === editingItemId ? { ...it, text: trimmed } : it,
        ),
      }));
      setFullResult(null);
    }
    setEditingItemId(null);
    setEditingText("");
  };

  const deleteItem = (id: string) => {
    setProject((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== id),
    }));
    setFullResult(null);
  };

  // Cleanup audio on unmount & Esc to close modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !editingItemId) {
        onBack();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      bubbleAudioRef.current?.pause();
      fullAudioRef.current?.pause();
    };
  }, [editingItemId, onBack]);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Modal Top Studio Bar (no-wrap single row) */}
      <header
        onMouseDown={onWindowDragMouseDown}
        className="flex shrink-0 select-none items-center justify-between gap-2 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-4 py-2.5 no-scrollbar"
      >
        <div className="flex shrink-0 items-center gap-2.5" data-no-drag>
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
            style={{
              backgroundColor: "var(--badge-bg)",
              color: skin.accentColor,
            }}
          >
            <Sparkles className="h-3 w-3" />
            {t.chatStudioBadge}
          </span>

          <input
            type="text"
            value={project.title}
            onChange={(e) =>
              setProject((prev) => ({ ...prev, title: e.target.value }))
            }
            aria-label={t.chatProjectTitle}
            className="w-44 rounded-md bg-transparent px-1.5 py-1 text-sm font-semibold text-[var(--text-primary)] outline-none focus:bg-[var(--bg-ctrl)] lg:w-56"
          />

          {/* Edit vs Final Preview Segmented Switcher */}
          <div className="inline-flex items-center rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("edit")}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition"
              style={{
                backgroundColor:
                  viewMode === "edit" ? "var(--nav-active-bg)" : undefined,
                color:
                  viewMode === "edit"
                    ? "var(--nav-active-text)"
                    : "var(--text-muted)",
              }}
            >
              <Pencil className="h-3 w-3" />
              {t.chatModeEdit}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("preview")}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition"
              style={{
                backgroundColor:
                  viewMode === "preview" ? "var(--cta-bg)" : undefined,
                color:
                  viewMode === "preview"
                    ? "var(--cta-text)"
                    : "var(--text-muted)",
              }}
            >
              <Eye className="h-3 w-3" />
              {t.chatModePreview}
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5" data-no-drag>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] transition hover:border-[var(--border-focus)] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{t.chatSaveProject}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyTranscript()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{t.chatCopyTranscript}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShareStandaloneHtml()}
            disabled={synthesizingFull || project.items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] transition hover:border-[var(--border-focus)] disabled:opacity-50"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>{t.chatShareHtml}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportMp4()}
            disabled={exportingMp4 || synthesizingFull || project.items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--text-primary)] transition hover:border-[var(--border-focus)] disabled:opacity-50"
          >
            {exportingMp4 ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Film className="h-3.5 w-3.5" />
            )}
            <span>{locale === "zh-CN" ? "导出 MP4" : "Export MP4"}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportMp3()}
            disabled={synthesizingFull || project.items.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition hover:opacity-90 disabled:opacity-50"
            style={{
              backgroundColor: "var(--cta-bg)",
              color: "var(--cta-text)",
            }}
          >
            {synthesizingFull ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>{t.chatExportMp3}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportSrt()}
            title="Export SRT"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>SRT</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveAsMarkdownDoc()}
            title={t.chatSaveAsDoc}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2 py-1.5 text-xs font-medium whitespace-nowrap text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>{t.chatSaveAsDoc}</span>
          </button>

          <button
            type="button"
            onClick={onBack}
            title={t.chatBackToScenarios}
            className="ml-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-ctrl)] text-[var(--text-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Floating Center Pill Toast Bubble (never shifts top bar buttons) */}
      {toast && (
        <div className="pointer-events-none absolute top-14 left-1/2 z-30 -translate-x-1/2 animate-sheet-up">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-[#0d1814]/90 px-4 py-1.5 text-xs font-medium text-emerald-300 shadow-xl backdrop-blur-md">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>{toast}</span>
          </div>
        </div>
      )}

      {/* Horizontal Dialogue Project Tabs Bar (above Edit & Preview workspace) */}
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 no-scrollbar">
        {projects.map((p) => {
          const active = p.id === project.id;
          return (
            <div
              key={p.id}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              onClick={() => void handleOpenProject(p.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  void handleOpenProject(p.id);
                }
              }}
              className="group inline-flex max-w-[220px] shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition"
              style={{
                backgroundColor: active ? "var(--nav-active-bg)" : "transparent",
                borderColor: active ? "var(--border-focus)" : "transparent",
                color: active ? "var(--nav-active-text)" : "var(--text-muted)",
              }}
            >
              <span className="truncate">{active ? project.title : p.title}</span>
              <button
                type="button"
                onClick={(e) => void handleDeleteProject(p.id, e)}
                title="Delete project"
                className="rounded p-0.5 opacity-0 transition hover:bg-white/10 hover:text-rose-400 group-hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => void handleNewProject()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-[var(--border-ctrl)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <Plus className="h-3 w-3" />
          <span>{t.chatNewBtn}</span>
        </button>

        <button
          type="button"
          onClick={() => void handleOpenScenariosFolder()}
          title={locale === "zh-CN" ? "在访达/资源管理器中打开工程目录" : "Open projects folder"}
          className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-ctrl)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-focus)] hover:text-[var(--text-primary)]"
        >
          <FolderOpen className="h-3 w-3" />
          <span>{locale === "zh-CN" ? "打开工程目录" : "Open Folder"}</span>
        </button>
      </div>

      {/* Final Effect Preview Mode (Clean Phone / Desktop Audience Stage with Live WYSIWYG Editing) */}
      {viewMode === "preview" ? (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-between overflow-y-auto bg-[var(--bg-canvas)] px-4 py-4">
          {/* Preview Controls Header */}
          <div className="flex w-full max-w-2xl flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--text-muted)]">{t.chatPreviewHint}</p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={previewLiveEdit}
                  onChange={(e) => setPreviewLiveEdit(e.target.checked)}
                  className="rounded"
                />
                {locale === "zh-CN" ? "预览内即时编辑" : "Live edit in preview"}
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={revealInSync}
                  onChange={(e) => setRevealInSync(e.target.checked)}
                  className="rounded"
                />
                {t.chatPreviewRevealMode}
              </label>
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-[var(--bg-ctrl)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                  {skin.names[locale]}
                </span>
                {CHAT_SKINS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSkin(s.id)}
                    title={s.names[locale]}
                    className="h-4 w-4 rounded-full border transition hover:scale-110"
                    style={{
                      backgroundColor: s.swatchRight,
                      borderColor:
                        s.id === skinId ? "#ffffff" : "rgba(255,255,255,0.25)",
                      boxShadow:
                        s.id === skinId ? `0 0 0 2px ${s.accentColor}` : undefined,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Realistic Phone / Thread Preview Device Frame */}
          <div
            className="my-3 flex w-full flex-1 flex-col overflow-hidden rounded-[28px] border shadow-2xl transition-all duration-200"
            style={{
              maxWidth: skin.layout === "thread" ? "660px" : "420px",
              minHeight: "420px",
              maxHeight: "660px",
              backgroundColor: skin.stageBg,
              borderColor: "rgba(255,255,255,0.14)",
            }}
          >
            {/* Status Bar for Mobile Skins */}
            {skin.layout === "bubbles" && (
              <div
                className="flex items-center justify-between px-6 pt-2.5 pb-1 text-[11px] font-semibold"
                style={{ backgroundColor: skin.headerBg, color: skin.headerText }}
              >
                <span>9:41</span>
                <div className="h-3.5 w-16 rounded-full bg-black/40" />
                <span className="opacity-75">5G · 100%</span>
              </div>
            )}

            {/* Clean Chat Header */}
            <div
              className="flex shrink-0 items-center justify-between border-b px-5 py-3"
              style={{
                backgroundColor: skin.headerBg,
                borderColor: skin.headerBorder,
                color: skin.headerText,
              }}
            >
              <span className="truncate text-sm font-semibold">
                {skin.layout === "thread" ? `# ${project.title}` : project.title}
              </span>
              <span className="text-xs tracking-widest opacity-60" style={{ color: skin.mutedText }}>
                ···
              </span>
            </div>

            {/* Audience Messages (Supports Live WYSIWYG Editing when previewLiveEdit is enabled) */}
            <div
              ref={previewScrollRef}
              className="flex-1 space-y-3.5 overflow-y-auto px-4 py-4"
            >
              {project.items.map((item, idx) => {
                const role =
                  (item.roleId && roleMap.get(item.roleId)) ||
                  project.voiceCast[0];
                const roleIdx = Math.max(
                  0,
                  project.voiceCast.findIndex((c) => c.id === role?.id),
                );
                const isRight =
                  skin.layout === "bubbles" &&
                  (item.label === "right" || (!item.label && roleIdx % 2 === 1));
                const avatarBg =
                  role?.color || AVATAR_COLORS[roleIdx % AVATAR_COLORS.length];
                const spokenIdx = itemToBlockIdx.get(idx) ?? idx;
                const isSpeaking =
                  activeFullBlockIdx === spokenIdx || playingBubbleId === item.id;
                const hiddenByReveal =
                  revealInSync &&
                  fullPlaying &&
                  revealedBlockIdx >= 0 &&
                  spokenIdx > revealedBlockIdx;

                if (hiddenByReveal) return null;

                return (
                  <div
                    key={item.id}
                    className={`group flex items-start gap-2.5 transition-all duration-200 ${
                      revealInSync && fullPlaying ? "animate-sheet-up" : ""
                    } ${isRight ? "flex-row-reverse" : "flex-row"}`}
                  >
                    <button
                      type="button"
                      disabled={!previewLiveEdit}
                      onClick={() => previewLiveEdit && toggleItemSide(idx)}
                      title={previewLiveEdit ? t.chatFlipSide : undefined}
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center text-xs font-bold text-white transition ${
                        previewLiveEdit ? "cursor-pointer hover:scale-105" : "cursor-default"
                      }`}
                      style={{
                        backgroundColor: avatarBg,
                        borderRadius:
                          skin.id === "imessage" || skin.id === "qq-classic"
                            ? "9999px"
                            : "8px",
                      }}
                    >
                      {(role?.name || "?").slice(0, 1).toUpperCase()}
                    </button>
                    <div
                      className={`flex max-w-[78%] flex-col ${
                        isRight ? "items-end" : "items-start"
                      }`}
                    >
                      <span
                        className="mb-1 px-1 text-[11px]"
                        style={{
                          color:
                            skin.id === "discord" ? avatarBg : skin.mutedText,
                        }}
                      >
                        {role?.name || "Speaker"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {previewLiveEdit && isRight && (
                          loadingBubbleId === item.id ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px]"
                              style={{ color: skin.accentColor }}
                            >
                              <Loader2 className="h-3 w-3 animate-spin" />
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void playBubble(item)}
                              className="rounded-full p-1 opacity-0 transition hover:bg-white/10 group-hover:opacity-100"
                              style={{ color: skin.mutedText }}
                              title={t.chatAudition}
                            >
                              <Play className="h-3 w-3" />
                            </button>
                          )
                        )}
                        <div
                          onClick={() => {
                            if (previewLiveEdit && editingItemId !== item.id) {
                              setEditingItemId(item.id);
                              setEditingText(item.text);
                            }
                          }}
                          className={`px-3.5 py-2.5 text-sm leading-relaxed transition-all ${
                            previewLiveEdit ? "cursor-text" : ""
                          }`}
                          style={{
                            backgroundColor: isRight
                              ? skin.rightBubbleBg
                              : skin.leftBubbleBg,
                            color: isRight
                              ? skin.rightBubbleText
                              : skin.leftBubbleText,
                            borderRadius: skin.bubbleRadius,
                            border: `1px solid ${
                              isRight ? "transparent" : skin.leftBubbleBorder
                            }`,
                            boxShadow: isSpeaking
                              ? `0 0 0 2px ${skin.accentColor}`
                              : undefined,
                          }}
                        >
                          {previewLiveEdit && editingItemId === item.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitInlineEdit();
                                if (e.key === "Escape") setEditingItemId(null);
                              }}
                              onBlur={commitInlineEdit}
                              className="min-w-[180px] bg-transparent text-sm outline-none"
                              style={{ color: "inherit" }}
                            />
                          ) : (
                            item.text
                          )}
                        </div>
                        {previewLiveEdit && !isRight && (
                          loadingBubbleId === item.id ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px]"
                              style={{ color: skin.accentColor }}
                            >
                              <Loader2 className="h-3 w-3 animate-spin" />
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void playBubble(item)}
                              className="rounded-full p-1 opacity-0 transition hover:bg-white/10 group-hover:opacity-100"
                              style={{ color: skin.mutedText }}
                              title={t.chatAudition}
                            >
                              <Play className="h-3 w-3" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>

            {/* Live WYSIWYG Composer inside Preview Device Frame */}
            {previewLiveEdit && (
              <div
                className="shrink-0 space-y-1.5 border-t px-3 py-2.5"
                style={{
                  backgroundColor: skin.composerBg,
                  borderColor: skin.headerBorder,
                }}
              >
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {project.voiceCast.map((char, idx) => {
                    const active = activeSpeakerId === char.id;
                    const c =
                      char.color || AVATAR_COLORS[idx % AVATAR_COLORS.length];
                    return (
                      <button
                        key={char.id}
                        type="button"
                        onClick={() => setActiveSpeakerId(char.id)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition"
                        style={{
                          backgroundColor: active ? c : "transparent",
                          borderColor: active ? c : skin.headerBorder,
                          color: active ? "#ffffff" : skin.mutedText,
                        }}
                      >
                        {char.name}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSendBubble();
                      } else if (e.key === "Tab" && project.voiceCast.length > 1) {
                        e.preventDefault();
                        const curIdx = project.voiceCast.findIndex(
                          (c) => c.id === activeSpeakerId,
                        );
                        const nextChar =
                          project.voiceCast[(curIdx + 1) % project.voiceCast.length];
                        if (nextChar) setActiveSpeakerId(nextChar.id);
                      }
                    }}
                    placeholder={t.chatComposerPlaceholder}
                    className="flex-1 rounded-full border px-3 py-1.5 text-xs outline-none"
                    style={{
                      backgroundColor: skin.composerInputBg,
                      color: skin.composerInputText,
                      borderColor: skin.headerBorder,
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleSendBubble}
                    disabled={!composerText.trim()}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white transition hover:brightness-110 disabled:opacity-40"
                    style={{ backgroundColor: skin.accentColor }}
                  >
                    <Send className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Preview Playback & Share Bar */}
          <div className="flex w-full max-w-xl items-center gap-3 rounded-2xl border border-[var(--border-ctrl)] bg-[var(--bg-panel)] px-4 py-2.5 shadow-lg">
            <button
              type="button"
              onClick={() => {
                if (fullResult?.audioUrl && fullAudioRef.current) {
                  if (fullAudioRef.current.paused) {
                    setFullPlaying(true);
                    void fullAudioRef.current.play();
                  } else {
                    fullAudioRef.current.pause();
                    setFullPlaying(false);
                  }
                } else {
                  void handleSynthesizeFull();
                }
              }}
              disabled={synthesizingFull || project.items.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
              style={{ backgroundColor: skin.accentColor }}
            >
              {synthesizingFull ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : fullPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>
                {synthesizingFull
                  ? locale === "zh-CN"
                    ? "合成中..."
                    : "Generating..."
                  : fullPlaying
                    ? locale === "zh-CN"
                      ? "暂停"
                      : "Pause"
                    : t.chatPreviewReplay}
              </span>
            </button>

            {fullResult?.audioUrl && (
              <button
                type="button"
                onClick={() => {
                  if (!fullAudioRef.current) return;
                  fullAudioRef.current.currentTime = 0;
                  setFullTime(0);
                  setFullPlaying(true);
                  void fullAudioRef.current.play();
                }}
                className="rounded-lg border border-[var(--border-ctrl)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                title="Replay"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}

            <input
              type="range"
              min={0}
              max={Math.max(fullResult?.summary.durationSecs ?? 1, 0.1)}
              step={0.05}
              value={fullTime}
              disabled={!fullResult?.audioUrl}
              onChange={(e) => {
                const tSec = Number(e.target.value);
                setFullTime(tSec);
                if (fullAudioRef.current) {
                  fullAudioRef.current.currentTime = tSec;
                }
              }}
              className="h-1.5 flex-1 accent-current"
              style={{ color: skin.accentColor }}
            />

            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {fullTime.toFixed(1)}s / {(fullResult?.summary.durationSecs ?? 0).toFixed(1)}s
            </span>
          </div>
        </div>
      ) : (
        /* Main 2-Column Edit Studio Body */
        <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar: 2-Tab Switcher (Skins & Cast / Dedicated Conversation List) */}
        <aside className="hidden w-72 shrink-0 flex-col overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] md:flex">
          {/* Left Panel Tab Switcher */}
          <div className="shrink-0 border-b border-[var(--border-subtle)] p-2.5">
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-ctrl)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setLeftPanelTab("settings")}
                className="flex items-center justify-center gap-1 rounded-md px-2 py-1.5 font-medium transition"
                style={{
                  backgroundColor:
                    leftPanelTab === "settings" ? "var(--nav-active-bg)" : undefined,
                  color:
                    leftPanelTab === "settings"
                      ? "var(--nav-active-text)"
                      : "var(--text-muted)",
                }}
              >
                <Palette className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {locale === "zh-CN" ? "皮肤与角色" : "Skins & Cast"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setLeftPanelTab("chats")}
                className="flex items-center justify-center gap-1 rounded-md px-2 py-1.5 font-medium transition"
                style={{
                  backgroundColor:
                    leftPanelTab === "chats" ? "var(--nav-active-bg)" : undefined,
                  color:
                    leftPanelTab === "chats"
                      ? "var(--nav-active-text)"
                      : "var(--text-muted)",
                }}
              >
                <MessageSquarePlus className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  {locale === "zh-CN" ? "会话列表" : "Chats"}
                </span>
                <span className="font-mono text-[10px] opacity-70">
                  {projects.length}
                </span>
              </button>
            </div>
          </div>

          {leftPanelTab === "chats" ? (
            /* Dedicated WeChat-style Conversation List Panel */
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3">
              <div className="mb-2.5 flex items-center gap-1.5">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="search"
                    value={chatSearch}
                    onChange={(e) => setChatSearch(e.target.value)}
                    placeholder={
                      locale === "zh-CN" ? "搜索对话..." : "Search chats..."
                    }
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-ctrl)] py-1.5 pl-8 pr-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-focus)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleNewProject()}
                  title={t.chatNewBtn}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] text-[var(--text-primary)] transition hover:border-[var(--border-focus)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
                {projects
                  .filter((p) => {
                    const q = chatSearch.trim().toLowerCase();
                    if (!q) return true;
                    return p.title.toLowerCase().includes(q);
                  })
                  .map((p) => {
                    const active = p.id === project.id;
                    const pSkin =
                      CHAT_SKINS.find(
                        (s) => s.id === extractSkinFromProfile(p.exportProfile),
                      ) ?? CHAT_SKINS[0];
                    const updatedStr = p.updatedAtMs
                      ? new Date(p.updatedAtMs).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "";
                    return (
                      <div
                        key={p.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => void handleOpenProject(p.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            void handleOpenProject(p.id);
                          }
                        }}
                        className="group flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 transition"
                        style={{
                          backgroundColor: active
                            ? "var(--nav-active-bg)"
                            : "var(--bg-panel)",
                          borderColor: active
                            ? pSkin.accentColor
                            : "var(--border-subtle)",
                        }}
                      >
                        <div
                          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                          style={{ backgroundColor: pSkin.accentColor }}
                        >
                          {(active ? project.title : p.title)
                            .trim()
                            .slice(0, 1)
                            .toUpperCase() || "C"}
                          <span
                            className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[var(--bg-sidebar)]"
                            style={{ backgroundColor: pSkin.swatchLeft }}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {active ? project.title : p.title}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                              {updatedStr}
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)]">
                            <span className="truncate">
                              {pSkin.names[locale]} · {p.itemCount}{" "}
                              {locale === "zh-CN" ? "条消息" : "msgs"}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => void handleDeleteProject(p.id, e)}
                              className="rounded p-0.5 opacity-0 transition hover:text-rose-400 group-hover:opacity-100"
                              title="Delete"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-4">
          {/* 1. Chat Scene Skins & Colors */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Palette className="h-3.5 w-3.5" />
              {t.chatSkinSection}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {CHAT_SKINS.map((item) => {
                const active = item.id === skinId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSkin(item.id)}
                    className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition"
                    style={{
                      backgroundColor: active
                        ? "var(--nav-active-bg)"
                        : "var(--bg-ctrl)",
                      borderColor: active
                        ? item.accentColor
                        : "var(--border-subtle)",
                      color: active
                        ? "var(--nav-active-text)"
                        : "var(--text-secondary)",
                    }}
                  >
                    <span className="flex shrink-0 items-center -space-x-1">
                      <span
                        className="h-3 w-3 rounded-full border border-black/20"
                        style={{ backgroundColor: item.swatchLeft }}
                      />
                      <span
                        className="h-3 w-3 rounded-full border border-black/20"
                        style={{ backgroundColor: item.swatchRight }}
                      />
                    </span>
                    <span className="truncate">{item.names[locale]}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Character Voice Cast */}
          <section className="mt-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t.chatCastSection}
              </span>
              <button
                type="button"
                onClick={addCharacter}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-text)] transition hover:bg-[var(--bg-hover)]"
              >
                <UserPlus className="h-3 w-3" />
                {t.chatAddRole}
              </button>
            </div>

            <div className="space-y-2">
              {project.voiceCast.map((char, idx) => {
                const active = activeSpeakerId === char.id;
                return (
                  <div
                    key={char.id}
                    className="space-y-2 rounded-xl border p-2.5 transition"
                    style={{
                      backgroundColor: "var(--bg-panel)",
                      borderColor: active
                        ? char.color || "var(--border-focus)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const nextColor =
                            AVATAR_COLORS[
                              (AVATAR_COLORS.indexOf(char.color || "") + 1) %
                                AVATAR_COLORS.length
                            ];
                          updateCharacter(char.id, { color: nextColor });
                        }}
                        title="Switch color"
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                        style={{
                          backgroundColor:
                            char.color || AVATAR_COLORS[idx % AVATAR_COLORS.length],
                        }}
                      >
                        {(char.name || "?").slice(0, 1).toUpperCase()}
                      </button>

                      <input
                        type="text"
                        value={char.name}
                        onChange={(e) =>
                          updateCharacter(char.id, { name: e.target.value })
                        }
                        className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-xs font-semibold text-[var(--text-primary)] outline-none focus:bg-[var(--bg-ctrl)]"
                      />

                      {project.voiceCast.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeCharacter(char.id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-rose-400"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <VoicePickerDropdown
                      voices={allVoices}
                      myVoices={myVoices}
                      onOpenRecordMyVoice={onOpenRecordMyVoice}
                      favoriteVoices={favoriteVoices}
                      favoriteVoiceIds={favoriteVoiceIds}
                      recentVoices={recentVoices}
                      recommendedVoices={recommendedVoices}
                      otherVoices={otherVoices}
                      voiceAliases={voiceAliases}
                      locale={locale}
                      selectedVoice={char.voice}
                      onSelect={(shortName) =>
                        updateCharacter(char.id, { voice: shortName })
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
                      recommendedLabel={t.recommendedGroup}
                      allVoicesLabel={t.allVoicesGroup}
                      searchPlaceholder={t.voiceSearchPlaceholder}
                      isDark={isDark}
                      align="left"
                      fullWidth
                    />

                    <div className="space-y-1">
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {t.rateLabel}
                      </span>
                      <div className="grid grid-cols-5 gap-1">
                        {RATE_PRESETS.map((r) => {
                          const isRateActive = (char.rate || "+0%") === r;
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => updateCharacter(char.id, { rate: r })}
                              className="rounded-md border py-1 font-mono text-[10px] transition"
                              style={{
                                backgroundColor: isRateActive
                                  ? "var(--nav-active-bg)"
                                  : "var(--bg-ctrl)",
                                borderColor: isRateActive
                                  ? "var(--border-focus)"
                                  : "var(--border-subtle)",
                                color: isRateActive
                                  ? "var(--nav-active-text)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              {r}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3. Default Turn Pause */}
          <section className="mt-5 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Clock className="h-3.5 w-3.5" />
              {t.chatPauseSection}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PAUSE_PRESETS.map((ms) => {
                const active = defaultPauseMs === ms;
                return (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => setDefaultPauseMs(ms)}
                    className="rounded-md border px-2 py-1 font-mono text-[11px] transition"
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
                    {ms === 0 ? "0ms" : `${ms}ms`}
                  </button>
                );
              })}
            </div>
          </section>
            </div>
          )}
        </aside>

        {/* Center: Authentic Multi-Skin Chat Stage */}
        <section
          className="flex min-w-0 flex-1 flex-col overflow-hidden transition-colors duration-200"
          style={{ backgroundColor: skin.stageBg }}
        >
          {/* Chat Window Header */}
          <div
            className="flex shrink-0 items-center justify-between gap-2 border-b px-5 py-3"
            style={{
              backgroundColor: skin.headerBg,
              borderColor: skin.headerBorder,
              color: skin.headerText,
            }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate text-sm font-semibold">
                {skin.layout === "thread" ? `# ${project.title}` : project.title}
              </span>
              <span
                className="shrink-0 text-xs"
                style={{ color: skin.mutedText }}
              >
                ({project.voiceCast.length})
              </span>
            </div>

            {/* Mobile/Compact Quick Skin Switcher */}
            <div className="flex items-center gap-1.5">
              {CHAT_SKINS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectSkin(s.id)}
                  title={s.names[locale]}
                  className="h-4 w-4 rounded-full border transition hover:scale-110"
                  style={{
                    backgroundColor: s.swatchRight,
                    borderColor:
                      s.id === skinId ? "#ffffff" : "rgba(255,255,255,0.25)",
                    boxShadow:
                      s.id === skinId ? `0 0 0 2px ${s.accentColor}` : undefined,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Messages Stream */}
          <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-8">
            {project.items.length === 0 ? (
              <div
                className="flex h-full flex-col items-center justify-center text-center text-xs"
                style={{ color: skin.mutedText }}
              >
                <MessageSquarePlus className="mb-2 h-8 w-8 opacity-40" />
                <p>{t.chatEmptyHint}</p>
              </div>
            ) : (
              project.items.map((item, idx) => {
                const role =
                  (item.roleId && roleMap.get(item.roleId)) ||
                  project.voiceCast[0];
                const roleIdx = Math.max(
                  0,
                  project.voiceCast.findIndex((c) => c.id === role?.id),
                );
                const isRight =
                  skin.layout === "bubbles" &&
                  (item.label === "right" ||
                    (!item.label && roleIdx % 2 === 1));
                const fp = bubbleFingerprint(item);
                const cached = bubbleAudioCache[fp];
                const isLoading = loadingBubbleId === item.id;
                const isPlaying =
                  playingBubbleId === item.id || activeFullBlockIdx === idx;
                const avatarBg =
                  role?.color || AVATAR_COLORS[roleIdx % AVATAR_COLORS.length];

                return (
                  <div key={item.id} className="space-y-1">
                    {/* Optional Turn Pause Pill */}
                    {idx > 0 && (
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() => cycleItemPause(idx)}
                          title={t.chatCyclePause}
                          className="rounded-full px-2 py-0.5 font-mono text-[10px] opacity-60 transition hover:opacity-100"
                          style={{ color: skin.mutedText }}
                        >
                          {item.pauseBeforeMs > 0
                            ? `⏱ +${item.pauseBeforeMs}ms`
                            : "+ pause"}
                        </button>
                      </div>
                    )}

                    {/* Thread Layout (Slack / Discord) vs Bubbles Layout (WeChat / iMessage / QQ) */}
                    {skin.layout === "thread" ? (
                      <div
                        className="group flex items-start gap-3 rounded-xl px-3 py-2.5 transition"
                        style={{
                          backgroundColor: isPlaying
                            ? skin.rightBubbleBg
                            : skin.leftBubbleBg,
                          outline: isPlaying
                            ? `1.5px solid ${skin.accentColor}`
                            : undefined,
                        }}
                      >
                        <div
                          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
                          style={{ backgroundColor: avatarBg }}
                        >
                          {(role?.name || "?").slice(0, 1).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className="text-xs font-bold"
                              style={{
                                color:
                                  skin.id === "discord"
                                    ? avatarBg
                                    : skin.headerText,
                              }}
                            >
                              {role?.name || "Speaker"}
                            </span>
                            <span
                              className="font-mono text-[10px]"
                              style={{ color: skin.mutedText }}
                            >
                              {role?.voice}
                            </span>
                          </div>

                          {editingItemId === item.id ? (
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <input
                                type="text"
                                autoFocus
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitInlineEdit();
                                  if (e.key === "Escape") setEditingItemId(null);
                                }}
                                onBlur={commitInlineEdit}
                                className="w-full rounded-md border border-[var(--border-focus)] bg-[var(--bg-ctrl)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] outline-none"
                              />
                            </div>
                          ) : (
                            <p
                              onDoubleClick={() => {
                                setEditingItemId(item.id);
                                setEditingText(item.text);
                              }}
                              className="mt-1 cursor-text text-sm leading-relaxed"
                              style={{ color: skin.leftBubbleText }}
                            >
                              {item.text}
                            </p>
                          )}

                          <div className="mt-2 flex items-center gap-2.5 text-[11px]">
                            <button
                              type="button"
                              onClick={() => void playBubble(item)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium transition hover:brightness-110"
                              style={{
                                backgroundColor: "rgba(255,255,255,0.08)",
                                color: skin.headerText,
                              }}
                            >
                              {isLoading ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : isPlaying ? (
                                <Pause className="h-3 w-3" />
                              ) : (
                                <Play className="h-3 w-3" />
                              )}
                              <span>
                                {cached
                                  ? `${cached.durationSecs.toFixed(1)}s`
                                  : t.chatAudition}
                              </span>
                            </button>

                            {cached && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px]"
                                style={{ color: skin.accentColor }}
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {t.chatCached}
                              </span>
                            )}

                            <div className="ml-auto flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItemId(item.id);
                                  setEditingText(item.text);
                                }}
                                className="rounded p-1 hover:bg-white/10"
                                style={{ color: skin.mutedText }}
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveItem(idx, -1)}
                                className="rounded p-1 hover:bg-white/10"
                                style={{ color: skin.mutedText }}
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveItem(idx, 1)}
                                className="rounded p-1 hover:bg-white/10"
                                style={{ color: skin.mutedText }}
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteItem(item.id)}
                                className="rounded p-1 hover:text-rose-400"
                                style={{ color: skin.mutedText }}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Alternating Left/Right Bubbles (WeChat / iMessage / QQ) */
                      <div
                        className={`group flex items-start gap-2.5 ${
                          isRight ? "flex-row-reverse" : "flex-row"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleItemSide(idx)}
                          title={t.chatFlipSide}
                          className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white shadow-xs transition hover:scale-105"
                          style={{
                            backgroundColor: avatarBg,
                            borderRadius:
                              skin.id === "imessage" || skin.id === "qq-classic"
                                ? "9999px"
                                : "8px",
                          }}
                        >
                          {(role?.name || "?").slice(0, 1).toUpperCase()}
                        </button>

                        <div
                          className={`flex max-w-[78%] flex-col ${
                            isRight ? "items-end" : "items-start"
                          }`}
                        >
                          <span
                            className="mb-1 px-1 text-[11px]"
                            style={{ color: skin.mutedText }}
                          >
                            {role?.name || "Speaker"}
                          </span>

                          <div
                            className="relative px-3.5 py-2.5 shadow-xs transition"
                            style={{
                              backgroundColor: isRight
                                ? skin.rightBubbleBg
                                : skin.leftBubbleBg,
                              color: isRight
                                ? skin.rightBubbleText
                                : skin.leftBubbleText,
                              borderRadius: skin.bubbleRadius,
                              border: `1px solid ${
                                isRight ? "transparent" : skin.leftBubbleBorder
                              }`,
                              outline: isPlaying
                                ? `2px solid ${skin.accentColor}`
                                : undefined,
                              outlineOffset: "2px",
                            }}
                          >
                            {editingItemId === item.id ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") commitInlineEdit();
                                  if (e.key === "Escape") setEditingItemId(null);
                                }}
                                onBlur={commitInlineEdit}
                                className="min-w-[220px] rounded bg-black/15 px-2 py-1 text-sm outline-none"
                                style={{ color: "inherit" }}
                              />
                            ) : (
                              <p
                                onDoubleClick={() => {
                                  setEditingItemId(item.id);
                                  setEditingText(item.text);
                                }}
                                className="cursor-text text-sm leading-relaxed"
                              >
                                {item.text}
                              </p>
                            )}

                            {/* Inline Mini Play (turns into persistent Loading spinner until done) + Cached Status Row */}
                            <div className="mt-2 flex items-center justify-between gap-3 border-t border-black/10 pt-1.5 text-[10px]">
                              <button
                                type="button"
                                disabled={isLoading || synthesizingFull}
                                onClick={() => void playBubble(item)}
                                className="inline-flex items-center gap-1 font-medium opacity-85 transition hover:opacity-100 disabled:opacity-90"
                              >
                                {isLoading || synthesizingFull ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : isPlaying ? (
                                  <Pause className="h-3 w-3" />
                                ) : (
                                  <Play className="h-3 w-3" />
                                )}
                                <span>
                                  {isLoading || synthesizingFull
                                    ? locale === "zh-CN"
                                      ? "合成中..."
                                      : "Generating..."
                                    : cached
                                      ? `${cached.durationSecs.toFixed(1)}s`
                                      : t.chatAudition}
                                </span>
                              </button>

                              {cached && !isLoading && !synthesizingFull && (
                                <span className="inline-flex items-center gap-0.5 opacity-80">
                                  <Check className="h-3 w-3" />
                                  {t.chatCached}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Hover Micro-Actions */}
                          <div
                            className="mt-1 flex items-center gap-1 opacity-0 transition group-hover:opacity-100"
                            style={{ color: skin.mutedText }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItemId(item.id);
                                setEditingText(item.text);
                              }}
                              className="rounded p-1 hover:bg-white/10"
                              title="Edit"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItem(idx, -1)}
                              className="rounded p-1 hover:bg-white/10"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveItem(idx, 1)}
                              className="rounded p-1 hover:bg-white/10"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteItem(item.id)}
                              className="rounded p-1 hover:text-rose-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Full Dialogue Audio Playback Bar (when synthesized) */}
          {fullResult?.audioUrl && (
            <div
              className="flex shrink-0 items-center gap-3 border-t px-5 py-2"
              style={{
                backgroundColor: skin.headerBg,
                borderColor: skin.headerBorder,
                color: skin.headerText,
              }}
            >
              <button
                type="button"
                onClick={() => {
                  const audio = fullAudioRef.current;
                  if (!audio) return;
                  if (audio.paused) {
                    setFullPlaying(true);
                    void audio.play();
                  } else {
                    audio.pause();
                    setFullPlaying(false);
                  }
                }}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: skin.accentColor }}
              >
                {fullPlaying ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(fullResult.summary.durationSecs, 0.1)}
                step={0.05}
                value={fullTime}
                onChange={(e) => {
                  const tSec = Number(e.target.value);
                  setFullTime(tSec);
                  if (fullAudioRef.current) {
                    fullAudioRef.current.currentTime = tSec;
                  }
                }}
                className="h-1 flex-1 accent-current"
                style={{ color: skin.accentColor }}
              />
              <span
                className="font-mono text-[11px] tabular-nums"
                style={{ color: skin.mutedText }}
              >
                {fullTime.toFixed(1)}s / {fullResult.summary.durationSecs.toFixed(1)}s
              </span>
            </div>
          )}

          {/* Bottom Composer Bar */}
          <div
            className="shrink-0 space-y-2 border-t px-4 py-3 sm:px-6"
            style={{
              backgroundColor: skin.composerBg,
              borderColor: skin.headerBorder,
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {project.voiceCast.map((char, idx) => {
                  const active = activeSpeakerId === char.id;
                  const c =
                    char.color || AVATAR_COLORS[idx % AVATAR_COLORS.length];
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => setActiveSpeakerId(char.id)}
                      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition"
                      style={{
                        backgroundColor: active ? c : "transparent",
                        borderColor: active ? c : skin.headerBorder,
                        color: active ? "#ffffff" : skin.mutedText,
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: active ? "#ffffff" : c }}
                      />
                      {char.name}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const next = !sfxEnabled;
                    setSfxEnabled(next);
                    if (next) playChatSfx("send");
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] transition hover:bg-white/10"
                  style={{ color: sfxEnabled ? skin.accentColor : skin.mutedText }}
                  title={locale === "zh-CN" ? "发送/接收提示音" : "Send/Receive SFX"}
                >
                  {sfxEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>{locale === "zh-CN" ? "提示音" : "SFX"}</span>
                </button>
                <label
                  className="flex cursor-pointer items-center gap-1.5 text-[11px]"
                  style={{ color: skin.mutedText }}
                >
                  <input
                    type="checkbox"
                    checked={autoAudition}
                    onChange={(e) => setAutoAudition(e.target.checked)}
                    className="rounded"
                  />
                  {t.chatAutoAudition}
                </label>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendBubble();
                  } else if (e.key === "Tab" && project.voiceCast.length > 1) {
                    e.preventDefault();
                    const curIdx = project.voiceCast.findIndex(
                      (c) => c.id === activeSpeakerId,
                    );
                    const nextChar =
                      project.voiceCast[(curIdx + 1) % project.voiceCast.length];
                    if (nextChar) setActiveSpeakerId(nextChar.id);
                  }
                }}
                placeholder={t.chatComposerPlaceholder}
                className="flex-1 rounded-xl border px-3.5 py-2.5 text-sm outline-none"
                style={{
                  backgroundColor: skin.composerInputBg,
                  color: skin.composerInputText,
                  borderColor: skin.headerBorder,
                }}
              />
              <button
                type="button"
                onClick={handleSendBubble}
                disabled={!composerText.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white transition hover:brightness-110 disabled:opacity-40"
                style={{ backgroundColor: skin.accentColor }}
              >
                <Send className="h-3.5 w-3.5" />
                <span>{t.chatSendBtn}</span>
              </button>
            </div>
          </div>
        </section>
        </div>
      )}
    </div>
  );
};
