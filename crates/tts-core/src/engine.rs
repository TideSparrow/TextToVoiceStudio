use std::collections::HashMap;
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use futures_util::future::BoxFuture;
use reqwest::Client;
use serde::{Deserialize, Serialize};

use crate::cloud::is_cloud_voice;
use crate::edge::{BoundaryEvent, BoundaryKind, EdgeTtsClient, RawSynthesisOutput, SynthesizeRequest};
use crate::error::{Result, TtsError};

pub type EngineFuture<'a, T> = BoxFuture<'a, Result<T>>;

/// Pluggable Text-to-Speech engine abstraction implemented by Edge Neural TTS,
/// Local Voice Cloning engines, and BYOK cloud providers (OpenAI, MiniMax, Azure).
pub trait TtsEngine: Send + Sync {
    /// Unique engine identifier (e.g., `"edge"`, `"local"`, `"openai"`, `"minimax"`, `"azure"`).
    fn id(&self) -> &'static str;

    /// Human-readable engine display name.
    fn display_name(&self) -> &'static str;

    /// Whether this engine handles the given voice identifier.
    fn supports_voice(&self, voice: &str) -> bool;

    /// Synthesize a single request into MP3 audio bytes and optional timing boundaries.
    fn synthesize<'a>(&'a self, req: &'a SynthesizeRequest) -> EngineFuture<'a, RawSynthesisOutput>;
}

impl TtsEngine for EdgeTtsClient {
    fn id(&self) -> &'static str {
        "edge"
    }

    fn display_name(&self) -> &'static str {
        "Microsoft Edge Neural TTS"
    }

    fn supports_voice(&self, voice: &str) -> bool {
        !is_local_voice(voice) && !is_cloud_voice(voice)
    }

    fn synthesize<'a>(&'a self, req: &'a SynthesizeRequest) -> EngineFuture<'a, RawSynthesisOutput> {
        Box::pin(EdgeTtsClient::synthesize(self, req))
    }
}

/// `TtsEngine` adapter pairing `LocalTtsClient` with a resolved `LocalSynthesisContext`.
#[derive(Debug, Clone)]
pub struct LocalTtsEngine {
    client: LocalTtsClient,
    ctx: LocalSynthesisContext,
}

impl LocalTtsEngine {
    pub fn new(ctx: LocalSynthesisContext) -> Self {
        Self {
            client: LocalTtsClient::new(),
            ctx,
        }
    }
}

impl TtsEngine for LocalTtsEngine {
    fn id(&self) -> &'static str {
        "local"
    }

    fn display_name(&self) -> &'static str {
        "Local Voice Clone"
    }

    fn supports_voice(&self, voice: &str) -> bool {
        is_local_voice(voice)
    }

    fn synthesize<'a>(&'a self, req: &'a SynthesizeRequest) -> EngineFuture<'a, RawSynthesisOutput> {
        Box::pin(self.client.synthesize(&self.ctx, req))
    }
}

pub const LOCAL_VOICE_PREFIX: &str = "local:";

pub fn is_local_voice(voice: &str) -> bool {
    voice.trim().starts_with(LOCAL_VOICE_PREFIX)
}

pub fn parse_local_voice_id(voice: &str) -> Option<&str> {
    voice
        .trim()
        .strip_prefix(LOCAL_VOICE_PREFIX)
        .map(str::trim)
        .filter(|s| !s.is_empty())
}

/// Detects languages not supported by built-in ZH/EN F5-TTS models (e.g. Japanese / Korean)
/// and returns `(language_label, fallback_edge_voice)` so synthesis can gracefully auto-switch.
pub fn detect_local_unsupported_language(text: &str) -> Option<(&'static str, &'static str)> {
    let mut jp_kana = 0usize;
    let mut ko_hangul = 0usize;
    for ch in text.chars() {
        match ch {
            '\u{3040}'..='\u{309F}' | '\u{30A0}'..='\u{30FF}' => jp_kana += 1,
            '\u{AC00}'..='\u{D7AF}' | '\u{1100}'..='\u{11FF}' => ko_hangul += 1,
            _ => {}
        }
    }
    if jp_kana >= 2 {
        return Some(("ja-JP", "ja-JP-NanamiNeural"));
    }
    if ko_hangul >= 2 {
        return Some(("ko-KR", "ko-KR-SunHiNeural"));
    }
    None
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalVoiceProfile {
    pub id: String,
    pub name: String,
    pub locale: String,
    pub ref_audio_path: String,
    pub ref_text: String,
    pub duration_secs: f64,
    pub created_at_ms: u64,
    pub content_hash: String,
}

#[derive(Debug, Clone)]
pub struct LocalSynthesisContext {
    pub endpoint_url: String,
    pub model_id: String,
    pub profiles: HashMap<String, LocalVoiceProfile>,
}

#[derive(Debug, Serialize)]
struct LocalSynthesizePayload<'a> {
    text: &'a str,
    voice_id: &'a str,
    model_id: &'a str,
    ref_audio_path: &'a str,
    ref_text: &'a str,
    speed: f64,
    format: &'a str,
}

#[derive(Debug, Deserialize)]
struct LocalSynthesizeJsonResponse {
    audio_base64: String,
    #[serde(default)]
    duration_secs: Option<f64>,
}

/// Parse an Edge-style rate string like `"+15%"`, `"-10%"`, or `"+0%"` into a multiplier (e.g. 1.15).
pub fn parse_rate_multiplier(rate: &str) -> f64 {
    let trimmed = rate.trim().trim_end_matches('%');
    match trimmed.parse::<f64>() {
        Ok(pct) => (1.0 + pct / 100.0).clamp(0.5, 2.0),
        Err(_) => 1.0,
    }
}

#[derive(Debug, Clone)]
pub struct LocalTtsClient {
    http: Client,
}

impl Default for LocalTtsClient {
    fn default() -> Self {
        Self::new()
    }
}

/// Split long text into ~max_chars sentence-aligned chunks so each local HTTP request
/// stays fast (~10–20s), never hits HTTP timeouts on 5,000+ char articles, and produces
/// accurate per-chunk timing boundaries for highlight sync.
fn split_local_chunks(text: &str, max_chars: usize) -> Vec<String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    if trimmed.chars().count() <= max_chars {
        return vec![trimmed.to_string()];
    }

    let mut sentences: Vec<String> = Vec::new();
    let mut cur = String::new();
    for ch in trimmed.chars() {
        cur.push(ch);
        let is_break = matches!(ch, '。' | '！' | '？' | '!' | '?' | ';' | '；' | '\n');
        if is_break {
            let s = cur.trim();
            if !s.is_empty() {
                sentences.push(s.to_string());
            }
            cur.clear();
        }
    }
    let tail = cur.trim();
    if !tail.is_empty() {
        sentences.push(tail.to_string());
    }

    let mut chunks: Vec<String> = Vec::new();
    let mut buf = String::new();
    for sent in sentences {
        let sent_len = sent.chars().count();
        if sent_len > max_chars {
            if !buf.is_empty() {
                chunks.push(std::mem::take(&mut buf));
            }
            // Hard-split overly long run-on sentence without punctuation
            let mut piece = String::new();
            for ch in sent.chars() {
                piece.push(ch);
                if piece.chars().count() >= max_chars {
                    chunks.push(std::mem::take(&mut piece));
                }
            }
            if !piece.is_empty() {
                chunks.push(piece);
            }
            continue;
        }

        let buf_len = buf.chars().count();
        if !buf.is_empty() && buf_len + sent_len + 1 > max_chars {
            chunks.push(std::mem::take(&mut buf));
        }
        if !buf.is_empty() && sent.chars().next().is_some_and(|c| c.is_ascii()) {
            buf.push(' ');
        }
        buf.push_str(&sent);
    }
    if !buf.is_empty() {
        chunks.push(buf);
    }
    chunks
}

impl LocalTtsClient {
    pub fn new() -> Self {
        let http = Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(300))
            .build()
            .expect("reqwest client should build");
        Self { http }
    }

    pub async fn health_check(&self, endpoint_url: &str) -> Result<String> {
        let base = endpoint_url.trim_end_matches('/');
        let url = format!("{base}/health");
        let resp = self
            .http
            .get(&url)
            .timeout(Duration::from_secs(5))
            .send()
            .await
            .map_err(TtsError::Http)?;

        if !resp.status().is_success() {
            return Err(TtsError::InvalidRequest(format!(
                "Local TTS health check returned HTTP {}",
                resp.status()
            )));
        }

        let body = resp.text().await.unwrap_or_default();
        Ok(body)
    }

    async fn synthesize_single_chunk(
        &self,
        ctx: &LocalSynthesisContext,
        voice_id: &str,
        profile: &LocalVoiceProfile,
        text: &str,
        rate: &str,
    ) -> Result<(Vec<u8>, f64)> {
        let base = ctx.endpoint_url.trim_end_matches('/');
        let url = format!("{base}/synthesize");
        let payload = LocalSynthesizePayload {
            text,
            voice_id,
            model_id: &ctx.model_id,
            ref_audio_path: &profile.ref_audio_path,
            ref_text: &profile.ref_text,
            speed: parse_rate_multiplier(rate),
            format: "mp3",
        };

        let resp = self
            .http
            .post(&url)
            .json(&payload)
            .send()
            .await
            .map_err(TtsError::Http)?;

        if !resp.status().is_success() {
            let status = resp.status();
            let detail = resp.text().await.unwrap_or_default();
            return Err(TtsError::InvalidRequest(format!(
                "Local TTS engine returned HTTP {status}: {detail}"
            )));
        }

        let content_type = resp
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .unwrap_or("")
            .to_ascii_lowercase();

        let header_duration = resp
            .headers()
            .get("x-audio-duration-secs")
            .and_then(|v| v.to_str().ok())
            .and_then(|s| s.parse::<f64>().ok());

        let (audio_mp3, duration_secs) = if content_type.contains("application/json") {
            let parsed: LocalSynthesizeJsonResponse = resp.json().await.map_err(TtsError::Http)?;
            let bytes = BASE64.decode(parsed.audio_base64.trim()).map_err(|e| {
                TtsError::InvalidRequest(format!("Invalid base64 audio from local TTS: {e}"))
            })?;
            let dur = parsed
                .duration_secs
                .or(header_duration)
                .unwrap_or_else(|| estimate_mp3_duration_secs(&bytes));
            (bytes, dur)
        } else {
            let bytes = resp.bytes().await.map_err(TtsError::Http)?.to_vec();
            let dur = header_duration.unwrap_or_else(|| estimate_mp3_duration_secs(&bytes));
            (bytes, dur)
        };

        if audio_mp3.is_empty() {
            return Err(TtsError::NoAudioReceived);
        }
        Ok((audio_mp3, duration_secs.max(0.1)))
    }

    pub async fn synthesize(
        &self,
        ctx: &LocalSynthesisContext,
        req: &SynthesizeRequest,
    ) -> Result<RawSynthesisOutput> {
        let voice_id = parse_local_voice_id(&req.voice).ok_or_else(|| {
            TtsError::InvalidRequest(format!("Not a local voice identifier: {}", req.voice))
        })?;
        let profile = ctx.profiles.get(voice_id).ok_or_else(|| {
            TtsError::InvalidRequest(format!(
                "Local voice profile '{}' not found. Record or import it in My Voices first.",
                voice_id
            ))
        })?;

        let chunks = split_local_chunks(&req.text, 160);
        if chunks.is_empty() {
            return Err(TtsError::EmptyText);
        }

        let mut combined_mp3: Vec<u8> = Vec::new();
        let mut boundaries: Vec<BoundaryEvent> = Vec::new();
        let mut cursor_secs = 0.0_f64;

        for chunk in chunks {
            let (chunk_mp3, chunk_dur) = self
                .synthesize_single_chunk(ctx, voice_id, profile, &chunk, &req.rate)
                .await?;
            combined_mp3.extend_from_slice(&chunk_mp3);
            boundaries.push(BoundaryEvent {
                kind: BoundaryKind::Sentence,
                offset_secs: cursor_secs,
                duration_secs: chunk_dur,
                text: chunk,
            });
            cursor_secs += chunk_dur;
        }

        Ok(RawSynthesisOutput {
            audio_mp3: combined_mp3,
            boundaries,
            duration_secs: cursor_secs.max(0.1),
        })
    }
}

/// Fallback duration estimate for 48kbps mono MP3 (~6000 bytes/sec) when server omits header.
fn estimate_mp3_duration_secs(mp3: &[u8]) -> f64 {
    if mp3.is_empty() {
        return 0.0;
    }
    ((mp3.len() as f64) / 6000.0).max(0.25)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_local_voice_prefix() {
        assert!(is_local_voice("local:my-voice-1"));
        assert_eq!(parse_local_voice_id("local:my-voice-1"), Some("my-voice-1"));
        assert!(!is_local_voice("zh-CN-YunxiNeural"));
        assert_eq!(parse_local_voice_id("local:  "), None);
    }

    #[test]
    fn parses_rate_multipliers() {
        assert!((parse_rate_multiplier("+0%") - 1.0).abs() < 1e-6);
        assert!((parse_rate_multiplier("+25%") - 1.25).abs() < 1e-6);
        assert!((parse_rate_multiplier("-20%") - 0.80).abs() < 1e-6);
        assert!((parse_rate_multiplier("invalid") - 1.0).abs() < 1e-6);
    }

    #[test]
    fn detects_japanese_and_korean_for_local_fallback() {
        assert_eq!(
            detect_local_unsupported_language("ブラウザだけで動く軽量なコンポーネント"),
            Some(("ja-JP", "ja-JP-NanamiNeural"))
        );
        assert_eq!(
            detect_local_unsupported_language("안녕하세요 반갑습니다"),
            Some(("ko-KR", "ko-KR-SunHiNeural"))
        );
        assert_eq!(
            detect_local_unsupported_language("今天天气真不错 Hello world"),
            None
        );
    }

    #[test]
    fn splits_long_local_text_into_sentence_chunks() {
        let long_text = "大家好，我是9群的浩承。".repeat(30);
        let chunks = split_local_chunks(&long_text, 160);
        assert!(chunks.len() >= 3);
        assert!(chunks.iter().all(|c| c.chars().count() <= 160));
    }
}
