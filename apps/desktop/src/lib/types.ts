export interface VoiceInfo {
  name: string;
  shortName: string;
  gender: string;
  locale: string;
  friendlyName: string;
  suggestedCodec: string;
  status: string;
}

export type BlockKind =
  | { type: "heading"; level: number }
  | { type: "paragraph" }
  | { type: "quote" }
  | { type: "listItem" };

export interface DocumentBlock {
  id: string;
  index: number;
  kind: BlockKind;
  rawMarkdown: string;
  plainText: string;
  voice: string;
  rate: string;
  pitch: string;
  contentHash: string;
  pauseBeforeMs?: number;
}

export interface Cue {
  id: string;
  blockId: string;
  text: string;
  startChar: number;
  endChar: number;
  start: number;
  end: number;
}

export interface DocumentSynthesisSummary {
  blocks: DocumentBlock[];
  cues: Cue[];
  durationSecs: number;
  cacheHits: number;
  synthesizedCount: number;
  srt: string;
  vtt: string;
  cuesJson: string;
}

export interface SynthesisResponse {
  audioBase64: string;
  audioUrl: string;
  summary: DocumentSynthesisSummary;
  isSimulated: boolean;
}

export type DocumentKind = "authored" | "quick-read";

export interface StudioDocument {
  id: string;
  title: string;
  markdown: string;
  updatedAt: string;
  kind?: DocumentKind;
  sourceVoice?: string;
  detectedLang?: string;
}

export interface QuickReadSettings {
  enabled: boolean;
  clickMode: "direct" | "menu";
  shortcutEnabled: boolean;
  shortcut: string;
  autoDetectLanguage: boolean;
  zhVoice: string;
  enVoice: string;
  jaVoice: string;
  koVoice: string;
  rate: string;
  playbackSpeed: number;
  autoSaveHistory: boolean;
  closeToTray: boolean;
  theme: string;
}

export interface QuickReadPermissionStatus {
  platform: "macos" | "windows" | "linux" | string;
  accessibilityGranted: boolean;
  monitorRunning: boolean;
  shortcutRegistered: boolean;
  shortcutError: string | null;
  executablePath: string;
  isDevBuild: boolean;
}

export interface QuickReadSelectionPayload {
  id: string;
  text: string;
  trigger: "selection" | "shortcut" | "demo" | string;
  autoPlay: boolean;
  x: number;
  y: number;
}

export interface QuickReadClipPayload {
  text: string;
  voice: string;
  detectedLang: string;
  focusMain: boolean;
  autoSynthesize: boolean;
}

export interface QuickReadSynthResponse {
  audioBase64: string;
  durationSecs: number;
}

export interface AudioCacheSettings {
  enabled: boolean;
  maxSizeMb: number;
}

export interface AudioCacheStats {
  enabled: boolean;
  maxSizeMb: number;
  entryCount: number;
  totalBytes: number;
  cacheDir: string;
}
