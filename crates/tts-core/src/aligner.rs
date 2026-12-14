use serde::{Deserialize, Serialize};

use crate::edge::{BoundaryEvent, BoundaryKind};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Cue {
    pub id: String,
    pub block_id: String,
    pub text: String,
    /// Character offset (Unicode scalar index) within the block's `plain_text`.
    pub start_char: usize,
    /// Exclusive character offset within the block's `plain_text`.
    pub end_char: usize,
    /// Start timestamp in seconds from the start of the combined audio.
    pub start: f64,
    /// End timestamp in seconds from the start of the combined audio.
    pub end: f64,
}

/// Aligns Edge TTS `SentenceBoundary` events (falling back to grouped `WordBoundary` or
/// sentence-split proportional timing) back onto the source block's `plain_text`.
pub fn align_block_cues(
    block_id: &str,
    plain_text: &str,
    boundaries: &[BoundaryEvent],
    time_offset_secs: f64,
    fallback_duration_secs: f64,
    starting_cue_index: usize,
) -> Vec<Cue> {
    let sentence_events: Vec<&BoundaryEvent> = boundaries
        .iter()
        .filter(|b| b.kind == BoundaryKind::Sentence && !b.text.trim().is_empty())
        .collect();

    if !sentence_events.is_empty() {
        return align_events_to_text(
            block_id,
            plain_text,
            &sentence_events,
            time_offset_secs,
            starting_cue_index,
        );
    }

    // Fallback: group WordBoundary events into sentences by punctuation.
    let word_events: Vec<&BoundaryEvent> = boundaries
        .iter()
        .filter(|b| b.kind == BoundaryKind::Word && !b.text.trim().is_empty())
        .collect();

    if !word_events.is_empty() {
        let grouped = group_words_into_sentences(&word_events);
        let refs: Vec<&BoundaryEvent> = grouped.iter().collect();
        return align_events_to_text(
            block_id,
            plain_text,
            &refs,
            time_offset_secs,
            starting_cue_index,
        );
    }

    // Last resort: proportional sentence splitting across fallback_duration_secs.
    let sentences = split_sentences_with_offsets(plain_text);
    let total_chars: usize = sentences
        .iter()
        .map(|(_, s, e)| e.saturating_sub(*s).max(1))
        .sum::<usize>()
        .max(1);
    let duration = fallback_duration_secs.max(0.5);

    let mut cursor_time = time_offset_secs;
    sentences
        .into_iter()
        .enumerate()
        .map(|(i, (text, start_char, end_char))| {
            let weight = end_char.saturating_sub(start_char).max(1) as f64 / total_chars as f64;
            let seg_dur = duration * weight;
            let start = round3(cursor_time);
            let end = round3(cursor_time + seg_dur);
            cursor_time += seg_dur;
            Cue {
                id: format!("cue-{:04}", starting_cue_index + i + 1),
                block_id: block_id.to_string(),
                text,
                start_char,
                end_char,
                start,
                end,
            }
        })
        .collect()
}

fn align_events_to_text(
    block_id: &str,
    plain_text: &str,
    events: &[&BoundaryEvent],
    time_offset_secs: f64,
    starting_cue_index: usize,
) -> Vec<Cue> {
    let mut cues = Vec::with_capacity(events.len());
    let mut search_byte_pos = 0usize;

    for (idx, ev) in events.iter().enumerate() {
        let needle = ev.text.trim();
        let (start_char, end_char) = if let Some(rel_byte) = plain_text[search_byte_pos..].find(needle) {
            let abs_start_byte = search_byte_pos + rel_byte;
            let abs_end_byte = abs_start_byte + needle.len();
            search_byte_pos = abs_end_byte;
            (
                byte_to_char_idx(plain_text, abs_start_byte),
                byte_to_char_idx(plain_text, abs_end_byte),
            )
        } else {
            let start_c = byte_to_char_idx(plain_text, search_byte_pos);
            let end_c = (start_c + needle.chars().count()).min(plain_text.chars().count());
            (start_c, end_c)
        };

        let start = round3(time_offset_secs + ev.offset_secs);
        let end = round3(time_offset_secs + ev.offset_secs + ev.duration_secs.max(0.05));

        cues.push(Cue {
            id: format!("cue-{:04}", starting_cue_index + idx + 1),
            block_id: block_id.to_string(),
            text: needle.to_string(),
            start_char,
            end_char,
            start,
            end,
        });
    }

    cues
}

fn group_words_into_sentences(words: &[&BoundaryEvent]) -> Vec<BoundaryEvent> {
    let mut result = Vec::new();
    let mut current_text = String::new();
    let mut current_start: Option<f64> = None;
    let mut current_end: f64 = 0.0;

    for w in words {
        if current_start.is_none() {
            current_start = Some(w.offset_secs);
        }
        if !current_text.is_empty() && !starts_with_punctuation(&w.text) {
            current_text.push(' ');
        }
        current_text.push_str(w.text.trim());
        current_end = w.offset_secs + w.duration_secs;

        if ends_sentence(&w.text) {
            let start = current_start.take().unwrap_or(0.0);
            result.push(BoundaryEvent {
                kind: BoundaryKind::Sentence,
                offset_secs: start,
                duration_secs: (current_end - start).max(0.05),
                text: std::mem::take(&mut current_text),
            });
        }
    }

    if !current_text.is_empty() {
        let start = current_start.unwrap_or(0.0);
        result.push(BoundaryEvent {
            kind: BoundaryKind::Sentence,
            offset_secs: start,
            duration_secs: (current_end - start).max(0.05),
            text: current_text,
        });
    }

    result
}

fn starts_with_punctuation(s: &str) -> bool {
    s.chars()
        .next()
        .map(|c| matches!(c, '.' | ',' | '!' | '?' | ';' | ':' | '。' | '，' | '！' | '？'))
        .unwrap_or(false)
}

fn ends_sentence(s: &str) -> bool {
    s.trim_end()
        .chars()
        .last()
        .map(|c| matches!(c, '.' | '!' | '?' | '。' | '！' | '？'))
        .unwrap_or(false)
}

fn split_sentences_with_offsets(text: &str) -> Vec<(String, usize, usize)> {
    let chars: Vec<char> = text.chars().collect();
    let mut out = Vec::new();
    let mut start = 0usize;

    for (i, &ch) in chars.iter().enumerate() {
        if matches!(ch, '.' | '!' | '?' | '。' | '！' | '？' | '\n') {
            let slice: String = chars[start..=i].iter().collect();
            let trimmed = slice.trim();
            if !trimmed.is_empty() {
                let leading_ws = slice.chars().take_while(|c| c.is_whitespace()).count();
                let s_idx = start + leading_ws;
                let e_idx = s_idx + trimmed.chars().count();
                out.push((trimmed.to_string(), s_idx, e_idx));
            }
            start = i + 1;
        }
    }

    if start < chars.len() {
        let slice: String = chars[start..].iter().collect();
        let trimmed = slice.trim();
        if !trimmed.is_empty() {
            let leading_ws = slice.chars().take_while(|c| c.is_whitespace()).count();
            let s_idx = start + leading_ws;
            let e_idx = s_idx + trimmed.chars().count();
            out.push((trimmed.to_string(), s_idx, e_idx));
        }
    }

    out
}

fn byte_to_char_idx(s: &str, byte_idx: usize) -> usize {
    s[..byte_idx.min(s.len())].chars().count()
}

fn round3(v: f64) -> f64 {
    (v * 1000.0).round() / 1000.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aligns_sentence_boundaries_with_char_offsets_and_time_shift() {
        let text = "Hello world. Edge TTS is fast.";
        let boundaries = vec![
            BoundaryEvent {
                kind: BoundaryKind::Sentence,
                offset_secs: 0.1,
                duration_secs: 1.2,
                text: "Hello world.".to_string(),
            },
            BoundaryEvent {
                kind: BoundaryKind::Sentence,
                offset_secs: 1.4,
                duration_secs: 1.5,
                text: "Edge TTS is fast.".to_string(),
            },
        ];

        let cues = align_block_cues("blk-001", text, &boundaries, 2.0, 3.0, 0);
        assert_eq!(cues.len(), 2);
        assert_eq!(cues[0].start_char, 0);
        assert_eq!(cues[0].end_char, 12);
        assert_eq!(cues[0].start, 2.1);
        assert_eq!(cues[0].end, 3.3);
        assert_eq!(cues[1].start_char, 13);
        assert_eq!(cues[1].end_char, 30);
        assert_eq!(cues[1].start, 3.4);
        assert_eq!(cues[1].end, 4.9);
    }
}
