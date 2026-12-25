use std::time::{Duration, Instant};

use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::edge::{BoundaryEvent, BoundaryKind, RawSynthesisOutput, SynthesizeRequest, VoiceInfo};
use crate::engine::{parse_rate_multiplier, EngineFuture, TtsEngine};
use crate::error::{Result, TtsError};

pub const OPENAI_VOICE_PREFIX: &str = "openai:";
pub const MINIMAX_VOICE_PREFIX: &str = "minimax:";
pub const AZURE_VOICE_PREFIX: &str = "azure:";
pub const FISH_AUDIO_VOICE_PREFIX: &str = "fish:";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CloudProvider {
    OpenAi,
    MiniMax,
    Azure,
    FishAudio,
}

impl CloudProvider {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::OpenAi => "openai",
            Self::MiniMax => "minimax",
            Self::Azure => "azure",
            Self::FishAudio => "fish",
        }
    }

    pub fn from_id(id: &str) -> Option<Self> {
        match id.trim().to_ascii_lowercase().as_str() {
            "openai" => Some(Self::OpenAi),
            "minimax" => Some(Self::MiniMax),
            "azure" => Some(Self::Azure),
            "fish" | "fishaudio" | "fish_audio" | "fish-audio" => Some(Self::FishAudio),
            _ => None,
        }
    }
}

pub fn detect_cloud_provider(voice: &str) -> Option<(CloudProvider, &str)> {
    let trimmed = voice.trim();
    if let Some(rest) = trimmed.strip_prefix(OPENAI_VOICE_PREFIX) {
        let id = rest.trim();
        if !id.is_empty() {
            return Some((CloudProvider::OpenAi, id));
        }
    }
    if let Some(rest) = trimmed.strip_prefix(MINIMAX_VOICE_PREFIX) {
        let id = rest.trim();
        if !id.is_empty() {
            return Some((CloudProvider::MiniMax, id));
        }
    }
    if let Some(rest) = trimmed.strip_prefix(AZURE_VOICE_PREFIX) {
        let id = rest.trim();
        if !id.is_empty() {
            return Some((CloudProvider::Azure, id));
        }
    }
    if let Some(rest) = trimmed.strip_prefix(FISH_AUDIO_VOICE_PREFIX) {
        let id = rest.trim();
        if !id.is_empty() {
            return Some((CloudProvider::FishAudio, id));
        }
    }
    None
}

pub fn is_cloud_voice(voice: &str) -> bool {
    detect_cloud_provider(voice).is_some()
}

pub fn is_fish_audio_voice(voice: &str) -> bool {
    matches!(detect_cloud_provider(voice), Some((CloudProvider::FishAudio, _)))
}

/// Strip Fish Audio inline emotion/paralinguistic tags such as `[sigh]`, `[whispering]`,
/// `[laughs]`, or `[温柔缓慢]` so non-Fish engines never speak them aloud and exported
/// subtitles stay clean.
pub fn strip_emotion_tags(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '[' {
            // Look ahead for a matching `]` within 28 chars without newline or nested `[`.
            let mut j = i + 1;
            let mut found = None;
            while j < chars.len() && j - i <= 28 {
                if chars[j] == '\n' || chars[j] == '[' {
                    break;
                }
                if chars[j] == ']' {
                    found = Some(j);
                    break;
                }
                j += 1;
            }
            if let Some(close_idx) = found {
                let inner_len = close_idx - i - 1;
                if inner_len >= 1 {
                    i = close_idx + 1;
                    // Consume a single trailing space right after the removed tag.
                    if i < chars.len() && chars[i] == ' ' {
                        i += 1;
                    }
                    continue;
                }
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out.trim().to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenAiTtsConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub api_key: String,
    #[serde(default = "default_openai_base_url")]
    pub base_url: String,
    #[serde(default = "default_openai_model")]
    pub model: String,
}

fn default_openai_base_url() -> String {
    "https://api.openai.com/v1".to_string()
}

fn default_openai_model() -> String {
    "gpt-4o-mini-tts".to_string()
}

impl Default for OpenAiTtsConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            api_key: String::new(),
            base_url: default_openai_base_url(),
            model: default_openai_model(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MiniMaxTtsConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub api_key: String,
    #[serde(default)]
    pub group_id: String,
    #[serde(default = "default_minimax_base_url")]
    pub base_url: String,
    #[serde(default = "default_minimax_model")]
    pub model: String,
}

fn default_minimax_base_url() -> String {
    "https://api.minimaxi.com/v1".to_string()
}

fn default_minimax_model() -> String {
    "speech-02-hd".to_string()
}

impl Default for MiniMaxTtsConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            api_key: String::new(),
            group_id: String::new(),
            base_url: default_minimax_base_url(),
            model: default_minimax_model(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AzureTtsConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub api_key: String,
    #[serde(default = "default_azure_region")]
    pub region: String,
    #[serde(default)]
    pub custom_endpoint: String,
    /// Optional SSML `<mstts:express-as style="...">` value (e.g. "gentle", "calm", "cheerful", "sad").
    #[serde(default)]
    pub default_style: String,
    /// Optional SSML `styledegree` (0.01..=2.0, default 1.0).
    #[serde(default = "default_azure_style_degree")]
    pub style_degree: f32,
}

fn default_azure_region() -> String {
    "eastus".to_string()
}

fn default_azure_style_degree() -> f32 {
    1.0
}

impl Default for AzureTtsConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            api_key: String::new(),
            region: default_azure_region(),
            custom_endpoint: String::new(),
            default_style: String::new(),
            style_degree: default_azure_style_degree(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FishAudioVoiceEntry {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub reference_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FishAudioTtsConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub api_key: String,
    #[serde(default = "default_fish_base_url")]
    pub base_url: String,
    #[serde(default = "default_fish_model")]
    pub model: String,
    #[serde(default)]
    pub custom_voices: Vec<FishAudioVoiceEntry>,
}

fn default_fish_base_url() -> String {
    "https://api.fish.audio".to_string()
}

fn default_fish_model() -> String {
    "s1".to_string()
}

impl Default for FishAudioTtsConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            api_key: String::new(),
            base_url: default_fish_base_url(),
            model: default_fish_model(),
            custom_voices: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CloudTtsConfig {
    #[serde(default)]
    pub openai: OpenAiTtsConfig,
    #[serde(default)]
    pub minimax: MiniMaxTtsConfig,
    #[serde(default)]
    pub azure: AzureTtsConfig,
    #[serde(default)]
    pub fish: FishAudioTtsConfig,
}

impl CloudTtsConfig {
    pub fn has_any_enabled(&self) -> bool {
        (self.openai.enabled && !self.openai.api_key.trim().is_empty())
            || (self.minimax.enabled && !self.minimax.api_key.trim().is_empty())
            || (self.azure.enabled && !self.azure.api_key.trim().is_empty())
            || (self.fish.enabled && !self.fish.api_key.trim().is_empty())
    }

    /// Non-secret fingerprint for cache invalidation when provider settings change.
    pub fn cache_fingerprint(&self, provider: CloudProvider) -> String {
        match provider {
            CloudProvider::OpenAi => format!(
                "openai|{}|{}",
                self.openai.base_url.trim(),
                self.openai.model.trim()
            ),
            CloudProvider::MiniMax => format!(
                "minimax|{}|{}",
                self.minimax.base_url.trim(),
                self.minimax.model.trim()
            ),
            CloudProvider::Azure => format!(
                "azure|{}|{}|{}|{:.2}",
                self.azure.region.trim(),
                self.azure.custom_endpoint.trim(),
                self.azure.default_style.trim(),
                self.azure.style_degree.clamp(0.01, 2.0)
            ),
            CloudProvider::FishAudio => format!(
                "fish|{}|{}",
                self.fish.base_url.trim(),
                self.fish.model.trim()
            ),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CloudProviderTestResult {
    pub ok: bool,
    pub provider: String,
    pub latency_ms: u64,
    pub bytes: usize,
    pub error: Option<String>,
}

fn build_http_client() -> Client {
    Client::builder()
        .timeout(Duration::from_secs(90))
        .build()
        .expect("reqwest client should build")
}

/// Split text into sentence-aligned chunks that stay safely within cloud API character limits.
pub(crate) fn split_cloud_chunks(text: &str, max_chars: usize) -> Vec<String> {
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
        let is_break = matches!(ch, '。' | '！' | '？' | '.' | '!' | '?' | ';' | '；' | '\n');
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

/// Estimate MP3 duration in seconds from byte size and approximate bitrate in kbps.
fn estimate_mp3_duration_secs(mp3: &[u8], bitrate_kbps: f64) -> f64 {
    if mp3.is_empty() {
        return 0.0;
    }
    let bytes_per_sec = (bitrate_kbps * 1000.0) / 8.0;
    ((mp3.len() as f64) / bytes_per_sec).max(0.25)
}

/// Convert Edge-style pitch string like `"+4Hz"` or `"-2Hz"` into MiniMax pitch semitones (`-12..=12`).
fn parse_pitch_semitones(pitch: &str) -> i32 {
    let trimmed = pitch
        .trim()
        .trim_end_matches("Hz")
        .trim_end_matches("hz")
        .trim_end_matches("st");
    match trimmed.parse::<f64>() {
        Ok(val) => ((val / 5.0).round() as i32).clamp(-12, 12),
        Err(_) => 0,
    }
}

fn escape_xml(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            _ => out.push(ch),
        }
    }
    out
}

fn infer_locale_from_azure_voice(voice_id: &str) -> String {
    let parts: Vec<&str> = voice_id.split('-').collect();
    if parts.len() >= 2 && parts[0].len() == 2 && parts[1].len() == 2 {
        format!("{}-{}", parts[0], parts[1])
    } else {
        "en-US".to_string()
    }
}

// ---------------------------------------------------------------------------
// OpenAI TTS Engine
// ---------------------------------------------------------------------------

#[derive(Debug, Clone)]
pub struct OpenAiTtsEngine {
    http: Client,
    config: OpenAiTtsConfig,
}

impl OpenAiTtsEngine {
    pub fn new(config: OpenAiTtsConfig) -> Self {
        Self {
            http: build_http_client(),
            config,
        }
    }

    async fn synthesize_chunk(&self, voice_id: &str, text: &str, rate: &str) -> Result<(Vec<u8>, f64)> {
        let api_key = self.config.api_key.trim();
        if api_key.is_empty() {
            return Err(TtsError::InvalidRequest(
                "OpenAI TTS API key is not configured. Please add it in Settings -> Cloud TTS."
                    .to_string(),
            ));
        }

        let base = if self.config.base_url.trim().is_empty() {
            default_openai_base_url()
        } else {
            self.config.base_url.trim().trim_end_matches('/').to_string()
        };
        let url = format!("{base}/audio/speech");
        let model = if self.config.model.trim().is_empty() {
            default_openai_model()
        } else {
            self.config.model.trim().to_string()
        };
        let speed = parse_rate_multiplier(rate).clamp(0.25, 4.0);

        let body = json!({
            "model": model,
            "input": text,
            "voice": voice_id,
            "response_format": "mp3",
            "speed": speed,
        });

        let resp = self
            .http
            .post(&url)
            .bearer_auth(api_key)
            .json(&body)
            .send()
            .await
            .map_err(TtsError::Http)?;

        if !resp.status().is_success() {
            let status = resp.status();
            let detail = resp.text().await.unwrap_or_default();
            return Err(TtsError::InvalidRequest(format!(
                "OpenAI TTS returned HTTP {status}: {detail}"
            )));
        }

        let audio_mp3 = resp.bytes().await.map_err(TtsError::Http)?.to_vec();
        if audio_mp3.is_empty() {
            return Err(TtsError::NoAudioReceived);
        }
        // OpenAI MP3 output is typically ~160kbps (24kHz) or ~128kbps
        let dur = estimate_mp3_duration_secs(&audio_mp3, 128.0);
        Ok((audio_mp3, dur))
    }

    pub async fn synthesize_request(&self, req: &SynthesizeRequest) -> Result<RawSynthesisOutput> {
        let Some((CloudProvider::OpenAi, voice_id)) = detect_cloud_provider(&req.voice) else {
            return Err(TtsError::InvalidRequest(format!(
                "Not an OpenAI voice identifier: {}",
                req.voice
            )));
        };

        let chunks = split_cloud_chunks(&req.text, 3500);
        if chunks.is_empty() {
            return Err(TtsError::EmptyText);
        }

        let mut combined_mp3 = Vec::new();
        let mut boundaries = Vec::new();
        let mut cursor_secs = 0.0_f64;

        for chunk in chunks {
            let (chunk_mp3, chunk_dur) = self.synthesize_chunk(voice_id, &chunk, &req.rate).await?;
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

impl TtsEngine for OpenAiTtsEngine {
    fn id(&self) -> &'static str {
        "openai"
    }

    fn display_name(&self) -> &'static str {
        "OpenAI TTS"
    }

    fn supports_voice(&self, voice: &str) -> bool {
        matches!(detect_cloud_provider(voice), Some((CloudProvider::OpenAi, _)))
    }

    fn synthesize<'a>(&'a self, req: &'a SynthesizeRequest) -> EngineFuture<'a, RawSynthesisOutput> {
        Box::pin(self.synthesize_request(req))
    }
}

// ---------------------------------------------------------------------------
// MiniMax TTS Engine (t2a_v2)
// ---------------------------------------------------------------------------

#[derive(Debug, Deserialize)]
struct MiniMaxBaseResp {
    status_code: i64,
    #[serde(default)]
    status_msg: String,
}

#[derive(Debug, Deserialize)]
struct MiniMaxAudioData {
    #[serde(default)]
    audio: String,
}

#[derive(Debug, Deserialize)]
struct MiniMaxExtraInfo {
    #[serde(default)]
    audio_length: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct MiniMaxT2aResponse {
    #[serde(default)]
    data: Option<MiniMaxAudioData>,
    #[serde(default)]
    extra_info: Option<MiniMaxExtraInfo>,
    #[serde(default)]
    base_resp: Option<MiniMaxBaseResp>,
}

#[derive(Debug, Clone)]
pub struct MiniMaxTtsEngine {
    http: Client,
    config: MiniMaxTtsConfig,
}

impl MiniMaxTtsEngine {
    pub fn new(config: MiniMaxTtsConfig) -> Self {
        Self {
            http: build_http_client(),
            config,
        }
    }

    async fn synthesize_chunk(
        &self,
        voice_id: &str,
        text: &str,
        rate: &str,
        pitch: &str,
    ) -> Result<(Vec<u8>, f64)> {
        let api_key = self.config.api_key.trim();
        if api_key.is_empty() {
            return Err(TtsError::InvalidRequest(
                "MiniMax TTS API key is not configured. Please add it in Settings -> Cloud TTS."
                    .to_string(),
            ));
        }

        let base = if self.config.base_url.trim().is_empty() {
            default_minimax_base_url()
        } else {
            self.config.base_url.trim().trim_end_matches('/').to_string()
        };
        let group_id = self.config.group_id.trim();
        let url = if group_id.is_empty() {
            format!("{base}/t2a_v2")
        } else {
            format!("{base}/t2a_v2?GroupId={group_id}")
        };
        let model = if self.config.model.trim().is_empty() {
            default_minimax_model()
        } else {
            self.config.model.trim().to_string()
        };
        let speed = parse_rate_multiplier(rate).clamp(0.5, 2.0);
        let pitch_st = parse_pitch_semitones(pitch);

        let body = json!({
            "model": model,
            "text": text,
            "stream": false,
            "voice_setting": {
                "voice_id": voice_id,
                "speed": speed,
                "vol": 1.0,
                "pitch": pitch_st,
            },
            "audio_setting": {
                "sample_rate": 24000,
                "bitrate": 128000,
                "format": "mp3",
                "channel": 1,
            }
        });

        let resp = self
            .http
            .post(&url)
            .bearer_auth(api_key)
            .json(&body)
            .send()
            .await
            .map_err(TtsError::Http)?;

        if !resp.status().is_success() {
            let status = resp.status();
            let detail = resp.text().await.unwrap_or_default();
            return Err(TtsError::InvalidRequest(format!(
                "MiniMax TTS returned HTTP {status}: {detail}"
            )));
        }

        let parsed: MiniMaxT2aResponse = resp.json().await.map_err(TtsError::Http)?;
        if let Some(base_resp) = &parsed.base_resp {
            if base_resp.status_code != 0 {
                return Err(TtsError::InvalidRequest(format!(
                    "MiniMax TTS error ({}): {}",
                    base_resp.status_code, base_resp.status_msg
                )));
            }
        }

        let hex_audio = parsed
            .data
            .map(|d| d.audio)
            .unwrap_or_default();
        if hex_audio.trim().is_empty() {
            return Err(TtsError::NoAudioReceived);
        }

        let audio_mp3 = hex::decode(hex_audio.trim()).map_err(|e| {
            TtsError::InvalidRequest(format!("Invalid hex audio payload from MiniMax TTS: {e}"))
        })?;
        if audio_mp3.is_empty() {
            return Err(TtsError::NoAudioReceived);
        }

        let dur = parsed
            .extra_info
            .and_then(|e| e.audio_length)
            .filter(|ms| *ms > 0)
            .map(|ms| (ms as f64) / 1000.0)
            .unwrap_or_else(|| estimate_mp3_duration_secs(&audio_mp3, 128.0));

        Ok((audio_mp3, dur.max(0.1)))
    }

    pub async fn synthesize_request(&self, req: &SynthesizeRequest) -> Result<RawSynthesisOutput> {
        let Some((CloudProvider::MiniMax, voice_id)) = detect_cloud_provider(&req.voice) else {
            return Err(TtsError::InvalidRequest(format!(
                "Not a MiniMax voice identifier: {}",
                req.voice
            )));
        };

        let chunks = split_cloud_chunks(&req.text, 1500);
        if chunks.is_empty() {
            return Err(TtsError::EmptyText);
        }

        let mut combined_mp3 = Vec::new();
        let mut boundaries = Vec::new();
        let mut cursor_secs = 0.0_f64;

        for chunk in chunks {
            let (chunk_mp3, chunk_dur) = self
                .synthesize_chunk(voice_id, &chunk, &req.rate, &req.pitch)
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

impl TtsEngine for MiniMaxTtsEngine {
    fn id(&self) -> &'static str {
        "minimax"
    }

    fn display_name(&self) -> &'static str {
        "MiniMax Speech"
    }

    fn supports_voice(&self, voice: &str) -> bool {
        matches!(detect_cloud_provider(voice), Some((CloudProvider::MiniMax, _)))
    }

    fn synthesize<'a>(&'a self, req: &'a SynthesizeRequest) -> EngineFuture<'a, RawSynthesisOutput> {
        Box::pin(self.synthesize_request(req))
    }
}

// ---------------------------------------------------------------------------
// Azure Cognitive Services Speech TTS Engine
// ---------------------------------------------------------------------------

#[derive(Debug, Clone)]
pub struct AzureTtsEngine {
    http: Client,
    config: AzureTtsConfig,
}

impl AzureTtsEngine {
    pub fn new(config: AzureTtsConfig) -> Self {
        Self {
            http: build_http_client(),
            config,
        }
    }

    fn endpoint_url(&self) -> Result<String> {
        let custom = self.config.custom_endpoint.trim();
        if !custom.is_empty() {
            return Ok(custom.to_string());
        }
        let region = self.config.region.trim();
        if region.is_empty() {
            return Err(TtsError::InvalidRequest(
                "Azure Speech region is not configured (e.g. eastus, eastasia).".to_string(),
            ));
        }
        Ok(format!(
            "https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
        ))
    }

    async fn synthesize_chunk(
        &self,
        voice_id: &str,
        text: &str,
        rate: &str,
        pitch: &str,
    ) -> Result<(Vec<u8>, f64)> {
        let api_key = self.config.api_key.trim();
        if api_key.is_empty() {
            return Err(TtsError::InvalidRequest(
                "Azure Speech API key is not configured. Please add it in Settings -> Cloud TTS."
                    .to_string(),
            ));
        }

        let url = self.endpoint_url()?;
        let (actual_voice, inline_style) = match voice_id.split_once('@') {
            Some((v, s)) => (v.trim(), s.trim()),
            None => (voice_id.trim(), ""),
        };
        let lang = infer_locale_from_azure_voice(actual_voice);
        let escaped_text = escape_xml(text);
        let safe_rate = escape_xml(if rate.trim().is_empty() { "+0%" } else { rate.trim() });
        let safe_pitch = escape_xml(if pitch.trim().is_empty() { "+0Hz" } else { pitch.trim() });
        let safe_voice = escape_xml(actual_voice);

        let effective_style = if !inline_style.is_empty() {
            inline_style
        } else {
            self.config.default_style.trim()
        };
        let use_style = !effective_style.is_empty()
            && !effective_style.eq_ignore_ascii_case("default")
            && !effective_style.eq_ignore_ascii_case("general");

        let ssml = if use_style {
            let safe_style = escape_xml(effective_style);
            let degree = self.config.style_degree.clamp(0.01, 2.0);
            format!(
                "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xmlns:mstts='https://www.w3.org/2001/mstts' xml:lang='{lang}'><voice name='{safe_voice}'><mstts:express-as style='{safe_style}' styledegree='{degree:.2}'><prosody rate='{safe_rate}' pitch='{safe_pitch}'>{escaped_text}</prosody></mstts:express-as></voice></speak>"
            )
        } else {
            format!(
                "<speak version='1.0' xml:lang='{lang}'><voice name='{safe_voice}'><prosody rate='{safe_rate}' pitch='{safe_pitch}'>{escaped_text}</prosody></voice></speak>"
            )
        };

        let resp = self
            .http
            .post(&url)
            .header("Ocp-Apim-Subscription-Key", api_key)
            .header("Content-Type", "application/ssml+xml")
            .header("X-Microsoft-OutputFormat", "audio-24khz-48kbitrate-mono-mp3")
            .header("User-Agent", "VoxFoundry")
            .body(ssml)
            .send()
            .await
            .map_err(TtsError::Http)?;

        if !resp.status().is_success() {
            let status = resp.status();
            let detail = resp.text().await.unwrap_or_default();
            return Err(TtsError::InvalidRequest(format!(
                "Azure Speech returned HTTP {status}: {detail}"
            )));
        }

        let audio_mp3 = resp.bytes().await.map_err(TtsError::Http)?.to_vec();
        if audio_mp3.is_empty() {
            return Err(TtsError::NoAudioReceived);
        }

        let dur = estimate_mp3_duration_secs(&audio_mp3, 48.0);
        Ok((audio_mp3, dur))
    }

    pub async fn synthesize_request(&self, req: &SynthesizeRequest) -> Result<RawSynthesisOutput> {
        let Some((CloudProvider::Azure, voice_id)) = detect_cloud_provider(&req.voice) else {
            return Err(TtsError::InvalidRequest(format!(
                "Not an Azure voice identifier: {}",
                req.voice
            )));
        };

        let chunks = split_cloud_chunks(&req.text, 2500);
        if chunks.is_empty() {
            return Err(TtsError::EmptyText);
        }

        let mut combined_mp3 = Vec::new();
        let mut boundaries = Vec::new();
        let mut cursor_secs = 0.0_f64;

        for chunk in chunks {
            let (chunk_mp3, chunk_dur) = self
                .synthesize_chunk(voice_id, &chunk, &req.rate, &req.pitch)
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

impl TtsEngine for AzureTtsEngine {
    fn id(&self) -> &'static str {
        "azure"
    }

    fn display_name(&self) -> &'static str {
        "Azure Speech"
    }

    fn supports_voice(&self, voice: &str) -> bool {
        matches!(detect_cloud_provider(voice), Some((CloudProvider::Azure, _)))
    }

    fn synthesize<'a>(&'a self, req: &'a SynthesizeRequest) -> EngineFuture<'a, RawSynthesisOutput> {
        Box::pin(self.synthesize_request(req))
    }
}

// ---------------------------------------------------------------------------
// Fish Audio TTS Engine (POST /v1/tts with inline emotion tags)
// ---------------------------------------------------------------------------

pub struct FishAudioTtsEngine {
    http: Client,
    config: FishAudioTtsConfig,
}

impl FishAudioTtsEngine {
    pub fn new(config: FishAudioTtsConfig) -> Self {
        Self {
            http: build_http_client(),
            config,
        }
    }

    fn endpoint_url(&self) -> String {
        let base = self.config.base_url.trim().trim_end_matches('/');
        let base = if base.is_empty() {
            "https://api.fish.audio"
        } else {
            base
        };
        if base.ends_with("/v1/tts") {
            base.to_string()
        } else if base.ends_with("/v1") {
            format!("{base}/tts")
        } else {
            format!("{base}/v1/tts")
        }
    }

    async fn synthesize_chunk(
        &self,
        voice_id: &str,
        text: &str,
        rate: &str,
    ) -> Result<(Vec<u8>, f64)> {
        let api_key = self.config.api_key.trim();
        if api_key.is_empty() {
            return Err(TtsError::InvalidRequest(
                "Fish Audio API key is not configured. Please add it in Settings -> Cloud TTS."
                    .to_string(),
            ));
        }

        let model = if self.config.model.trim().is_empty() {
            "s1"
        } else {
            self.config.model.trim()
        };
        let speed = parse_rate_multiplier(rate).clamp(0.5, 2.0);
        let ref_id = voice_id.trim();

        let mut body = serde_json::Map::new();
        body.insert("text".to_string(), json!(text));
        body.insert("format".to_string(), json!("mp3"));
        body.insert("mp3_bitrate".to_string(), json!(128));
        body.insert(
            "prosody".to_string(),
            json!({
                "speed": (speed * 100.0).round() / 100.0
            }),
        );
        if !ref_id.is_empty() && !ref_id.eq_ignore_ascii_case("default") {
            body.insert("reference_id".to_string(), json!(ref_id));
        }

        let resp = self
            .http
            .post(self.endpoint_url())
            .bearer_auth(api_key)
            .header("Content-Type", "application/json")
            .header("model", model)
            .json(&serde_json::Value::Object(body))
            .send()
            .await
            .map_err(TtsError::Http)?;

        if !resp.status().is_success() {
            let status = resp.status();
            let detail = resp.text().await.unwrap_or_default();
            return Err(TtsError::InvalidRequest(format!(
                "Fish Audio returned HTTP {status}: {detail}"
            )));
        }

        let audio_mp3 = resp.bytes().await.map_err(TtsError::Http)?.to_vec();
        if audio_mp3.is_empty() {
            return Err(TtsError::NoAudioReceived);
        }

        let dur = estimate_mp3_duration_secs(&audio_mp3, 128.0);
        Ok((audio_mp3, dur))
    }

    pub async fn synthesize_request(&self, req: &SynthesizeRequest) -> Result<RawSynthesisOutput> {
        let Some((CloudProvider::FishAudio, voice_id)) = detect_cloud_provider(&req.voice) else {
            return Err(TtsError::InvalidRequest(format!(
                "Not a Fish Audio voice identifier: {}",
                req.voice
            )));
        };

        let chunks = split_cloud_chunks(&req.text, 1800);
        if chunks.is_empty() {
            return Err(TtsError::EmptyText);
        }

        let mut combined_mp3 = Vec::new();
        let mut boundaries = Vec::new();
        let mut cursor_secs = 0.0_f64;

        for chunk in chunks {
            let (chunk_mp3, chunk_dur) = self.synthesize_chunk(voice_id, &chunk, &req.rate).await?;
            combined_mp3.extend_from_slice(&chunk_mp3);
            boundaries.push(BoundaryEvent {
                kind: BoundaryKind::Sentence,
                offset_secs: cursor_secs,
                duration_secs: chunk_dur,
                text: strip_emotion_tags(&chunk),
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

impl TtsEngine for FishAudioTtsEngine {
    fn id(&self) -> &'static str {
        "fish"
    }

    fn display_name(&self) -> &'static str {
        "Fish Audio"
    }

    fn supports_voice(&self, voice: &str) -> bool {
        matches!(detect_cloud_provider(voice), Some((CloudProvider::FishAudio, _)))
    }

    fn synthesize<'a>(&'a self, req: &'a SynthesizeRequest) -> EngineFuture<'a, RawSynthesisOutput> {
        Box::pin(self.synthesize_request(req))
    }
}

// ---------------------------------------------------------------------------
// Unified Cloud Synthesis Helper, Built-in Voice Catalog & Connection Test
// ---------------------------------------------------------------------------

pub async fn synthesize_cloud_request(
    config: &CloudTtsConfig,
    req: &SynthesizeRequest,
) -> Result<RawSynthesisOutput> {
    let Some((provider, _)) = detect_cloud_provider(&req.voice) else {
        return Err(TtsError::InvalidRequest(format!(
            "Not a cloud voice identifier: {}",
            req.voice
        )));
    };
    match provider {
        CloudProvider::OpenAi => {
            if !config.openai.enabled {
                return Err(TtsError::InvalidRequest(
                    "OpenAI TTS is disabled. Enable it in Settings -> Cloud TTS.".to_string(),
                ));
            }
            OpenAiTtsEngine::new(config.openai.clone()).synthesize(req).await
        }
        CloudProvider::MiniMax => {
            if !config.minimax.enabled {
                return Err(TtsError::InvalidRequest(
                    "MiniMax Speech is disabled. Enable it in Settings -> Cloud TTS.".to_string(),
                ));
            }
            MiniMaxTtsEngine::new(config.minimax.clone()).synthesize(req).await
        }
        CloudProvider::Azure => {
            if !config.azure.enabled {
                return Err(TtsError::InvalidRequest(
                    "Azure Speech is disabled. Enable it in Settings -> Cloud TTS.".to_string(),
                ));
            }
            AzureTtsEngine::new(config.azure.clone()).synthesize(req).await
        }
        CloudProvider::FishAudio => {
            if !config.fish.enabled {
                return Err(TtsError::InvalidRequest(
                    "Fish Audio is disabled. Enable it in Settings -> Cloud TTS.".to_string(),
                ));
            }
            FishAudioTtsEngine::new(config.fish.clone()).synthesize(req).await
        }
    }
}

pub async fn test_cloud_provider(
    config: &CloudTtsConfig,
    provider: CloudProvider,
) -> CloudProviderTestResult {
    let start = Instant::now();
    let sample_req = match provider {
        CloudProvider::OpenAi => SynthesizeRequest {
            text: "Hello from VoxFoundry.".to_string(),
            voice: "openai:alloy".to_string(),
            rate: "+0%".to_string(),
            pitch: "+0Hz".to_string(),
            volume: "+0%".to_string(),
        },
        CloudProvider::MiniMax => SynthesizeRequest {
            text: "你好，这是 VoxFoundry 连接测试。".to_string(),
            voice: "minimax:female-shaonv".to_string(),
            rate: "+0%".to_string(),
            pitch: "+0Hz".to_string(),
            volume: "+0%".to_string(),
        },
        CloudProvider::Azure => SynthesizeRequest {
            text: "Hello from VoxFoundry.".to_string(),
            voice: "azure:en-US-JennyNeural".to_string(),
            rate: "+0%".to_string(),
            pitch: "+0Hz".to_string(),
            volume: "+0%".to_string(),
        },
        CloudProvider::FishAudio => {
            let first_ref = config
                .fish
                .custom_voices
                .iter()
                .find(|v| !v.reference_id.trim().is_empty())
                .map(|v| v.reference_id.trim().to_string())
                .unwrap_or_else(|| "default".to_string());
            SynthesizeRequest {
                text: "你好，这是 VoxFoundry Fish Audio 连接测试。".to_string(),
                voice: format!("fish:{first_ref}"),
                rate: "+0%".to_string(),
                pitch: "+0Hz".to_string(),
                volume: "+0%".to_string(),
            }
        }
    };

    let res = match provider {
        CloudProvider::OpenAi => OpenAiTtsEngine::new(config.openai.clone())
            .synthesize(&sample_req)
            .await,
        CloudProvider::MiniMax => MiniMaxTtsEngine::new(config.minimax.clone())
            .synthesize(&sample_req)
            .await,
        CloudProvider::Azure => AzureTtsEngine::new(config.azure.clone())
            .synthesize(&sample_req)
            .await,
        CloudProvider::FishAudio => FishAudioTtsEngine::new(config.fish.clone())
            .synthesize(&sample_req)
            .await,
    };

    let latency_ms = start.elapsed().as_millis() as u64;
    match res {
        Ok(out) => CloudProviderTestResult {
            ok: true,
            provider: provider.as_str().to_string(),
            latency_ms,
            bytes: out.audio_mp3.len(),
            error: None,
        },
        Err(err) => CloudProviderTestResult {
            ok: false,
            provider: provider.as_str().to_string(),
            latency_ms,
            bytes: 0,
            error: Some(err.to_string()),
        },
    }
}

fn make_cloud_voice(
    short_name: &str,
    friendly_name: &str,
    gender: &str,
    locale: &str,
    provider_tag: &str,
) -> VoiceInfo {
    VoiceInfo {
        name: short_name.to_string(),
        short_name: short_name.to_string(),
        gender: gender.to_string(),
        locale: locale.to_string(),
        friendly_name: friendly_name.to_string(),
        suggested_codec: "audio-24khz-128kbitrate-mono-mp3".to_string(),
        status: provider_tag.to_string(),
    }
}

/// Curated built-in voice catalog for enabled BYOK cloud providers.
pub fn cloud_voices_for_config(config: &CloudTtsConfig) -> Vec<VoiceInfo> {
    let mut out = Vec::new();

    if config.openai.enabled && !config.openai.api_key.trim().is_empty() {
        let openai_voices = [
            ("openai:alloy", "OpenAI Alloy (Balanced)", "Neutral", "multilingual"),
            ("openai:ash", "OpenAI Ash (Warm Male)", "Male", "multilingual"),
            ("openai:ballad", "OpenAI Ballad (Storyteller)", "Male", "multilingual"),
            ("openai:coral", "OpenAI Coral (Clear Female)", "Female", "multilingual"),
            ("openai:echo", "OpenAI Echo (Crisp Male)", "Male", "multilingual"),
            ("openai:fable", "OpenAI Fable (Expressive)", "Neutral", "multilingual"),
            ("openai:nova", "OpenAI Nova (Bright Female)", "Female", "multilingual"),
            ("openai:onyx", "OpenAI Onyx (Deep Male)", "Male", "multilingual"),
            ("openai:sage", "OpenAI Sage (Calm Female)", "Female", "multilingual"),
            ("openai:shimmer", "OpenAI Shimmer (Soft Female)", "Female", "multilingual"),
            ("openai:verse", "OpenAI Verse (Dynamic Male)", "Male", "multilingual"),
        ];
        for (short_name, friendly, gender, locale) in openai_voices {
            out.push(make_cloud_voice(
                short_name,
                friendly,
                gender,
                locale,
                "Cloud:OpenAI",
            ));
        }
    }

    if config.minimax.enabled && !config.minimax.api_key.trim().is_empty() {
        let minimax_voices = [
            ("minimax:female-shaonv", "MiniMax 少女音色 (Shaonv)", "Female", "zh-CN"),
            ("minimax:female-yujie", "MiniMax 御姐音色 (Yujie)", "Female", "zh-CN"),
            ("minimax:male-qn-qingse", "MiniMax 青涩青年 (Qingse)", "Male", "zh-CN"),
            ("minimax:male-qn-jingying", "MiniMax 精英青年 (Jingying)", "Male", "zh-CN"),
            ("minimax:presenter_male", "MiniMax 男性主持人 (Presenter)", "Male", "zh-CN"),
            ("minimax:presenter_female", "MiniMax 女性主持人 (Presenter)", "Female", "zh-CN"),
            ("minimax:audiobook_male_1", "MiniMax 男性有声书 (Audiobook)", "Male", "zh-CN"),
            ("minimax:audiobook_female_1", "MiniMax 女性有声书 (Audiobook)", "Female", "zh-CN"),
            ("minimax:English_expressive_narrator", "MiniMax Expressive Narrator", "Male", "en-US"),
            ("minimax:English_CalmWoman", "MiniMax Calm Woman", "Female", "en-US"),
            ("minimax:English_Trustworth_Man", "MiniMax Trustworthy Man", "Male", "en-US"),
        ];
        for (short_name, friendly, gender, locale) in minimax_voices {
            out.push(make_cloud_voice(
                short_name,
                friendly,
                gender,
                locale,
                "Cloud:MiniMax",
            ));
        }
    }

    if config.azure.enabled && !config.azure.api_key.trim().is_empty() {
        let azure_voices = [
            ("azure:zh-CN-XiaoxiaoNeural", "Azure Xiaoxiao (晓晓)", "Female", "zh-CN"),
            ("azure:zh-CN-YunxiNeural", "Azure Yunxi (云希)", "Male", "zh-CN"),
            ("azure:zh-CN-XiaochenMultilingualNeural", "Azure Xiaochen Multilingual", "Female", "zh-CN"),
            ("azure:zh-CN-YunjianNeural", "Azure Yunjian (云健)", "Male", "zh-CN"),
            ("azure:en-US-AvaMultilingualNeural", "Azure Ava Multilingual", "Female", "en-US"),
            ("azure:en-US-AndrewMultilingualNeural", "Azure Andrew Multilingual", "Male", "en-US"),
            ("azure:en-US-JennyNeural", "Azure Jenny", "Female", "en-US"),
            ("azure:en-US-GuyNeural", "Azure Guy", "Male", "en-US"),
            ("azure:ja-JP-NanamiNeural", "Azure Nanami (日本語)", "Female", "ja-JP"),
            ("azure:ko-KR-SunHiNeural", "Azure SunHi (한국어)", "Female", "ko-KR"),
        ];
        for (short_name, friendly, gender, locale) in azure_voices {
            out.push(make_cloud_voice(
                short_name,
                friendly,
                gender,
                locale,
                "Cloud:Azure",
            ));
        }
    }

    if config.fish.enabled && !config.fish.api_key.trim().is_empty() {
        let mut added = false;
        for entry in &config.fish.custom_voices {
            let ref_id = entry.reference_id.trim();
            if ref_id.is_empty() {
                continue;
            }
            let display = if entry.name.trim().is_empty() {
                let short_id: String = ref_id.chars().take(10).collect();
                format!("Fish {short_id}")
            } else {
                entry.name.trim().to_string()
            };
            out.push(make_cloud_voice(
                &format!("fish:{ref_id}"),
                &display,
                "Neutral",
                "multilingual",
                "Cloud:FishAudio",
            ));
            added = true;
        }
        if !added {
            out.push(make_cloud_voice(
                "fish:default",
                "Fish Audio Default",
                "Neutral",
                "multilingual",
                "Cloud:FishAudio",
            ));
        }
    }

    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_cloud_voice_prefixes() {
        assert_eq!(
            detect_cloud_provider("openai:alloy"),
            Some((CloudProvider::OpenAi, "alloy"))
        );
        assert_eq!(
            detect_cloud_provider("minimax:female-shaonv"),
            Some((CloudProvider::MiniMax, "female-shaonv"))
        );
        assert_eq!(
            detect_cloud_provider("azure:zh-CN-XiaoxiaoNeural"),
            Some((CloudProvider::Azure, "zh-CN-XiaoxiaoNeural"))
        );
        assert_eq!(
            detect_cloud_provider("fish:7f92f8afb8ec43bf81429cc1c9199cb1"),
            Some((CloudProvider::FishAudio, "7f92f8afb8ec43bf81429cc1c9199cb1"))
        );
        assert!(is_fish_audio_voice("fish:default"));
        assert!(!is_fish_audio_voice("azure:zh-CN-XiaoxiaoNeural"));
        assert_eq!(detect_cloud_provider("zh-CN-XiaoxiaoNeural"), None);
        assert_eq!(detect_cloud_provider("local:my-voice"), None);
        assert_eq!(detect_cloud_provider("openai:   "), None);
    }

    #[test]
    fn strips_inline_emotion_tags_cleanly() {
        assert_eq!(
            strip_emotion_tags("[温柔缓慢] 我始终认为，[sigh] 任何时候都不晚。"),
            "我始终认为，任何时候都不晚。"
        );
        assert_eq!(
            strip_emotion_tags("[whispering] Hello [laughs] world!"),
            "Hello world!"
        );
        assert_eq!(
            strip_emotion_tags("Normal sentence without tags."),
            "Normal sentence without tags."
        );
    }

    #[test]
    fn lists_voices_only_for_enabled_providers_with_api_key() {
        let mut cfg = CloudTtsConfig::default();
        assert!(cloud_voices_for_config(&cfg).is_empty());

        cfg.openai.enabled = true;
        assert!(cloud_voices_for_config(&cfg).is_empty());

        cfg.openai.api_key = "sk-test".to_string();
        let voices = cloud_voices_for_config(&cfg);
        assert!(voices.iter().any(|v| v.short_name == "openai:alloy"));
        assert!(!voices.iter().any(|v| v.short_name.starts_with("minimax:")));

        cfg.minimax.enabled = true;
        cfg.minimax.api_key = "mm-test".to_string();
        cfg.azure.enabled = true;
        cfg.azure.api_key = "az-test".to_string();
        let all = cloud_voices_for_config(&cfg);
        assert!(all.iter().any(|v| v.short_name.starts_with("openai:")));
        assert!(all.iter().any(|v| v.short_name.starts_with("minimax:")));
        assert!(all.iter().any(|v| v.short_name.starts_with("azure:")));
    }

    #[test]
    fn escapes_xml_and_infers_azure_locale() {
        assert_eq!(escape_xml("A & B < C > \"D\" 'E'"), "A &amp; B &lt; C &gt; &quot;D&quot; &apos;E&apos;");
        assert_eq!(infer_locale_from_azure_voice("zh-CN-XiaoxiaoNeural"), "zh-CN");
        assert_eq!(infer_locale_from_azure_voice("ja-JP-NanamiNeural"), "ja-JP");
        assert_eq!(infer_locale_from_azure_voice("custom"), "en-US");
    }

    #[test]
    fn parses_pitch_semitones_safely() {
        assert_eq!(parse_pitch_semitones("+0Hz"), 0);
        assert_eq!(parse_pitch_semitones("+10Hz"), 2);
        assert_eq!(parse_pitch_semitones("-15Hz"), -3);
        assert_eq!(parse_pitch_semitones("+999Hz"), 12);
    }
}
