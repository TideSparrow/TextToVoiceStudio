use serde::{Deserialize, Serialize};

use crate::aligner::Cue;
use crate::error::Result;
use crate::parser::DocumentBlock;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CuesManifest {
    pub version: String,
    pub title: String,
    pub audio_url: String,
    pub duration: f64,
    pub blocks: Vec<DocumentBlock>,
    pub cues: Vec<Cue>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubtitleOptions {
    /// Max visual width per line (CJK wide chars count as 2, ASCII/Latin as 1). `0` disables wrapping.
    pub max_line_width: usize,
    /// Strip trailing punctuation (`。`, `.`, `，`, `,`, etc.) for cleaner video captions.
    pub strip_trailing_punctuation: bool,
    /// Prepend UTF-8 BOM (`\u{FEFF}`) for legacy Windows / NLE compatibility.
    pub include_bom: bool,
}

impl Default for SubtitleOptions {
    fn default() -> Self {
        Self {
            max_line_width: 0,
            strip_trailing_punctuation: false,
            include_bom: false,
        }
    }
}

/// Formats cues as standard SubRip (`.srt`) subtitles with sanitized text and non-overlapping timing.
pub fn to_srt(cues: &[Cue]) -> String {
    to_srt_with_options(cues, &SubtitleOptions::default())
}

/// Formats cues as SubRip (`.srt`) subtitles with customizable wrapping, punctuation, and BOM options.
pub fn to_srt_with_options(cues: &[Cue], options: &SubtitleOptions) -> String {
    let normalized = normalize_cues(cues, options);
    let mut out = String::new();
    if options.include_bom {
        out.push('\u{FEFF}');
    }
    for (i, cue) in normalized.iter().enumerate() {
        out.push_str(&format!(
            "{}\n{} --> {}\n{}\n\n",
            i + 1,
            format_timestamp(cue.start, ','),
            format_timestamp(cue.end, ','),
            cue.text
        ));
    }
    out
}

/// Formats cues as standard WebVTT (`.vtt`) subtitles with sanitized text and non-overlapping timing.
pub fn to_vtt(cues: &[Cue]) -> String {
    to_vtt_with_options(cues, &SubtitleOptions::default())
}

/// Formats cues as WebVTT (`.vtt`) subtitles with customizable wrapping, punctuation, and BOM options.
pub fn to_vtt_with_options(cues: &[Cue], options: &SubtitleOptions) -> String {
    let normalized = normalize_cues(cues, options);
    let mut out = String::new();
    if options.include_bom {
        out.push('\u{FEFF}');
    }
    out.push_str("WEBVTT\n\n");
    for cue in &normalized {
        out.push_str(&format!(
            "{} --> {}\n{}\n\n",
            format_timestamp(cue.start, '.'),
            format_timestamp(cue.end, '.'),
            cue.text
        ));
    }
    out
}

/// Serializes the full `cues.json` manifest for `<voxfoundry-player>`.
pub fn to_cues_json(manifest: &CuesManifest) -> Result<String> {
    Ok(serde_json::to_string_pretty(manifest)?)
}

struct NormalizedCue {
    start: f64,
    end: f64,
    text: String,
}

fn normalize_cues(cues: &[Cue], options: &SubtitleOptions) -> Vec<NormalizedCue> {
    let mut result: Vec<NormalizedCue> = Vec::with_capacity(cues.len());
    for cue in cues {
        let cleaned = sanitize_cue_text(&cue.text, options.strip_trailing_punctuation);
        if cleaned.is_empty() {
            continue;
        }
        let text = wrap_subtitle_text(&cleaned, options.max_line_width);
        let start = if cue.start.is_finite() {
            cue.start.max(0.0)
        } else {
            0.0
        };
        let end = if cue.end.is_finite() {
            cue.end.max(start + 0.05)
        } else {
            start + 0.05
        };
        result.push(NormalizedCue { start, end, text });
    }

    // Ensure monotonically non-overlapping timestamps for strict NLE / player compatibility.
    for i in 0..result.len().saturating_sub(1) {
        let next_start = result[i + 1].start;
        if result[i].end > next_start {
            let clamped = next_start.max(result[i].start + 0.05);
            result[i].end = clamped;
            if result[i + 1].start < clamped {
                result[i + 1].start = clamped;
                if result[i + 1].end < clamped + 0.05 {
                    result[i + 1].end = clamped + 0.05;
                }
            }
        }
    }

    result
}

fn sanitize_cue_text(raw: &str, strip_trailing_punctuation: bool) -> String {
    let collapsed = raw
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .replace("-->", "—>");
    let trimmed = collapsed.trim();
    if !strip_trailing_punctuation {
        return trimmed.to_string();
    }
    trimmed
        .trim_end_matches(|c: char| matches!(c, '。' | '，' | '、' | '；' | '：' | '.' | ',' | ';' | ':'))
        .trim()
        .to_string()
}

fn char_visual_width(ch: char) -> usize {
    let cp = ch as u32;
    let wide = (0x1100..=0x115F).contains(&cp)
        || (0x2E80..=0x9FFF).contains(&cp)
        || (0xAC00..=0xD7A3).contains(&cp)
        || (0xF900..=0xFAFF).contains(&cp)
        || (0xFE10..=0xFE6F).contains(&cp)
        || (0xFF00..=0xFF60).contains(&cp)
        || (0xFFE0..=0xFFE6).contains(&cp);
    if wide { 2 } else { 1 }
}

fn wrap_subtitle_text(text: &str, max_width: usize) -> String {
    if max_width == 0 {
        return text.to_string();
    }
    let total_width: usize = text.chars().map(char_visual_width).sum();
    if total_width <= max_width {
        return text.to_string();
    }

    let chars: Vec<char> = text.chars().collect();
    let mut lines: Vec<String> = Vec::new();
    let mut start = 0usize;

    while start < chars.len() {
        while start < chars.len() && chars[start] == ' ' {
            start += 1;
        }
        if start >= chars.len() {
            break;
        }

        let mut width = 0usize;
        let mut end = start;
        let mut last_break: Option<usize> = None;

        while end < chars.len() {
            let ch = chars[end];
            let w = char_visual_width(ch);
            if width + w > max_width && end > start {
                break;
            }
            width += w;
            end += 1;

            if matches!(
                ch,
                ' ' | ',' | ';' | '，' | '、' | '；' | '。' | '！' | '？' | '：'
            ) {
                last_break = Some(end);
            }
        }

        if end >= chars.len() {
            let seg: String = chars[start..].iter().collect();
            let trimmed = seg.trim();
            if !trimmed.is_empty() {
                lines.push(trimmed.to_string());
            }
            break;
        }

        let min_preferred = ((end - start) * 45) / 100;
        let split_at = match last_break {
            Some(lb) if lb > start && (lb - start) >= min_preferred => lb,
            _ => end,
        };
        let seg: String = chars[start..split_at].iter().collect();
        let trimmed = seg.trim();
        if !trimmed.is_empty() {
            lines.push(trimmed.to_string());
        }
        start = split_at;
    }

    lines.join("\n")
}

fn format_timestamp(seconds: f64, millis_sep: char) -> String {
    let total_ms = (seconds.max(0.0) * 1000.0).round() as u64;
    let ms = total_ms % 1000;
    let total_secs = total_ms / 1000;
    let secs = total_secs % 60;
    let total_mins = total_secs / 60;
    let mins = total_mins % 60;
    let hours = total_mins / 60;
    format!("{hours:02}:{mins:02}:{secs:02}{millis_sep}{ms:03}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exports_valid_srt_and_vtt() {
        let cues = vec![
            Cue {
                id: "cue-0001".to_string(),
                block_id: "blk-001".to_string(),
                text: "Hello world.".to_string(),
                start_char: 0,
                end_char: 12,
                start: 0.05,
                end: 1.5,
            },
            Cue {
                id: "cue-0002".to_string(),
                block_id: "blk-001".to_string(),
                text: "Click any sentence to jump.".to_string(),
                start_char: 13,
                end_char: 40,
                start: 1.65,
                end: 3.9,
            },
        ];

        let srt = to_srt(&cues);
        assert!(srt.contains("1\n00:00:00,050 --> 00:00:01,500\nHello world."));
        assert!(srt.contains("2\n00:00:01,650 --> 00:00:03,900\nClick any sentence to jump."));

        let vtt = to_vtt(&cues);
        assert!(vtt.starts_with("WEBVTT\n\n"));
        assert!(vtt.contains("00:00:00.050 --> 00:00:01.500\nHello world."));
    }

    #[test]
    fn sanitizes_arrow_clamps_overlaps_and_wraps_lines() {
        let cues = vec![
            Cue {
                id: "cue-0001".to_string(),
                block_id: "blk-001".to_string(),
                text: "Step A --> Step B with a very long sentence that should wrap cleanly.".to_string(),
                start_char: 0,
                end_char: 69,
                start: 0.0,
                end: 2.5,
            },
            Cue {
                id: "cue-0002".to_string(),
                block_id: "blk-001".to_string(),
                text: "第二句紧接着开始，并且包含中文标点。".to_string(),
                start_char: 0,
                end_char: 18,
                start: 2.0, // overlaps cue 1
                end: 4.0,
            },
        ];

        let opts = SubtitleOptions {
            max_line_width: 32,
            strip_trailing_punctuation: true,
            include_bom: true,
        };
        let srt = to_srt_with_options(&cues, &opts);
        assert!(srt.starts_with('\u{FEFF}'));
        assert!(!srt.contains("Step A --> Step B"));
        assert!(srt.contains("Step A —> Step B"));
        // Cue 1 end should be clamped to 2.000 to avoid overlapping Cue 2
        assert!(srt.contains("00:00:00,000 --> 00:00:02,000"));
        // Trailing Chinese period should be stripped
        assert!(srt.contains("并且包含中文标点\n"));
        assert!(!srt.contains("中文标点。"));
    }
}
