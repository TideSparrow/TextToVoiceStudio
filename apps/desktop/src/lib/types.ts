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
  /** 0-based line index of the first source line of this block (client parser). */
  startLine?: number;
  /** 0-based line index of the last source line of this block (client parser). */
  endLine?: number;
  /** Character offset in the source markdown where this block starts. */
  startOffset?: number;
  /** Character offset in the source markdown where this block ends. */
  endOffset?: number;
  /** 0-based line index of the explicit voice directive preceding this block, if any. */
  voiceDirectiveLine?: number | null;
  /** Whether this block has an explicit per-block voice override directive. */
  hasVoiceOverride?: boolean;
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

export interface McpHistoryEntry {
  id: string;
  tool: string;
  title: string;
  audioPath: string;
  voice: string;
  rate: string;
  pitch: string;
  durationSecs: number;
  bytes: number;
  cueCount: number;
  blockCount?: number | null;
  textPreview: string;
  writtenFiles: string[];
  createdAtMs: number;
  fileExists: boolean;
}

export interface McpHistoryListResponse {
  historyPath: string;
  entries: McpHistoryEntry[];
}

export interface LocalVoiceProfile {
  id: string;
  name: string;
  locale: string;
  refAudioPath: string;
  refText: string;
  durationSecs: number;
  createdAtMs: number;
  contentHash: string;
}

export interface LocalVoiceConfig {
  enabled: boolean;
  mode: "managed" | "custom" | string;
  activeModelId: string;
  mirror: "hf-mirror" | "huggingface" | string;
  idleUnloadMinutes: number;
  customEndpointUrl: string;
}

export interface LocalHardwareInfo {
  os: string;
  arch: string;
  cpuBrand: string;
  totalMemoryGb: number;
  isAppleSilicon: boolean;
  recommendedModelId: string;
  acceleratorLabel: string;
  hasUv: boolean;
  hasPython: boolean;
  hasFfmpeg: boolean;
  dataDir: string;
}

export interface LocalModelInfo {
  id: string;
  name: string;
  descriptionZh: string;
  descriptionEn: string;
  sizeLabel: string;
  tagsZh: string[];
  tagsEn: string[];
  recommended: boolean;
  managedInstallable: boolean;
  installed: boolean;
  installedBytes: number;
  active: boolean;
  platformNoteZh: string;
  platformNoteEn: string;
}

export interface LocalEngineStatus {
  state: "running" | "idle" | "installing" | "error" | "disabled" | string;
  endpointUrl: string;
  activeModelId: string;
  pid?: number | null;
  lastError?: string | null;
  installingModelId?: string | null;
  installProgress?: number | null;
  installMessage?: string | null;
}

export interface LocalInstallProgressPayload {
  modelId: string;
  percent: number;
  stage: string;
  message: string;
  done: boolean;
  error?: string | null;
}

export interface LocalModelStorageStats {
  modelsDir: string;
  totalBytes: number;
  weightsBytes: number;
  envsBytes: number;
}

export interface SaveLocalVoiceInput {
  name: string;
  locale: string;
  refText: string;
  audioBase64: string;
  audioExt?: string;
  durationSecs?: number;
}

export interface PronunciationRule {
  id: string;
  pattern: string;
  replacement: string;
  enabled: boolean;
  caseSensitive: boolean;
}

export type CloudProviderId = "openai" | "minimax" | "azure" | "fish";

export interface OpenAiTtsConfig {
  enabled: boolean;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface MiniMaxTtsConfig {
  enabled: boolean;
  apiKey: string;
  groupId: string;
  baseUrl: string;
  model: string;
}

export interface AzureTtsConfig {
  enabled: boolean;
  apiKey: string;
  region: string;
  customEndpoint: string;
  defaultStyle: string;
  styleDegree: number;
}

export interface FishAudioVoiceEntry {
  name: string;
  referenceId: string;
}

export interface FishAudioTtsConfig {
  enabled: boolean;
  apiKey: string;
  baseUrl: string;
  model: string;
  customVoices: FishAudioVoiceEntry[];
}

export interface CloudTtsConfig {
  openai: OpenAiTtsConfig;
  minimax: MiniMaxTtsConfig;
  azure: AzureTtsConfig;
  fish: FishAudioTtsConfig;
}

export interface CloudProviderTestResult {
  ok: boolean;
  provider: string;
  latencyMs: number;
  bytes: number;
  error?: string | null;
}

export type S3ProviderPreset = "r2" | "s3" | "minio" | "custom";

export interface S3StorageConfig {
  enabled: boolean;
  providerPreset: S3ProviderPreset | string;
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  keyPrefix: string;
  publicBaseUrl: string;
  forcePathStyle: boolean;
  uploadPlayerJs: boolean;
}

export interface S3TestResult {
  ok: boolean;
  statusCode: number;
  latencyMs: number;
  error?: string | null;
}

export interface S3UploadedFile {
  key: string;
  url: string;
  sizeBytes: number;
  contentType: string;
}

export interface S3UploadBundleResult {
  publicDirUrl: string;
  mp3Url: string;
  cuesUrl: string;
  playerJsUrl?: string | null;
  uploadedFiles: S3UploadedFile[];
  latencyMs: number;
}
