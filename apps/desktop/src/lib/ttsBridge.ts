import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { check as checkUpdater } from "@tauri-apps/plugin-updater";
import playerJsRaw from "../../../../packages/player/dist/voxfoundry-player.umd.cjs?raw";
import type {
  AudioCacheSettings,
  AudioCacheStats,
  Cue,
  DocumentBlock,
  DocumentSynthesisSummary,
  McpHistoryListResponse,
  SynthesisResponse,
  VoiceInfo,
} from "./types";

export const BUY_ME_A_COFFEE_URL = "https://buymeacoffee.com/marklongpcm";
export const REPO_URL = "https://github.com/TideSparrow/VoxFoundry";

export const FALLBACK_VOICES: VoiceInfo[] = [
  {
    name: "Microsoft Server Speech Text to Speech Voice (en-US, AndrewMultilingualNeural)",
    shortName: "en-US-AndrewMultilingualNeural",
    gender: "Male",
    locale: "en-US",
    friendlyName: "Andrew Multilingual (English US)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (en-US, AvaMultilingualNeural)",
    shortName: "en-US-AvaMultilingualNeural",
    gender: "Female",
    locale: "en-US",
    friendlyName: "Ava Multilingual (English US)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (en-GB, SoniaNeural)",
    shortName: "en-GB-SoniaNeural",
    gender: "Female",
    locale: "en-GB",
    friendlyName: "Sonia (English UK)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (en-US, BrianMultilingualNeural)",
    shortName: "en-US-BrianMultilingualNeural",
    gender: "Male",
    locale: "en-US",
    friendlyName: "Brian Multilingual (English US)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (zh-CN, YunxiNeural)",
    shortName: "zh-CN-YunxiNeural",
    gender: "Male",
    locale: "zh-CN",
    friendlyName: "云希 Yunxi (中文普通话)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (zh-CN, XiaoxiaoNeural)",
    shortName: "zh-CN-XiaoxiaoNeural",
    gender: "Female",
    locale: "zh-CN",
    friendlyName: "晓晓 Xiaoxiao (中文普通话)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (zh-CN, YunjianNeural)",
    shortName: "zh-CN-YunjianNeural",
    gender: "Male",
    locale: "zh-CN",
    friendlyName: "云健 Yunjian (中文普通话)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (zh-CN, XiaoyiNeural)",
    shortName: "zh-CN-XiaoyiNeural",
    gender: "Female",
    locale: "zh-CN",
    friendlyName: "晓伊 Xiaoyi (中文普通话)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (ja-JP, NanamiNeural)",
    shortName: "ja-JP-NanamiNeural",
    gender: "Female",
    locale: "ja-JP",
    friendlyName: "Nanami (日本語)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (ja-JP, KeitaNeural)",
    shortName: "ja-JP-KeitaNeural",
    gender: "Male",
    locale: "ja-JP",
    friendlyName: "Keita (日本語)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (ko-KR, SunHiNeural)",
    shortName: "ko-KR-SunHiNeural",
    gender: "Female",
    locale: "ko-KR",
    friendlyName: "SunHi (한국어)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (ko-KR, InJoonNeural)",
    shortName: "ko-KR-InJoonNeural",
    gender: "Male",
    locale: "ko-KR",
    friendlyName: "InJoon (한국어)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (es-ES, AlvaroNeural)",
    shortName: "es-ES-AlvaroNeural",
    gender: "Male",
    locale: "es-ES",
    friendlyName: "Alvaro (Español ES)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (es-ES, ElviraNeural)",
    shortName: "es-ES-ElviraNeural",
    gender: "Female",
    locale: "es-ES",
    friendlyName: "Elvira (Español ES)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (es-MX, DaliaNeural)",
    shortName: "es-MX-DaliaNeural",
    gender: "Female",
    locale: "es-MX",
    friendlyName: "Dalia (Español MX)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (fr-FR, DeniseNeural)",
    shortName: "fr-FR-DeniseNeural",
    gender: "Female",
    locale: "fr-FR",
    friendlyName: "Denise (Français)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
  {
    name: "Microsoft Server Speech Text to Speech Voice (fr-FR, HenriNeural)",
    shortName: "fr-FR-HenriNeural",
    gender: "Male",
    locale: "fr-FR",
    friendlyName: "Henri (Français)",
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "GA",
  },
];

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    await openUrl(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export async function pickDirectoryBridge(
  title: string,
  defaultPath?: string
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await openDialog({
    directory: true,
    multiple: false,
    title,
    defaultPath: defaultPath || undefined,
  });
  return typeof selected === "string" ? selected : null;
}

export async function pickFileBridge(
  title: string,
  defaultPath?: string
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await openDialog({
    directory: false,
    multiple: false,
    title,
    defaultPath: defaultPath || undefined,
  });
  return typeof selected === "string" ? selected : null;
}

export async function openLocalPathBridge(path: string): Promise<void> {
  if (!isTauriRuntime() || !path.trim()) return;
  await invoke("open_local_folder", { path });
}

export async function revealInFileManagerBridge(path: string): Promise<void> {
  if (!isTauriRuntime() || !path.trim()) return;
  await invoke("reveal_in_file_manager", { path });
}

export async function getAppVersion(): Promise<string> {
  if (!isTauriRuntime()) return "0.1.0";
  try {
    return await invoke<string>("get_app_version");
  } catch {
    return "0.1.0";
  }
}

export async function fetchVoices(): Promise<VoiceInfo[]> {
  if (!isTauriRuntime()) return FALLBACK_VOICES;
  try {
    const voices = await invoke<VoiceInfo[]>("list_voices");
    return voices.length > 0 ? voices : FALLBACK_VOICES;
  } catch {
    return FALLBACK_VOICES;
  }
}

export function getSampleTextForLocale(locale: string): string {
  const lower = locale.toLowerCase();
  if (lower.startsWith("zh")) {
    return "你好，我是微软神经语音，点击任意句子即可同步朗读。";
  }
  if (lower.startsWith("ja")) {
    return "こんにちは。VoxFoundry のニューラル音声プレビューです。";
  }
  if (lower.startsWith("ko")) {
    return "안녕하세요. VoxFoundry 뉴럴 음성 미리듣기입니다.";
  }
  if (lower.startsWith("es")) {
    return "Hola, esta es una muestra de mi voz neuronal en VoxFoundry.";
  }
  if (lower.startsWith("fr")) {
    return "Bonjour, voici un aperçu de ma voix neuronale dans VoxFoundry.";
  }
  if (lower.startsWith("de")) {
    return "Hallo, dies ist eine Vorschau meiner neuronalen Stimme in VoxFoundry.";
  }
  return "Hello! This is a quick preview of my neural voice in VoxFoundry.";
}

export async function previewVoiceBridge(
  voice: string,
  sampleText: string
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const b64 = await invoke<string>("preview_voice", { voice, sampleText });
  return `data:audio/mpeg;base64,${b64}`;
}

export interface DroppedTextFile {
  title: string;
  content: string;
  path: string;
}

export interface McpToolSummary {
  name: string;
  description: string;
}

export interface McpClientStatus {
  id: string;
  name: string;
  configPath: string;
  detected: boolean;
  configured: boolean;
  configuredCommand?: string | null;
}

export interface McpServerInfo {
  binaryPath: string;
  binaryExists: boolean;
  version: string;
  tools: McpToolSummary[];
  clients: McpClientStatus[];
}

export interface McpTestResult {
  ok: boolean;
  protocolVersion?: string | null;
  serverName?: string | null;
  serverVersion?: string | null;
  toolCount: number;
  latencyMs: number;
  error?: string | null;
}

const DEFAULT_MCP_TOOLS: McpToolSummary[] = [
  {
    name: "list_voices",
    description:
      "List and filter 300+ free Microsoft Edge Neural voices by locale, gender, or keyword.",
  },
  {
    name: "synthesize_speech",
    description:
      "Synthesize plain text into an MP3 file with optional SRT, VTT, and cues.json subtitles.",
  },
  {
    name: "synthesize_markdown",
    description:
      "Batch-synthesize Markdown or multi-speaker scripts with SHA-256 incremental caching.",
  },
  {
    name: "parse_markdown_script",
    description:
      "Dry-run Markdown parser showing resolved speech blocks, voices, and hashes.",
  },
];

export async function getMcpServerInfoBridge(): Promise<McpServerInfo> {
  if (!isTauriRuntime()) {
    return {
      binaryPath: "/path/to/VoxFoundry/target/release/edge-tts-mcp",
      binaryExists: false,
      version: "0.1.0",
      tools: DEFAULT_MCP_TOOLS,
      clients: [
        {
          id: "antigravity",
          name: "Antigravity",
          configPath: "~/.gemini/config/mcp_config.json",
          detected: false,
          configured: false,
          configuredCommand: null,
        },
        {
          id: "cursor",
          name: "Cursor",
          configPath: "~/.cursor/mcp.json",
          detected: false,
          configured: false,
          configuredCommand: null,
        },
        {
          id: "claude-desktop",
          name: "Claude Desktop",
          configPath: "~/Library/Application Support/Claude/claude_desktop_config.json",
          detected: false,
          configured: false,
          configuredCommand: null,
        },
        {
          id: "claude-code",
          name: "Claude Code",
          configPath: "~/.claude.json",
          detected: false,
          configured: false,
          configuredCommand: null,
        },
      ],
    };
  }
  return await invoke<McpServerInfo>("get_mcp_server_info");
}

export async function installMcpClientBridge(
  clientId: string,
  binaryPath?: string
): Promise<McpClientStatus> {
  if (!isTauriRuntime()) {
    throw new Error("Run inside the Tauri desktop app to auto-configure MCP clients.");
  }
  return await invoke<McpClientStatus>("install_mcp_client", {
    clientId,
    binaryPath: binaryPath ?? null,
  });
}

export async function uninstallMcpClientBridge(
  clientId: string
): Promise<McpClientStatus> {
  if (!isTauriRuntime()) {
    throw new Error("Run inside the Tauri desktop app to modify MCP clients.");
  }
  return await invoke<McpClientStatus>("uninstall_mcp_client", {
    clientId,
  });
}

export async function testMcpServerBridge(
  binaryPath?: string
): Promise<McpTestResult> {
  if (!isTauriRuntime()) {
    return {
      ok: false,
      toolCount: 0,
      latencyMs: 0,
      error: "Run inside the Tauri desktop app to test the local MCP binary.",
    };
  }
  return await invoke<McpTestResult>("test_mcp_server", {
    binaryPath: binaryPath ?? null,
  });
}

export async function readDroppedFilesBridge(
  paths: string[]
): Promise<DroppedTextFile[]> {
  if (!isTauriRuntime() || paths.length === 0) return [];
  return await invoke<DroppedTextFile[]>("read_dropped_text_files", { paths });
}

export async function pickMarkdownFilesBridge(): Promise<
  Array<{ title: string; content: string }>
> {
  if (isTauriRuntime()) {
    const selected = await openDialog({
      multiple: true,
      directory: false,
      title: "Select Markdown or Text files",
      filters: [
        {
          name: "Markdown & Text",
          extensions: ["md", "markdown", "txt", "mdx", "rst"],
        },
      ],
    });
    if (!selected) return [];
    const paths = Array.isArray(selected) ? selected : [selected];
    if (paths.length === 0) return [];
    const files = await readDroppedFilesBridge(paths);
    return files.map((f) => ({ title: f.title, content: f.content }));
  }

  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.accept = ".md,.markdown,.txt,.mdx,.rst";
    input.onchange = async () => {
      const fileList = Array.from(input.files ?? []);
      const results: Array<{ title: string; content: string }> = [];
      for (const file of fileList) {
        const content = await file.text();
        const title = file.name.replace(/\.[^.]+$/, "") || "Imported Script";
        results.push({ title, content });
      }
      resolve(results);
    };
    input.click();
  });
}

function simpleHash(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return (
    ((h1 >>> 0).toString(16).padStart(8, "0") +
      (h2 >>> 0).toString(16).padStart(8, "0"))
  );
}

export function parseMarkdownClient(
  markdown: string,
  defaultVoice: string,
  defaultRate: string,
  defaultPitch: string
): DocumentBlock[] {
  const blocks: DocumentBlock[] = [];
  const lineEntries: Array<{ text: string; startOffset: number; endOffset: number }> = [];
  {
    let pos = 0;
    while (pos <= markdown.length) {
      const nl = markdown.indexOf("\n", pos);
      if (nl === -1) {
        lineEntries.push({
          text: markdown.slice(pos),
          startOffset: pos,
          endOffset: markdown.length,
        });
        break;
      }
      const lineEnd = nl > pos && markdown[nl - 1] === "\r" ? nl - 1 : nl;
      lineEntries.push({
        text: markdown.slice(pos, lineEnd),
        startOffset: pos,
        endOffset: lineEnd,
      });
      pos = nl + 1;
    }
  }

  let current: Array<{ text: string; lineIdx: number; startOffset: number; endOffset: number }> = [];
  let pendingVoice: string | null = null;
  let pendingVoiceLine: number | null = null;
  let pendingPauseMs = 0;
  let inCode = false;

  const flush = () => {
    if (current.length === 0) return;
    const raw = current.map((c) => c.text).join("\n").trim();
    const first = current[0];
    const last = current[current.length - 1];
    current = [];
    if (!raw) return;

    let kind: DocumentBlock["kind"] = { type: "paragraph" };
    let body = raw;
    if (raw.startsWith("#")) {
      const match = raw.match(/^(#{1,6})\s*(.*)$/);
      if (match) {
        kind = { type: "heading", level: match[1].length };
        body = match[2];
      }
    } else if (raw.startsWith("> ")) {
      kind = { type: "quote" };
      body = raw.slice(2).trim();
    } else if (raw.startsWith("- ") || raw.startsWith("* ")) {
      kind = { type: "listItem" };
      body = raw.slice(2).trim();
    }

    const plainText = body
      .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/https?:\/\/\S+/g, "")
      .replace(/[*_`~|]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!plainText || !/[\p{L}\p{N}]/u.test(plainText)) return;

    const hasVoiceOverride = Boolean(pendingVoice);
    const voice = pendingVoice ?? defaultVoice;
    const voiceDirectiveLine = pendingVoiceLine;
    pendingVoice = null;
    pendingVoiceLine = null;
    const pauseBeforeMs = pendingPauseMs;
    pendingPauseMs = 0;
    const index = blocks.length;
    blocks.push({
      id: `blk-${String(index + 1).padStart(3, "0")}`,
      index,
      kind,
      rawMarkdown: raw,
      plainText,
      voice,
      rate: defaultRate,
      pitch: defaultPitch,
      contentHash: simpleHash(`${plainText}|${voice}|${defaultRate}|${defaultPitch}`),
      startLine: first.lineIdx,
      endLine: last.lineIdx,
      startOffset: first.startOffset,
      endOffset: last.endOffset,
      voiceDirectiveLine,
      hasVoiceOverride,
      ...(pauseBeforeMs > 0 ? { pauseBeforeMs } : {}),
    });
  };

  for (let lineIdx = 0; lineIdx < lineEntries.length; lineIdx++) {
    const entry = lineEntries[lineIdx];
    const line = entry.text;
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      inCode = !inCode;
      flush();
      continue;
    }
    if (inCode) continue;

    const commentVoice = trimmed.match(/^<!--\s*voice:\s*([^\s>]+)\s*-->$/);
    const bracketVoice = trimmed.match(/^\[voice:\s*([^\]]+)\]$/);
    if (commentVoice || bracketVoice) {
      flush();
      pendingVoice = (commentVoice?.[1] ?? bracketVoice?.[1] ?? "").trim();
      pendingVoiceLine = lineIdx;
      continue;
    }

    const commentPause = trimmed.match(/^<!--\s*pause:\s*([0-9.]+)\s*(ms|s)?\s*-->$/i);
    const bracketPause = trimmed.match(/^\[pause:\s*([0-9.]+)\s*(ms|s)?\]$/i);
    const pauseMatch = commentPause ?? bracketPause;
    if (pauseMatch) {
      const val = Number.parseFloat(pauseMatch[1]);
      const unit = (pauseMatch[2] ?? "ms").toLowerCase();
      if (Number.isFinite(val) && val > 0) {
        flush();
        const ms = unit === "s" ? Math.round(val * 1000) : Math.round(val);
        pendingPauseMs = Math.min(30_000, pendingPauseMs + ms);
        continue;
      }
    }

    if (
      !trimmed ||
      /^([-*_])\s*\1\s*\1[\s\-*_]*$/.test(trimmed) ||
      (trimmed.includes("|") && /^[|\-:\s]+$/.test(trimmed))
    ) {
      flush();
      continue;
    }

    if (
      trimmed.startsWith("#") ||
      trimmed.startsWith("- ") ||
      trimmed.startsWith("* ") ||
      trimmed.startsWith("> ")
    ) {
      flush();
      current.push({
        text: line,
        lineIdx,
        startOffset: entry.startOffset,
        endOffset: entry.endOffset,
      });
      flush();
      continue;
    }

    current.push({
      text: line,
      lineIdx,
      startOffset: entry.startOffset,
      endOffset: entry.endOffset,
    });
  }
  flush();
  return blocks;
}

/**
 * Inserts, updates, or removes the per-block `<!-- voice: ... -->` directive
 * immediately preceding `block` in `markdown`.
 */
export function applyBlockVoiceOverride(
  markdown: string,
  block: DocumentBlock,
  nextVoice: string | null,
  defaultVoice: string
): string {
  const eol = markdown.includes("\r\n") ? "\r\n" : "\n";
  const lines = markdown.split(/\r?\n/);
  const shouldRemove = !nextVoice || nextVoice === defaultVoice;

  if (shouldRemove) {
    if (
      block.voiceDirectiveLine != null &&
      block.voiceDirectiveLine >= 0 &&
      block.voiceDirectiveLine < lines.length
    ) {
      lines.splice(block.voiceDirectiveLine, 1);
      return lines.join(eol);
    }
    return markdown;
  }

  const directive = `<!-- voice: ${nextVoice} -->`;
  if (
    block.voiceDirectiveLine != null &&
    block.voiceDirectiveLine >= 0 &&
    block.voiceDirectiveLine < lines.length
  ) {
    lines[block.voiceDirectiveLine] = directive;
    return lines.join(eol);
  }

  const insertAt =
    block.startLine != null && block.startLine >= 0 && block.startLine <= lines.length
      ? block.startLine
      : lines.length;
  lines.splice(insertAt, 0, directive);
  return lines.join(eol);
}

function formatTs(seconds: number, sep: string): string {
  const totalMs = Math.round(Math.max(0, seconds) * 1000);
  const ms = totalMs % 1000;
  const totalSecs = Math.floor(totalMs / 1000);
  const s = totalSecs % 60;
  const totalMins = Math.floor(totalSecs / 60);
  const m = totalMins % 60;
  const h = Math.floor(totalMins / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(ms).padStart(3, "0")}`;
}

function buildSrt(cues: Cue[]): string {
  return cues
    .map(
      (c, i) =>
        `${i + 1}\n${formatTs(c.start, ",")} --> ${formatTs(c.end, ",")}\n${c.text}\n`
    )
    .join("\n");
}

function buildVtt(cues: Cue[]): string {
  return (
    "WEBVTT\n\n" +
    cues
      .map((c) => `${formatTs(c.start, ".")} --> ${formatTs(c.end, ".")}\n${c.text}\n`)
      .join("\n")
  );
}

const simulatedCache = new Set<string>();

export function computeDocSynthesisFingerprint(params: {
  markdown: string;
  defaultVoice: string;
  defaultRate: string;
  defaultPitch: string;
}): string {
  const raw = `${params.defaultVoice}|${params.defaultRate}|${params.defaultPitch}\n${params.markdown}`;
  let h1 = 0xdeadbeef ^ raw.length;
  let h2 = 0x41c6ce57 ^ raw.length;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 =
    Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^
    Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 =
    Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^
    Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, "0")}${(h1 >>> 0)
    .toString(16)
    .padStart(8, "0")}-${raw.length}`;
}

export async function loadDocAudioCacheBridge(params: {
  markdown: string;
  defaultVoice: string;
  defaultRate: string;
  defaultPitch: string;
}): Promise<SynthesisResponse | null> {
  if (!isTauriRuntime() || !params.markdown.trim()) return null;
  const raw = await invoke<{
    audioBase64: string;
    summary: DocumentSynthesisSummary;
  } | null>("load_doc_audio_cache", {
    input: params,
  });
  if (!raw) return null;
  return {
    audioBase64: raw.audioBase64,
    audioUrl: `data:audio/mpeg;base64,${raw.audioBase64}`,
    summary: raw.summary,
    isSimulated: false,
  };
}

export async function deleteDocAudioCacheBridge(docId: string): Promise<void> {
  if (!isTauriRuntime() || !docId) return;
  await invoke("delete_doc_audio_cache", { docId });
}

export async function getAudioCacheStatsBridge(): Promise<AudioCacheStats> {
  if (!isTauriRuntime()) {
    return {
      enabled: true,
      maxSizeMb: 200,
      entryCount: 0,
      totalBytes: 0,
      cacheDir: "",
    };
  }
  return invoke<AudioCacheStats>("get_audio_cache_stats");
}

export async function updateAudioCacheSettingsBridge(
  settings: AudioCacheSettings
): Promise<AudioCacheStats> {
  if (!isTauriRuntime()) {
    return {
      enabled: settings.enabled,
      maxSizeMb: settings.maxSizeMb,
      entryCount: 0,
      totalBytes: 0,
      cacheDir: "",
    };
  }
  return invoke<AudioCacheStats>("update_audio_cache_settings", { settings });
}

export async function clearAudioCacheBridge(): Promise<AudioCacheStats> {
  if (!isTauriRuntime()) {
    return {
      enabled: true,
      maxSizeMb: 200,
      entryCount: 0,
      totalBytes: 0,
      cacheDir: "",
    };
  }
  return invoke<AudioCacheStats>("clear_audio_cache");
}

export async function synthesizeDocumentBridge(params: {
  docId?: string;
  contentHash?: string;
  title: string;
  markdown: string;
  defaultVoice: string;
  defaultRate: string;
  defaultPitch: string;
  forceRefresh?: boolean;
}): Promise<SynthesisResponse> {
  if (isTauriRuntime()) {
    const raw = await invoke<{
      audioBase64: string;
      summary: DocumentSynthesisSummary;
    }>("synthesize_document", { input: params });
    return {
      audioBase64: raw.audioBase64,
      audioUrl: `data:audio/mpeg;base64,${raw.audioBase64}`,
      summary: raw.summary,
      isSimulated: false,
    };
  }

  // Browser preview fallback: realistic sentence timing simulation for UI testing.
  const blocks = parseMarkdownClient(
    params.markdown,
    params.defaultVoice,
    params.defaultRate,
    params.defaultPitch
  );
  let cursor = 0;
  let cacheHits = 0;
  let synthesizedCount = 0;
  const cues: Cue[] = [];

  for (const blk of blocks) {
    if (simulatedCache.has(blk.contentHash)) {
      cacheHits++;
    } else {
      simulatedCache.add(blk.contentHash);
      synthesizedCount++;
    }

    const parts = blk.plainText.match(/[^.!?。！？\n]+[.!?。！？]?/g) ?? [blk.plainText];
    let charPos = 0;
    for (const part of parts) {
      const text = part.trim();
      if (!text) continue;
      const startChar = blk.plainText.indexOf(text, charPos);
      const safeStart = startChar >= 0 ? startChar : charPos;
      const endChar = safeStart + text.length;
      charPos = endChar;

      const dur = Math.max(1.2, Math.min(6.5, text.length * 0.085));
      cues.push({
        id: `cue-${String(cues.length + 1).padStart(4, "0")}`,
        blockId: blk.id,
        text,
        startChar: safeStart,
        endChar,
        start: Number(cursor.toFixed(3)),
        end: Number((cursor + dur).toFixed(3)),
      });
      cursor += dur + 0.18;
    }
  }

  const durationSecs = Number(cursor.toFixed(3));
  const manifest = {
    version: "1.0",
    title: params.title,
    audioUrl: "audio.mp3",
    duration: durationSecs,
    blocks,
    cues,
  };

  return {
    audioBase64: "",
    audioUrl: "",
    isSimulated: true,
    summary: {
      blocks,
      cues,
      durationSecs,
      cacheHits,
      synthesizedCount,
      srt: buildSrt(cues),
      vtt: buildVtt(cues),
      cuesJson: JSON.stringify(manifest, null, 2),
    },
  };
}

export interface BatchDocProgressEvent {
  docId: string;
  completedBlocks: number;
  totalBlocks: number;
  cacheHits: number;
}

let simulatedBatchCancelled = false;

export async function startBatchSynthesisBridge(): Promise<void> {
  simulatedBatchCancelled = false;
  if (isTauriRuntime()) {
    await invoke("start_batch_synthesis");
  }
}

export async function cancelBatchSynthesisBridge(): Promise<void> {
  simulatedBatchCancelled = true;
  if (isTauriRuntime()) {
    await invoke("cancel_batch_synthesis");
  }
}

export async function synthesizeBatchDocumentBridge(
  params: {
    docId: string;
    title: string;
    markdown: string;
    defaultVoice: string;
    defaultRate: string;
    defaultPitch: string;
  },
  onProgress?: (progress: BatchDocProgressEvent) => void
): Promise<SynthesisResponse> {
  if (isTauriRuntime()) {
    let unlisten: (() => void) | null = null;
    if (onProgress) {
      unlisten = await listen<BatchDocProgressEvent>("batch-doc-progress", (event) => {
        if (event.payload?.docId === params.docId) {
          onProgress(event.payload);
        }
      });
    }
    try {
      const raw = await invoke<{
        audioBase64: string;
        summary: DocumentSynthesisSummary;
      }>("synthesize_batch_document", { input: params });
      return {
        audioBase64: raw.audioBase64,
        audioUrl: `data:audio/mpeg;base64,${raw.audioBase64}`,
        summary: raw.summary,
        isSimulated: false,
      };
    } finally {
      if (unlisten) unlisten();
    }
  }

  // Browser preview fallback: simulate per-block progress with cancellation support.
  const blocks = parseMarkdownClient(
    params.markdown,
    params.defaultVoice,
    params.defaultRate,
    params.defaultPitch
  );
  const totalBlocks = blocks.length;
  for (let i = 0; i < totalBlocks; i++) {
    if (simulatedBatchCancelled) {
      throw new Error("BATCH_CANCELLED");
    }
    onProgress?.({
      docId: params.docId,
      completedBlocks: i + 1,
      totalBlocks,
      cacheHits: 0,
    });
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  if (simulatedBatchCancelled) {
    throw new Error("BATCH_CANCELLED");
  }
  return synthesizeDocumentBridge(params);
}

export type BatchExportFormat = "mp3" | "mp3-subtitles" | "bundle";

export interface BatchExportDocumentItem {
  title: string;
  synthesis: SynthesisResponse;
}

export async function exportBatchDocumentsBridge(params: {
  items: BatchExportDocumentItem[];
  format: BatchExportFormat;
  theme?: "light" | "dark";
  defaultExportDir?: string;
}): Promise<{ exportedDir?: string; files: string[]; exportedDocs: number } | null> {
  if (params.items.length === 0) return null;

  let targetDir = params.defaultExportDir?.trim() || "";
  if (isTauriRuntime() && !targetDir) {
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title: "Select folder for Batch Export",
    });
    if (!selected || Array.isArray(selected)) return null;
    targetDir = selected;
  }

  const usedSlugs = new Map<string, number>();
  const allFiles: string[] = [];

  for (const item of params.items) {
    const rawSlug = slugifyTitle(item.title);
    const seen = usedSlugs.get(rawSlug) ?? 0;
    usedSlugs.set(rawSlug, seen + 1);
    const baseName = seen === 0 ? rawSlug : `${rawSlug}-${seen + 1}`;

    if (params.format === "bundle") {
      const res = await exportWebBundleBridge({
        title: seen === 0 ? item.title : `${item.title} (${seen + 1})`,
        audioBase64: item.synthesis.audioBase64,
        srt: item.synthesis.summary.srt,
        vtt: item.synthesis.summary.vtt,
        cuesJson: item.synthesis.summary.cuesJson,
        theme: params.theme,
        defaultExportDir: targetDir || undefined,
      });
      if (res) {
        allFiles.push(...res.files);
      }
    } else {
      if (item.synthesis.audioBase64) {
        const mp3Res = await exportSingleFileBridge({
          fileName: `${baseName}.mp3`,
          base64: item.synthesis.audioBase64,
          defaultExportDir: targetDir || undefined,
        });
        if (mp3Res) allFiles.push(mp3Res.exportedPath ?? mp3Res.fileName);
      }
      if (params.format === "mp3-subtitles") {
        const srtRes = await exportSingleFileBridge({
          fileName: `${baseName}.srt`,
          text: item.synthesis.summary.srt,
          mime: "text/plain;charset=utf-8",
          defaultExportDir: targetDir || undefined,
        });
        if (srtRes) allFiles.push(srtRes.exportedPath ?? srtRes.fileName);
        const vttRes = await exportSingleFileBridge({
          fileName: `${baseName}.vtt`,
          text: item.synthesis.summary.vtt,
          mime: "text/vtt;charset=utf-8",
          defaultExportDir: targetDir || undefined,
        });
        if (vttRes) allFiles.push(vttRes.exportedPath ?? vttRes.fileName);
      }
    }
  }

  return {
    exportedDir: targetDir || undefined,
    files: allFiles,
    exportedDocs: params.items.length,
  };
}

export interface UpdateInstallProgress {
  phase: "downloading" | "installing";
  downloadedBytes: number;
  totalBytes?: number;
  percent?: number;
}

export interface UpdateInfo {
  version: string;
  body?: string;
  install: (onProgress?: (progress: UpdateInstallProgress) => void) => Promise<void>;
}

export async function checkForAppUpdate(options?: {
  throwOnError?: boolean;
}): Promise<UpdateInfo | null> {
  if (!isTauriRuntime()) return null;
  try {
    const update = await checkUpdater();
    if (!update) return null;
    return {
      version: update.version,
      body: update.body ?? undefined,
      install: async (onProgress) => {
        let downloadedBytes = 0;
        let totalBytes: number | undefined;
        onProgress?.({ phase: "downloading", downloadedBytes: 0 });
        await update.downloadAndInstall((event) => {
          if (event.event === "Started") {
            totalBytes = event.data.contentLength;
            onProgress?.({
              phase: "downloading",
              downloadedBytes,
              totalBytes,
              percent: totalBytes && totalBytes > 0 ? 0 : undefined,
            });
          } else if (event.event === "Progress") {
            downloadedBytes += event.data.chunkLength;
            const percent =
              totalBytes && totalBytes > 0
                ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
                : undefined;
            onProgress?.({
              phase: "downloading",
              downloadedBytes,
              totalBytes,
              percent,
            });
          } else if (event.event === "Finished") {
            onProgress?.({
              phase: "installing",
              downloadedBytes,
              totalBytes,
              percent: 100,
            });
          }
        });
        onProgress?.({
          phase: "installing",
          downloadedBytes,
          totalBytes,
          percent: 100,
        });
        await invoke("restart_app");
      },
    };
  } catch (err) {
    if (options?.throwOnError) {
      throw err;
    }
    return null;
  }
}

export type EmbedHostingMode = "self-hosted" | "cdn";

export function slugifyTitle(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "edge-tts-audio"
  );
}

function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim();
  if (!trimmed || trimmed === "/") return "";
  return trimmed.replace(/\/+$/, "");
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function buildEmbedSnippet(options: {
  title: string;
  baseName?: string;
  baseUrl?: string;
  hostingMode?: EmbedHostingMode;
  theme?: "light" | "dark";
}): string {
  const baseName = options.baseName || slugifyTitle(options.title);
  const base = normalizeBaseUrl(options.baseUrl ?? "./audio");
  const prefix = base ? `${base}/` : "/";
  const hostingMode = options.hostingMode ?? "self-hosted";
  const theme = options.theme ?? "light";
  const safeTitle = escapeHtmlAttr(options.title);

  const scriptSrc =
    hostingMode === "cdn"
      ? "https://cdn.jsdelivr.net/npm/@edge-tts-studio/player/dist/voxfoundry-player.js"
      : `${prefix}voxfoundry-player.js`;

  const scriptTag =
    hostingMode === "cdn"
      ? `<script type="module" src="${scriptSrc}"></script>`
      : `<script src="${scriptSrc}"></script>`;

  return `${scriptTag}\n<voxfoundry-player src="${prefix}${baseName}.mp3" cues="${prefix}${baseName}.cues.json" title="${safeTitle}" theme="${theme}"></voxfoundry-player>`;
}

function patchManifestAudioUrl(cuesJson: string, audioUrl: string): string {
  try {
    const parsed = JSON.parse(cuesJson) as Record<string, unknown>;
    parsed.audioUrl = audioUrl;
    return JSON.stringify(parsed, null, 2);
  } catch {
    return cuesJson;
  }
}

export function buildBundleIndexHtml(options: {
  title: string;
  baseName: string;
  cuesJson?: string;
  theme?: "light" | "dark";
}): string {
  const safeTitle = escapeHtmlAttr(options.title);
  const theme = options.theme ?? "light";
  const pageBg = theme === "dark" ? "#0b0f17" : "#f8fafc";
  const inlineCues = options.cuesJson
    ? `\n        <script type="application/json">${options.cuesJson.replace(/<\/script>/gi, "<\\/script>")}</script>\n      `
    : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <style>
      body { margin: 0; padding: 32px 16px; background: ${pageBg}; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
      main { max-width: 760px; margin: 0 auto; }
    </style>
  </head>
  <body>
    <main>
      <script src="./voxfoundry-player.js"></script>
      <voxfoundry-player src="./${options.baseName}.mp3" cues="./${options.baseName}.cues.json" title="${safeTitle}" theme="${theme}">${inlineCues}</voxfoundry-player>
    </main>
  </body>
</html>
`;
}

export function buildStandaloneHtml(options: {
  title: string;
  cuesJson: string;
  audioBase64: string;
  theme?: "light" | "dark";
}): string {
  const safeTitle = escapeHtmlAttr(options.title);
  const theme = options.theme ?? "light";
  const pageBg = theme === "dark" ? "#0b0f17" : "#f8fafc";
  const safeCues = options.cuesJson.replace(/<\/script>/gi, "<\\/script>");
  const safePlayerJs = playerJsRaw.replace(/<\/script>/gi, "<\\/script>");
  const audioAttr = options.audioBase64
    ? ` src="data:audio/mpeg;base64,${options.audioBase64}"`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <style>
      body { margin: 0; padding: 32px 16px; background: ${pageBg}; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
      main { max-width: 760px; margin: 0 auto; }
    </style>
  </head>
  <body>
    <main>
      <voxfoundry-player${audioAttr} title="${safeTitle}" theme="${theme}">
        <script type="application/json">${safeCues}</script>
      </voxfoundry-player>
    </main>
    <script>
${safePlayerJs}
    </script>
  </body>
</html>
`;
}

export function getBundledPlayerJs(): string {
  return playerJsRaw;
}

export async function exportWebBundleBridge(params: {
  title: string;
  audioBase64: string;
  srt: string;
  vtt: string;
  cuesJson: string;
  theme?: "light" | "dark";
  defaultExportDir?: string;
}): Promise<{ exportedDir?: string; files: string[] } | null> {
  const baseName = slugifyTitle(params.title);
  const resolvedCuesJson = patchManifestAudioUrl(
    params.cuesJson,
    `${baseName}.mp3`
  );
  const indexHtml = buildBundleIndexHtml({
    title: params.title,
    baseName,
    cuesJson: resolvedCuesJson,
    theme: params.theme,
  });
  const standaloneHtml = buildStandaloneHtml({
    title: params.title,
    cuesJson: resolvedCuesJson,
    audioBase64: params.audioBase64,
    theme: params.theme,
  });

  if (isTauriRuntime()) {
    const trimmedDefaultDir = params.defaultExportDir?.trim();
    let targetDir = trimmedDefaultDir || "";
    if (!targetDir) {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        title: "Select folder to export Edge TTS Web Bundle",
      });
      if (!selected || Array.isArray(selected)) return null;
      targetDir = selected;
    }

    const files = await invoke<string[]>("export_bundle", {
      input: {
        directory: targetDir,
        baseName,
        audioBase64: params.audioBase64,
        srt: params.srt,
        vtt: params.vtt,
        cuesJson: resolvedCuesJson,
        playerJs: playerJsRaw,
        indexHtml,
        standaloneHtml,
      },
    });
    return { exportedDir: targetDir, files };
  }

  // Browser preview fallback: download the self-contained single-file HTML player directly.
  downloadTextFile(
    `${baseName}.standalone.html`,
    standaloneHtml,
    "text/html;charset=utf-8"
  );
  return { files: [`${baseName}.standalone.html`] };
}

export async function exportSingleFileBridge(params: {
  fileName: string;
  text?: string;
  base64?: string;
  mime?: string;
  defaultExportDir?: string;
}): Promise<{ exportedPath?: string; exportedDir?: string; fileName: string } | null> {
  if (isTauriRuntime()) {
    const trimmedDefaultDir = params.defaultExportDir?.trim();
    let targetDir = trimmedDefaultDir || "";
    if (!targetDir) {
      const selected = await openDialog({
        directory: true,
        multiple: false,
        title: `Select folder to export ${params.fileName}`,
      });
      if (!selected || Array.isArray(selected)) return null;
      targetDir = selected;
    }

    const exportedPath = await invoke<string>("export_file", {
      input: {
        directory: targetDir,
        fileName: params.fileName,
        contentText: params.base64 ? undefined : (params.text ?? ""),
        contentBase64: params.base64 ?? undefined,
      },
    });
    return {
      exportedPath,
      exportedDir: targetDir,
      fileName: params.fileName,
    };
  }

  if (params.base64) {
    downloadBase64Mp3(params.fileName, params.base64);
  } else {
    downloadTextFile(params.fileName, params.text ?? "", params.mime);
  }
  return { fileName: params.fileName };
}

/**
 * Always opens the native OS "Save As..." dialog (letting the user pick Downloads / Movies / any folder
 * and edit the file name) before writing the exported file.
 */
export async function saveSingleFileWithDialogBridge(params: {
  fileName: string;
  text?: string;
  base64?: string;
  mime?: string;
  filterName?: string;
  extensions?: string[];
}): Promise<{ exportedPath?: string; fileName: string } | null> {
  if (isTauriRuntime()) {
    const selected = await saveDialog({
      defaultPath: params.fileName,
      filters:
        params.extensions && params.extensions.length > 0
          ? [{ name: params.filterName || "File", extensions: params.extensions }]
          : undefined,
    });
    if (!selected) return null;

    const normalized = selected.replace(/\\/g, "/");
    const lastSlash = normalized.lastIndexOf("/");
    const directory = lastSlash >= 0 ? selected.slice(0, lastSlash) : "";
    const fileName = lastSlash >= 0 ? selected.slice(lastSlash + 1) : selected;

    const exportedPath = await invoke<string>("export_file", {
      input: {
        directory,
        fileName,
        contentText: params.base64 ? undefined : (params.text ?? ""),
        contentBase64: params.base64 ?? undefined,
      },
    });
    return { exportedPath, fileName };
  }

  if (params.base64) {
    downloadBase64Mp3(params.fileName, params.base64);
  } else {
    downloadTextFile(params.fileName, params.text ?? "", params.mime);
  }
  return { fileName: params.fileName };
}

export function downloadTextFile(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadBase64Mp3(filename: string, base64: string): void {
  if (!base64) return;
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: "audio/mpeg" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function listMcpHistoryBridge(): Promise<McpHistoryListResponse> {
  if (!isTauriRuntime()) {
    return { historyPath: "", entries: [] };
  }
  return invoke<McpHistoryListResponse>("list_mcp_history");
}

export async function deleteMcpHistoryEntryBridge(id: string): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>("delete_mcp_history_entry", { id });
}

export async function clearMcpHistoryBridge(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("clear_mcp_history");
}

export async function readLocalAudioBase64Bridge(path: string): Promise<string> {
  if (!isTauriRuntime()) {
    throw new Error("Local audio audition requires the desktop app.");
  }
  return invoke<string>("read_local_audio_base64", { path });
}
