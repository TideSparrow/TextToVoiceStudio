pub mod aligner;
pub mod drm;
pub mod edge;
pub mod error;
pub mod export;
pub mod mcp_history;
pub mod parser;

use std::collections::HashMap;

use aligner::{align_block_cues, Cue};
use edge::{generate_mp3_silence, BoundaryEvent, EdgeTtsClient, SynthesizeRequest};
use error::{Result, TtsError};
use export::{to_cues_json, to_srt, to_vtt, CuesManifest};
use parser::{parse_markdown_blocks, DocumentBlock, ParseOptions};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone)]
pub struct CachedBlockAudio {
    pub audio_mp3: Vec<u8>,
    pub boundaries: Vec<BoundaryEvent>,
    pub duration_secs: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentSynthesisSummary {
    pub blocks: Vec<DocumentBlock>,
    pub cues: Vec<Cue>,
    pub duration_secs: f64,
    pub cache_hits: usize,
    pub synthesized_count: usize,
    pub srt: String,
    pub vtt: String,
    pub cues_json: String,
}

#[derive(Debug, Clone)]
pub struct DocumentSynthesisResult {
    pub audio_mp3: Vec<u8>,
    pub summary: DocumentSynthesisSummary,
}

/// High-level helper that parses Markdown into blocks, synthesizes only cache-missed blocks
/// via Microsoft Edge Neural TTS, concatenates the MP3 frames, and aligns all cues.
pub async fn synthesize_markdown_document(
    client: &EdgeTtsClient,
    title: &str,
    markdown: &str,
    options: &ParseOptions,
    cache: &mut HashMap<String, CachedBlockAudio>,
) -> Result<DocumentSynthesisResult> {
    let blocks = parse_markdown_blocks(markdown, options);
    let mut combined_mp3: Vec<u8> = Vec::new();
    let mut all_cues: Vec<Cue> = Vec::new();
    let mut cursor_secs = 0.0_f64;
    let mut cache_hits = 0usize;
    let mut synthesized_count = 0usize;

    let mut spoken_blocks: Vec<DocumentBlock> = Vec::with_capacity(blocks.len());

    // Synthesize cache-missed blocks with bounded concurrency (up to 3 at a time)
    // to keep multi-paragraph Markdown documents fast while staying polite to Edge TTS.
    let mut missing_indices: Vec<usize> = Vec::new();
    let mut seen_missing_hashes = std::collections::HashSet::new();
    for (idx, block) in blocks.iter().enumerate() {
        if !cache.contains_key(&block.content_hash)
            && seen_missing_hashes.insert(block.content_hash.clone())
        {
            missing_indices.push(idx);
        }
    }

    if !missing_indices.is_empty() {
        let sem = std::sync::Arc::new(tokio::sync::Semaphore::new(3));
        let mut futs = Vec::with_capacity(missing_indices.len());

        for idx in missing_indices {
            let block = &blocks[idx];
            let req = SynthesizeRequest {
                text: block.plain_text.clone(),
                voice: block.voice.clone(),
                rate: block.rate.clone(),
                pitch: block.pitch.clone(),
                volume: "+0%".to_string(),
            };
            let hash = block.content_hash.clone();
            let permit_sem = sem.clone();

            futs.push(async move {
                let _permit = permit_sem.acquire_owned().await.expect("semaphore closed");
                // `EdgeTtsClient::synthesize` handles automatic long-text chunking and per-chunk retries.
                let res = client.synthesize(&req).await;
                (hash, res)
            });
        }

        let results = futures_util::future::join_all(futs).await;
        for (hash, res) in results {
            match res {
                Ok(output) => {
                    synthesized_count += 1;
                    cache.insert(
                        hash,
                        CachedBlockAudio {
                            audio_mp3: output.audio_mp3,
                            boundaries: output.boundaries,
                            duration_secs: output.duration_secs,
                        },
                    );
                }
                Err(TtsError::NoAudioReceived) | Err(TtsError::EmptyText) => {
                    // Gracefully skip blocks that contain no speakable speech.
                }
                Err(err) => return Err(err),
            }
        }
    }

    for block in &blocks {
        let Some(entry) = cache.get(&block.content_hash) else {
            continue;
        };
        if !seen_missing_hashes.contains(&block.content_hash) {
            cache_hits += 1;
        }

        if block.pause_before_ms > 0 {
            let (silence_mp3, silence_secs) = generate_mp3_silence(block.pause_before_ms);
            combined_mp3.extend_from_slice(&silence_mp3);
            cursor_secs += silence_secs;
        }

        combined_mp3.extend_from_slice(&entry.audio_mp3);
        let block_cues = align_block_cues(
            &block.id,
            &block.plain_text,
            &entry.boundaries,
            cursor_secs,
            entry.duration_secs,
            all_cues.len(),
        );
        cursor_secs += entry.duration_secs;
        all_cues.extend(block_cues);
        spoken_blocks.push(block.clone());
    }

    if combined_mp3.is_empty() {
        return Err(TtsError::NoAudioReceived);
    }

    let manifest = CuesManifest {
        version: "1.0".to_string(),
        title: title.to_string(),
        audio_url: "audio.mp3".to_string(),
        duration: (cursor_secs * 1000.0).round() / 1000.0,
        blocks: spoken_blocks.clone(),
        cues: all_cues.clone(),
    };

    let srt = to_srt(&all_cues);
    let vtt = to_vtt(&all_cues);
    let cues_json = to_cues_json(&manifest)?;

    Ok(DocumentSynthesisResult {
        audio_mp3: combined_mp3,
        summary: DocumentSynthesisSummary {
            blocks: spoken_blocks,
            cues: all_cues,
            duration_secs: manifest.duration,
            cache_hits,
            synthesized_count,
            srt,
            vtt,
            cues_json,
        },
    })
}
