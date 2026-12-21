import type { Cue } from "./types";

export interface SubtitleExportOptions {
  /** Max visual width per line (CJK counts as 2, Latin as 1). 0 disables wrapping. */
  maxLineWidth: 0 | 32 | 42 | 60;
  /** Strip trailing sentence punctuation (e.g. 。 . ， ,) for cleaner video captions. */
  stripTrailingPunctuation: boolean;
  /** Prepend UTF-8 BOM (\uFEFF) for legacy Windows / Premiere Pro compatibility. */
  includeBom: boolean;
}

export const DEFAULT_SUBTITLE_OPTIONS: SubtitleExportOptions = {
  maxLineWidth: 42,
  stripTrailingPunctuation: false,
  includeBom: false,
};

const STORAGE_KEY = "ets-subtitle-options-v1";

export function loadSubtitleOptions(): SubtitleExportOptions {
  if (typeof window === "undefined") return DEFAULT_SUBTITLE_OPTIONS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SUBTITLE_OPTIONS;
    const parsed = JSON.parse(raw) as Partial<SubtitleExportOptions>;
    const maxLineWidth =
      parsed.maxLineWidth === 0 ||
      parsed.maxLineWidth === 32 ||
      parsed.maxLineWidth === 42 ||
      parsed.maxLineWidth === 60
        ? parsed.maxLineWidth
        : DEFAULT_SUBTITLE_OPTIONS.maxLineWidth;
    return {
      maxLineWidth,
      stripTrailingPunctuation: Boolean(parsed.stripTrailingPunctuation),
      includeBom: Boolean(parsed.includeBom),
    };
  } catch {
    return DEFAULT_SUBTITLE_OPTIONS;
  }
}

export function saveSubtitleOptions(options: SubtitleExportOptions): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
  } catch {
    // Ignore storage quota issues
  }
}

function isWideChar(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) ||
    (cp >= 0x2e80 && cp <= 0x9fff) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6)
  );
}

function charVisualWidth(ch: string): number {
  const cp = ch.codePointAt(0) ?? 0;
  return isWideChar(cp) ? 2 : 1;
}

function stringVisualWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    width += charVisualWidth(ch);
  }
  return width;
}

function sanitizeCueText(
  raw: string,
  stripTrailingPunctuation: boolean
): string {
  let cleaned = raw
    .replace(/\r?\n+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/-->/g, "—>")
    .trim();
  if (stripTrailingPunctuation) {
    cleaned = cleaned.replace(/[。，、；：.,;:]+$/u, "").trim();
  }
  return cleaned;
}

function wrapSubtitleText(text: string, maxWidth: number): string {
  if (maxWidth <= 0 || stringVisualWidth(text) <= maxWidth) {
    return text;
  }

  const chars = Array.from(text);
  const lines: string[] = [];
  let start = 0;

  while (start < chars.length) {
    // Skip leading spaces on subsequent lines
    while (start < chars.length && chars[start] === " ") {
      start += 1;
    }
    if (start >= chars.length) break;

    let width = 0;
    let end = start;
    let lastBreak = -1;

    while (end < chars.length) {
      const ch = chars[end];
      const w = charVisualWidth(ch);
      if (width + w > maxWidth && end > start) {
        break;
      }
      width += w;
      end += 1;

      if (
        ch === " " ||
        ch === "," ||
        ch === ";" ||
        ch === "，" ||
        ch === "、" ||
        ch === "；" ||
        ch === "。" ||
        ch === "！" ||
        ch === "？" ||
        ch === "："
      ) {
        lastBreak = end;
      }
    }

    if (end >= chars.length) {
      const segment = chars.slice(start).join("").trim();
      if (segment) lines.push(segment);
      break;
    }

    // Prefer breaking at punctuation/whitespace if it's in the second half of the line
    const splitAt =
      lastBreak > start && lastBreak - start >= Math.floor((end - start) * 0.45)
        ? lastBreak
        : end;
    const segment = chars.slice(start, splitAt).join("").trim();
    if (segment) lines.push(segment);
    start = splitAt;
  }

  return lines.join("\n");
}

function formatTimestamp(seconds: number, millisSep: "," | "."): string {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const ms = totalMs % 1000;
  const totalSecs = Math.floor(totalMs / 1000);
  const secs = totalSecs % 60;
  const totalMins = Math.floor(totalSecs / 60);
  const mins = totalMins % 60;
  const hours = Math.floor(totalMins / 60);
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}${millisSep}${String(ms).padStart(3, "0")}`;
}

interface NormalizedCue {
  start: number;
  end: number;
  text: string;
}

function normalizeCues(
  cues: Cue[],
  options: SubtitleExportOptions
): NormalizedCue[] {
  const normalized: NormalizedCue[] = [];
  for (const cue of cues) {
    const cleaned = sanitizeCueText(cue.text, options.stripTrailingPunctuation);
    if (!cleaned) continue;
    const text = wrapSubtitleText(cleaned, options.maxLineWidth);
    const start = Math.max(0, Number.isFinite(cue.start) ? cue.start : 0);
    const rawEnd = Math.max(
      start + 0.05,
      Number.isFinite(cue.end) ? cue.end : start + 0.05
    );
    normalized.push({ start, end: rawEnd, text });
  }

  // Clamp overlapping timestamps so Premiere / CapCut / DaVinci import cleanly
  for (let i = 0; i < normalized.length - 1; i += 1) {
    const cur = normalized[i];
    const next = normalized[i + 1];
    if (cur.end > next.start) {
      cur.end = Math.max(cur.start + 0.05, next.start);
      if (next.start < cur.end) {
        next.start = cur.end;
        if (next.end < next.start + 0.05) {
          next.end = next.start + 0.05;
        }
      }
    }
  }

  return normalized;
}

export function formatSubtitles(
  cues: Cue[],
  format: "srt" | "vtt",
  options: SubtitleExportOptions = DEFAULT_SUBTITLE_OPTIONS
): string {
  const normalized = normalizeCues(cues, options);
  const sep = format === "srt" ? "," : ".";
  const parts: string[] = [];

  if (format === "vtt") {
    parts.push("WEBVTT\n");
  }

  normalized.forEach((cue, idx) => {
    const timing = `${formatTimestamp(cue.start, sep)} --> ${formatTimestamp(cue.end, sep)}`;
    if (format === "srt") {
      parts.push(`${idx + 1}\n${timing}\n${cue.text}\n`);
    } else {
      parts.push(`${timing}\n${cue.text}\n`);
    }
  });

  const body = parts.join("\n") + (parts.length > 0 ? "\n" : "");
  return options.includeBom ? `\uFEFF${body}` : body;
}
