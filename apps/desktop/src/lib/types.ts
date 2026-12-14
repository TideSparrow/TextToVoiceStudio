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

export interface StudioDocument {
  id: string;
  title: string;
  markdown: string;
  updatedAt: string;
}
