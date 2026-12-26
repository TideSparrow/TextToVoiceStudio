pub mod aligner;
pub mod cloud;
pub mod drm;
pub mod edge;
pub mod engine;
pub mod error;
pub mod export;
pub mod mcp_history;
pub mod parser;
pub mod pronunciation;

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};

use aligner::{align_block_cues, Cue};
use cloud::{
    detect_cloud_provider, is_cloud_voice, is_fish_audio_voice, strip_emotion_tags,
    synthesize_cloud_request, CloudTtsConfig,
};
use edge::{generate_mp3_silence, BoundaryEvent, EdgeTtsClient, SynthesizeRequest};
use engine::{
    detect_local_unsupported_language, is_local_voice, LocalSynthesisContext, LocalTtsClient,
    TtsEngine,
};
use error::{Result, TtsError};
use export::{to_cues_json, to_srt, to_vtt, CuesManifest};
use futures_util::stream::{FuturesUnordered, StreamExt};
use parser::{parse_markdown_blocks, DocumentBlock, ParseOptions};
use pronunciation::{apply_pronunciation_rules, PronunciationRule};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SynthesisProgress {
    pub completed_blocks: usize,
    pub total_blocks: usize,
    pub cache_hits: usize,
}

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
    synthesize_markdown_document_with_progress(client, title, markdown, options, cache, None, |_| {})
        .await
}

/// Same as `synthesize_markdown_document`, but supports cooperative cancellation via an
/// `AtomicBool` and reports real-time per-block progress as each block finishes.
pub async fn synthesize_markdown_document_with_progress<F>(
    client: &EdgeTtsClient,
    title: &str,
    markdown: &str,
    options: &ParseOptions,
    cache: &mut HashMap<String, CachedBlockAudio>,
    cancel: Option<&AtomicBool>,
    on_progress: F,
) -> Result<DocumentSynthesisResult>
where
    F: FnMut(SynthesisProgress),
{
    synthesize_markdown_document_with_router(
        client,
        None,
        title,
        markdown,
        options,
        cache,
        cancel,
        on_progress,
    )
    .await
}

/// Multi-engine Markdown synthesis: routes `local:<id>` blocks to the local voice cloning engine
/// (when `local_ctx` is provided) and all other blocks to Microsoft Edge Neural TTS.
pub async fn synthesize_markdown_document_with_router<F>(
    client: &EdgeTtsClient,
    local_ctx: Option<&LocalSynthesisContext>,
    title: &str,
    markdown: &str,
    options: &ParseOptions,
    cache: &mut HashMap<String, CachedBlockAudio>,
    cancel: Option<&AtomicBool>,
    on_progress: F,
) -> Result<DocumentSynthesisResult>
where
    F: FnMut(SynthesisProgress),
{
    synthesize_markdown_document_full(
        client,
        local_ctx,
        &[],
        title,
        markdown,
        options,
        cache,
        cancel,
        on_progress,
    )
    .await
}

/// Full Markdown synthesis pipeline with multi-engine routing and custom pronunciation rules.
#[allow(clippy::too_many_arguments)]
pub async fn synthesize_markdown_document_full<F>(
    client: &EdgeTtsClient,
    local_ctx: Option<&LocalSynthesisContext>,
    pronunciation_rules: &[PronunciationRule],
    title: &str,
    markdown: &str,
    options: &ParseOptions,
    cache: &mut HashMap<String, CachedBlockAudio>,
    cancel: Option<&AtomicBool>,
    on_progress: F,
) -> Result<DocumentSynthesisResult>
where
    F: FnMut(SynthesisProgress),
{
    synthesize_markdown_document_with_cloud(
        client,
        local_ctx,
        None,
        pronunciation_rules,
        title,
        markdown,
        options,
        cache,
        cancel,
        on_progress,
    )
    .await
}

/// Full Markdown synthesis pipeline supporting Edge Neural TTS, Local Voice Cloning,
/// and BYOK Cloud TTS providers (OpenAI / MiniMax / Azure) via `TtsEngine`.
#[allow(clippy::too_many_arguments)]
pub async fn synthesize_markdown_document_with_cloud<F>(
    client: &EdgeTtsClient,
    local_ctx: Option<&LocalSynthesisContext>,
    cloud_cfg: Option<&CloudTtsConfig>,
    pronunciation_rules: &[PronunciationRule],
    title: &str,
    markdown: &str,
    options: &ParseOptions,
    cache: &mut HashMap<String, CachedBlockAudio>,
    cancel: Option<&AtomicBool>,
    mut on_progress: F,
) -> Result<DocumentSynthesisResult>
where
    F: FnMut(SynthesisProgress),
{
    let is_cancelled = || cancel.is_some_and(|flag| flag.load(Ordering::Relaxed));
    if is_cancelled() {
        return Err(TtsError::Cancelled);
    }

    let blocks = parse_markdown_blocks(markdown, options);
    let total_blocks = blocks.len();
    let mut cursor_secs = 0.0_f64;
    let mut cache_hits = 0usize;
    let mut synthesized_count = 0usize;

    let mut spoken_blocks: Vec<DocumentBlock> = Vec::with_capacity(blocks.len());

    // Synthesize cache-missed blocks with bounded concurrency (up to 3 at a time)
    // to keep multi-paragraph Markdown documents fast while staying polite to Edge TTS.
    let mut missing_indices: Vec<usize> = Vec::new();
    let mut seen_missing_hashes = std::collections::HashSet::new();
    let mut hash_block_counts: HashMap<String, usize> = HashMap::new();
    let mut initial_cached_blocks = 0usize;

    let block_cache_key = |block: &DocumentBlock| -> String {
        if let (Some(cfg), Some((provider, _))) = (cloud_cfg, detect_cloud_provider(&block.voice)) {
            format!("{}|{}", block.content_hash, cfg.cache_fingerprint(provider))
        } else {
            block.content_hash.clone()
        }
    };

    for (idx, block) in blocks.iter().enumerate() {
        let key = block_cache_key(block);
        if cache.contains_key(&key) {
            initial_cached_blocks += 1;
        } else {
            *hash_block_counts.entry(key.clone()).or_insert(0) += 1;
            if seen_missing_hashes.insert(key) {
                missing_indices.push(idx);
            }
        }
    }

    let mut completed_blocks = initial_cached_blocks;
    on_progress(SynthesisProgress {
        completed_blocks,
        total_blocks,
        cache_hits: initial_cached_blocks,
    });

    if !missing_indices.is_empty() {
        let local_client = LocalTtsClient::new();
        let sem = std::sync::Arc::new(tokio::sync::Semaphore::new(3));
        let local_sem = std::sync::Arc::new(tokio::sync::Semaphore::new(1));
        let mut futs = FuturesUnordered::new();

        for idx in missing_indices {
            let block = &blocks[idx];
            let base_text = if is_fish_audio_voice(&block.voice) {
                block.plain_text.clone()
            } else {
                strip_emotion_tags(&block.plain_text)
            };
            let spoken_text = apply_pronunciation_rules(&base_text, pronunciation_rules);
            let req = SynthesizeRequest {
                text: spoken_text,
                voice: block.voice.clone(),
                rate: block.rate.clone(),
                pitch: block.pitch.clone(),
                volume: "+0%".to_string(),
            };
            let hash = block_cache_key(block);
            let permit_sem = if is_local_voice(&req.voice) {
                local_sem.clone()
            } else {
                sem.clone()
            };
            let local_client_ref = local_client.clone();

            futs.push(async move {
                let _permit = permit_sem.acquire_owned().await.expect("semaphore closed");
                if cancel.is_some_and(|flag| flag.load(Ordering::Relaxed)) {
                    return (hash, Err(TtsError::Cancelled));
                }
                let res = if is_local_voice(&req.voice) {
                    if let Some((_lang, fallback_voice)) =
                        detect_local_unsupported_language(&req.text)
                    {
                        let mut fallback_req = req.clone();
                        fallback_req.voice = fallback_voice.to_string();
                        TtsEngine::synthesize(client, &fallback_req).await
                    } else {
                        match local_ctx {
                            Some(ctx) => local_client_ref.synthesize(ctx, &req).await,
                            None => Err(TtsError::InvalidRequest(format!(
                                "Voice '{}' requires the Local Voice engine. Please enable and start it in Settings -> Local Voice & Clone.",
                                req.voice
                            ))),
                        }
                    }
                } else if is_cloud_voice(&req.voice) {
                    match cloud_cfg {
                        Some(cfg) => synthesize_cloud_request(cfg, &req).await,
                        None => Err(TtsError::InvalidRequest(format!(
                            "Voice '{}' requires a Cloud TTS provider. Please configure it in Settings -> Cloud TTS.",
                            req.voice
                        ))),
                    }
                } else {
                    // `EdgeTtsClient::synthesize` handles automatic long-text chunking and per-chunk retries.
                    TtsEngine::synthesize(client, &req).await
                };
                (hash, res)
            });
        }

        while let Some((hash, res)) = futs.next().await {
            if is_cancelled() {
                return Err(TtsError::Cancelled);
            }
            let block_count = hash_block_counts.get(&hash).copied().unwrap_or(1);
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
            completed_blocks = (completed_blocks + block_count).min(total_blocks);
            on_progress(SynthesisProgress {
                completed_blocks,
                total_blocks,
                cache_hits: initial_cached_blocks,
            });
        }
    }

    if is_cancelled() {
        return Err(TtsError::Cancelled);
    }

    // Pre-calculate exact MP3 output capacity (audio + pause silence frames) to avoid
    // repeated large buffer reallocations on 100+ block documents.
    let estimated_mp3_bytes: usize = blocks
        .iter()
        .filter_map(|block| {
            let key = block_cache_key(block);
            let entry = cache.get(&key)?;
            let silence_bytes = if block.pause_before_ms > 0 {
                ((block.pause_before_ms as usize).div_ceil(24)).max(1) * 144
            } else {
                0
            };
            Some(entry.audio_mp3.len() + silence_bytes)
        })
        .sum();
    let mut combined_mp3: Vec<u8> = Vec::with_capacity(estimated_mp3_bytes);
    let mut all_cues: Vec<Cue> = Vec::with_capacity(blocks.len().saturating_mul(2));

    for block in &blocks {
        let key = block_cache_key(block);
        let Some(entry) = cache.get(&key) else {
            continue;
        };
        if !seen_missing_hashes.contains(&key) {
            cache_hits += 1;
        }

        if block.pause_before_ms > 0 {
            let (silence_mp3, silence_secs) = generate_mp3_silence(block.pause_before_ms);
            combined_mp3.extend_from_slice(&silence_mp3);
            cursor_secs += silence_secs;
        }

        combined_mp3.extend_from_slice(&entry.audio_mp3);
        let display_text = strip_emotion_tags(&block.plain_text);
        let block_cues = align_block_cues(
            &block.id,
            &display_text,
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

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn synthesis_respects_pre_set_cancellation_flag() {
        let client = EdgeTtsClient::new();
        let mut cache = HashMap::new();
        let cancel = AtomicBool::new(true);
        let options = ParseOptions::default();

        let err = synthesize_markdown_document_with_progress(
            &client,
            "Test",
            "# Hello\n\nWorld.",
            &options,
            &mut cache,
            Some(&cancel),
            |_| {},
        )
        .await
        .expect_err("should cancel before synthesizing");

        assert!(matches!(err, TtsError::Cancelled));
    }

    #[tokio::test]
    async fn synthesis_reports_cached_progress_without_network() {
        let client = EdgeTtsClient::new();
        let options = ParseOptions::default();
        let md = "First cached paragraph.\n\nSecond cached paragraph.";
        let blocks = parse_markdown_blocks(md, &options);
        assert_eq!(blocks.len(), 2);

        let mut cache = HashMap::new();
        for blk in &blocks {
            cache.insert(
                blk.content_hash.clone(),
                CachedBlockAudio {
                    audio_mp3: vec![0xFF, 0xFB, 0x90, 0x00],
                    boundaries: Vec::new(),
                    duration_secs: 1.5,
                },
            );
        }

        let mut updates = Vec::new();
        let res = synthesize_markdown_document_with_progress(
            &client,
            "Cached Doc",
            md,
            &options,
            &mut cache,
            None,
            |p| updates.push(p),
        )
        .await
        .expect("cached doc should succeed offline");

        assert_eq!(res.summary.cache_hits, 2);
        assert_eq!(res.summary.synthesized_count, 0);
        assert_eq!(updates.len(), 1);
        assert_eq!(updates[0].completed_blocks, 2);
        assert_eq!(updates[0].total_blocks, 2);
        assert_eq!(updates[0].cache_hits, 2);
    }

    #[tokio::test]
    async fn large_document_cached_synthesis_preserves_order_pauses_and_timing() {
        let client = EdgeTtsClient::new();
        let options = ParseOptions::default();

        // Build a 150-block document with pauses every 10th block.
        let mut md = String::new();
        for i in 0..150 {
            if i > 0 && i % 10 == 0 {
                md.push_str("<!-- pause: 480ms -->\n\n");
            }
            md.push_str(&format!("Paragraph number {i} for stress testing.\n\n"));
        }

        let blocks = parse_markdown_blocks(&md, &options);
        assert_eq!(blocks.len(), 150);

        let mut cache = HashMap::new();
        for blk in &blocks {
            cache.insert(
                blk.content_hash.clone(),
                CachedBlockAudio {
                    audio_mp3: vec![0xFF, 0xF3, 0x64, 0xC4],
                    boundaries: Vec::new(),
                    duration_secs: 1.0,
                },
            );
        }

        let res = synthesize_markdown_document(&client, "Large Doc", &md, &options, &mut cache)
            .await
            .expect("large cached document should succeed");

        assert_eq!(res.summary.blocks.len(), 150);
        assert_eq!(res.summary.cache_hits, 150);
        assert_eq!(res.summary.synthesized_count, 0);
        // 150 * 1.0s + 14 pauses * 0.48s = 156.72s
        assert!(
            (res.summary.duration_secs - 156.72).abs() < 0.05,
            "unexpected duration: {}",
            res.summary.duration_secs
        );
        // Cues should be monotonically ordered
        for pair in res.summary.cues.windows(2) {
            assert!(pair[0].end <= pair[1].start + 1e-6);
        }
    }

    #[tokio::test]
    async fn deduplicates_identical_cached_blocks_and_strips_emotion_tags_in_cues() {
        let client = EdgeTtsClient::new();
        let options = ParseOptions::default();
        let md = "[excited] Same line repeated.\n\n[excited] Same line repeated.";
        let blocks = parse_markdown_blocks(md, &options);
        assert_eq!(blocks.len(), 2);
        assert_eq!(blocks[0].content_hash, blocks[1].content_hash);

        let mut cache = HashMap::new();
        cache.insert(
            blocks[0].content_hash.clone(),
            CachedBlockAudio {
                audio_mp3: vec![0xFF, 0xF3, 0x64, 0xC4],
                boundaries: Vec::new(),
                duration_secs: 2.0,
            },
        );

        let res = synthesize_markdown_document(&client, "Dedup", md, &options, &mut cache)
            .await
            .expect("cached dedup should succeed");

        assert_eq!(res.summary.cache_hits, 2);
        assert_eq!(res.summary.blocks.len(), 2);
        assert_eq!(res.summary.cues.len(), 2);
        assert_eq!(res.summary.cues[0].text, "Same line repeated.");
        assert_eq!(res.summary.cues[1].text, "Same line repeated.");
        assert!((res.summary.cues[1].start - 2.0).abs() < 1e-6);
    }
}
