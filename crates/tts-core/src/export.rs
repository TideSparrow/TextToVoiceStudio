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

/// Formats cues as standard SubRip (`.srt`) subtitles.
pub fn to_srt(cues: &[Cue]) -> String {
    let mut out = String::new();
    for (i, cue) in cues.iter().enumerate() {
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

/// Formats cues as standard WebVTT (`.vtt`) subtitles.
pub fn to_vtt(cues: &[Cue]) -> String {
    let mut out = String::from("WEBVTT\n\n");
    for cue in cues {
        out.push_str(&format!(
            "{} --> {}\n{}\n\n",
            format_timestamp(cue.start, '.'),
            format_timestamp(cue.end, '.'),
            cue.text
        ));
    }
    out
}

/// Serializes the full `cues.json` manifest for `<edge-tts-player>`.
pub fn to_cues_json(manifest: &CuesManifest) -> Result<String> {
    Ok(serde_json::to_string_pretty(manifest)?)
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
}
