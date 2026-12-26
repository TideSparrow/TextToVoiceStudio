use std::time::{Duration, SystemTime, UNIX_EPOCH};

use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use tokio::time::timeout;
use tokio_tungstenite::{
    connect_async,
    tungstenite::{client::IntoClientRequest, http::HeaderValue, Message},
};
use uuid::Uuid;

use crate::drm::generate_sec_ms_gec_v2;
use crate::error::{Result, TtsError};
use crate::parser::has_speakable_content;

pub const TRUSTED_CLIENT_TOKEN: &str = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
pub const CHROMIUM_FULL_VERSION: &str = "143.0.3650.75";
pub const CHROMIUM_MAJOR_VERSION: &str = "143";
pub const SEC_MS_GEC_VERSION: &str = "2-143.0.3650.75";
pub const DEFAULT_OUTPUT_FORMAT: &str = "audio-24khz-48kbitrate-mono-mp3";
pub const DEFAULT_MAX_CHUNK_CHARS: usize = 1200;
pub const DEFAULT_MAX_CHUNK_BYTES: usize = 1800;

const VOICES_LIST_URL: &str =
    "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/voices/list";
const WSS_BASE_URL: &str =
    "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoiceInfo {
    pub name: String,
    pub short_name: String,
    pub gender: String,
    pub locale: String,
    pub friendly_name: String,
    pub suggested_codec: String,
    pub status: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct RawEdgeVoice {
    name: String,
    short_name: String,
    gender: String,
    locale: String,
    friendly_name: String,
    suggested_codec: Option<String>,
    status: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SynthesizeRequest {
    pub text: String,
    pub voice: String,
    #[serde(default = "default_rate")]
    pub rate: String,
    #[serde(default = "default_pitch")]
    pub pitch: String,
    #[serde(default = "default_volume")]
    pub volume: String,
}

fn default_rate() -> String {
    "+0%".to_string()
}

fn default_pitch() -> String {
    "+0Hz".to_string()
}

fn default_volume() -> String {
    "+0%".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BoundaryEvent {
    pub kind: BoundaryKind,
    /// Offset from start of clip in seconds.
    pub offset_secs: f64,
    /// Duration of segment in seconds.
    pub duration_secs: f64,
    pub text: String,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum BoundaryKind {
    Sentence,
    Word,
}

#[derive(Debug, Clone)]
pub struct RawSynthesisOutput {
    pub audio_mp3: Vec<u8>,
    pub boundaries: Vec<BoundaryEvent>,
    pub duration_secs: f64,
}

/// Generates Microsoft Edge's `Sec-MS-GEC` v2 DRM token for the given Unix timestamp.
pub fn generate_sec_ms_gec(unix_secs: u64) -> String {
    generate_sec_ms_gec_v2(unix_secs)
}

fn current_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn generate_muid() -> String {
    Uuid::new_v4().simple().to_string().to_uppercase()
}

fn user_agent() -> String {
    format!(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/{CHROMIUM_MAJOR_VERSION}.0.0.0 Safari/537.36 Edg/{CHROMIUM_MAJOR_VERSION}.0.0.0"
    )
}

pub fn escape_xml(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            c if c.is_control() && c != '\n' && c != '\t' => {}
            c => out.push(c),
        }
    }
    out
}

pub fn build_ssml(req: &SynthesizeRequest) -> String {
    let escaped = escape_xml(&req.text);
    let lang = infer_locale_from_voice(&req.voice).unwrap_or("en-US");
    format!(
        "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='{}'>\
         <voice name='{}'>\
         <prosody pitch='{}' rate='{}' volume='{}'>{}</prosody>\
         </voice>\
         </speak>",
        escape_xml(lang),
        escape_xml(&req.voice),
        escape_xml(&req.pitch),
        escape_xml(&req.rate),
        escape_xml(&req.volume),
        escaped
    )
}

fn infer_locale_from_voice(voice: &str) -> Option<&str> {
    // e.g. "zh-CN-YunxiNeural" -> "zh-CN"
    let mut parts = voice.split('-');
    let lang = parts.next()?;
    let region = parts.next()?;
    if lang.len() == 2 && region.len() == 2 {
        let end = lang.len() + 1 + region.len();
        Some(&voice[..end])
    } else {
        None
    }
}

pub struct EdgeTtsClient {
    http: reqwest::Client,
}

impl Default for EdgeTtsClient {
    fn default() -> Self {
        Self::new()
    }
}

impl EdgeTtsClient {
    pub fn new() -> Self {
        let http = reqwest::Client::builder()
            .user_agent(user_agent())
            .connect_timeout(Duration::from_secs(10))
            .timeout(Duration::from_secs(30))
            .build()
            .expect("failed to build reqwest client");
        Self { http }
    }

    /// Fetches the full Microsoft Edge Neural voice catalog (~300+ voices)
    /// with bounded retry recovery on transient network errors.
    pub async fn list_voices(&self) -> Result<Vec<VoiceInfo>> {
        const MAX_ATTEMPTS: usize = 3;
        let mut last_err: Option<TtsError> = None;

        for attempt in 0..MAX_ATTEMPTS {
            let gec = generate_sec_ms_gec(current_unix_secs());
            let url = format!(
                "{VOICES_LIST_URL}?trustedclienttoken={TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC={gec}&Sec-MS-GEC-Version={SEC_MS_GEC_VERSION}"
            );

            let res = async {
                let resp = self
                    .http
                    .get(&url)
                    .header("Authority", "speech.platform.bing.com")
                    .header("Sec-CH-UA", format!("\" Not;A Brand\";v=\"99\", \"Microsoft Edge\";v=\"{CHROMIUM_MAJOR_VERSION}\", \"Chromium\";v=\"{CHROMIUM_MAJOR_VERSION}\""))
                    .header("Sec-CH-UA-Mobile", "?0")
                    .header("Accept", "*/*")
                    .header("Sec-Fetch-Site", "none")
                    .header("Sec-Fetch-Mode", "cors")
                    .header("Sec-Fetch-Dest", "empty")
                    .header("Cookie", format!("muid={};", generate_muid()))
                    .send()
                    .await?
                    .error_for_status()?;

                let raw: Vec<RawEdgeVoice> = resp.json().await?;
                Ok::<Vec<VoiceInfo>, TtsError>(
                    raw.into_iter()
                        .map(|v| VoiceInfo {
                            name: v.name,
                            short_name: v.short_name,
                            gender: v.gender,
                            locale: v.locale,
                            friendly_name: v.friendly_name,
                            suggested_codec: v
                                .suggested_codec
                                .unwrap_or_else(|| DEFAULT_OUTPUT_FORMAT.to_string()),
                            status: v.status.unwrap_or_else(|| "GA".to_string()),
                        })
                        .collect(),
                )
            }
            .await;

            match res {
                Ok(voices) => return Ok(voices),
                Err(err) => {
                    last_err = Some(err);
                    if attempt + 1 < MAX_ATTEMPTS {
                        let backoff_ms = if attempt == 0 { 300 } else { 800 };
                        tokio::time::sleep(Duration::from_millis(backoff_ms)).await;
                    }
                }
            }
        }

        Err(last_err.unwrap_or_else(|| TtsError::Timeout("Failed to fetch Edge voices".into())))
    }

    /// Synthesizes text to MP3 bytes and captures `SentenceBoundary` & `WordBoundary` metadata.
    /// Automatically splits long inputs on sentence/clause boundaries, synthesizes each chunk
    /// with retries and per-frame idle timeouts, and stitches MP3 audio + shifted timestamps.
    pub async fn synthesize(&self, req: &SynthesizeRequest) -> Result<RawSynthesisOutput> {
        let trimmed = req.text.trim();
        if trimmed.is_empty() {
            return Err(TtsError::EmptyText);
        }

        let chunks = split_text_for_tts(trimmed, DEFAULT_MAX_CHUNK_CHARS, DEFAULT_MAX_CHUNK_BYTES);
        if chunks.len() <= 1 {
            return self.synthesize_chunk_with_retry(req).await;
        }

        let speakable_chunks: Vec<String> = chunks
            .into_iter()
            .filter(|c| has_speakable_content(c))
            .collect();
        if speakable_chunks.is_empty() {
            return Err(TtsError::NoAudioReceived);
        }

        // Synthesize chunks with bounded concurrency (up to 3 in parallel) while preserving order.
        let sem = std::sync::Arc::new(tokio::sync::Semaphore::new(3));
        let mut futs = Vec::with_capacity(speakable_chunks.len());
        for chunk in speakable_chunks {
            let chunk_req = SynthesizeRequest {
                text: chunk,
                voice: req.voice.clone(),
                rate: req.rate.clone(),
                pitch: req.pitch.clone(),
                volume: req.volume.clone(),
            };
            let permit_sem = sem.clone();
            futs.push(async move {
                let _permit = permit_sem.acquire_owned().await.expect("semaphore closed");
                self.synthesize_chunk_with_retry(&chunk_req).await
            });
        }

        let results = futures_util::future::join_all(futs).await;

        let total_mp3_bytes: usize = results
            .iter()
            .filter_map(|r| r.as_ref().ok().map(|o| o.audio_mp3.len()))
            .sum();
        let total_boundaries: usize = results
            .iter()
            .filter_map(|r| r.as_ref().ok().map(|o| o.boundaries.len()))
            .sum();

        let mut combined_mp3: Vec<u8> = Vec::with_capacity(total_mp3_bytes);
        let mut combined_boundaries: Vec<BoundaryEvent> = Vec::with_capacity(total_boundaries);
        let mut cursor_secs = 0.0_f64;

        for res in results {
            let chunk_out = match res {
                Ok(out) => out,
                Err(TtsError::NoAudioReceived) | Err(TtsError::EmptyText) => continue,
                Err(err) => return Err(err),
            };

            let chunk_mp3_dur = estimate_mp3_duration_secs(&chunk_out.audio_mp3);
            let chunk_dur = if chunk_mp3_dur > 0.0 {
                chunk_mp3_dur
            } else {
                chunk_out.duration_secs
            };

            combined_mp3.extend_from_slice(&chunk_out.audio_mp3);
            for mut b in chunk_out.boundaries {
                b.offset_secs += cursor_secs;
                combined_boundaries.push(b);
            }
            cursor_secs += chunk_dur;
        }

        if combined_mp3.is_empty() {
            return Err(TtsError::NoAudioReceived);
        }

        let boundary_max = combined_boundaries
            .iter()
            .map(|b| b.offset_secs + b.duration_secs)
            .fold(0.0_f64, f64::max);

        Ok(RawSynthesisOutput {
            audio_mp3: combined_mp3,
            boundaries: combined_boundaries,
            duration_secs: cursor_secs.max(boundary_max),
        })
    }

    async fn synthesize_chunk_with_retry(
        &self,
        req: &SynthesizeRequest,
    ) -> Result<RawSynthesisOutput> {
        const MAX_ATTEMPTS: usize = 3;
        let mut last_err: Option<TtsError> = None;

        for attempt in 0..MAX_ATTEMPTS {
            match self.synthesize_single_chunk(req).await {
                Ok(out) => return Ok(out),
                Err(err) if !is_retryable_error(&err) => return Err(err),
                Err(err) => {
                    last_err = Some(err);
                    if attempt + 1 < MAX_ATTEMPTS {
                        let backoff_ms = if attempt == 0 { 300 } else { 800 };
                        tokio::time::sleep(Duration::from_millis(backoff_ms)).await;
                    }
                }
            }
        }

        Err(last_err.unwrap_or(TtsError::NoAudioReceived))
    }

    async fn synthesize_single_chunk(&self, req: &SynthesizeRequest) -> Result<RawSynthesisOutput> {
        let trimmed = req.text.trim();
        if trimmed.is_empty() {
            return Err(TtsError::EmptyText);
        }

        let connection_id = Uuid::new_v4().simple().to_string();
        let request_id = Uuid::new_v4().simple().to_string();
        let gec = generate_sec_ms_gec(current_unix_secs());

        let ws_url = format!(
            "{WSS_BASE_URL}?TrustedClientToken={TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC={gec}&Sec-MS-GEC-Version={SEC_MS_GEC_VERSION}&ConnectionId={connection_id}"
        );

        let mut ws_req = ws_url
            .into_client_request()
            .map_err(|e| TtsError::InvalidRequest(e.to_string()))?;

        let headers = ws_req.headers_mut();
        headers.insert(
            "Origin",
            HeaderValue::from_static("chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold"),
        );
        headers.insert("Pragma", HeaderValue::from_static("no-cache"));
        headers.insert("Cache-Control", HeaderValue::from_static("no-cache"));
        headers.insert(
            "Accept-Encoding",
            HeaderValue::from_static("gzip, deflate, br, zstd"),
        );
        headers.insert(
            "Accept-Language",
            HeaderValue::from_static("en-US,en;q=0.9"),
        );
        headers.insert(
            "User-Agent",
            HeaderValue::from_str(&user_agent())
                .map_err(|e| TtsError::InvalidRequest(e.to_string()))?,
        );
        headers.insert(
            "Cookie",
            HeaderValue::from_str(&format!("muid={};", generate_muid()))
                .map_err(|e| TtsError::InvalidRequest(e.to_string()))?,
        );

        let (mut ws_stream, _) = timeout(Duration::from_secs(15), connect_async(ws_req))
            .await
            .map_err(|_| TtsError::Timeout("Edge TTS WebSocket connect timed out".into()))??;

        let timestamp = format_rfc1123_now();
        let config_payload = format!(
            "X-Timestamp:{timestamp}\r\n\
             Content-Type:application/json; charset=utf-8\r\n\
             Path:speech.config\r\n\r\n\
             {{\"context\":{{\"synthesis\":{{\"audio\":{{\"metadataoptions\":{{\"sentenceBoundaryEnabled\":\"true\",\"wordBoundaryEnabled\":\"true\"}},\"outputFormat\":\"{DEFAULT_OUTPUT_FORMAT}\"}}}}}}}}"
        );
        ws_stream.send(Message::Text(config_payload.into())).await?;

        let ssml = build_ssml(req);
        let ssml_payload = format!(
            "X-RequestId:{request_id}\r\n\
             Content-Type:application/ssml+xml\r\n\
             X-Timestamp:{timestamp}\r\n\
             Path:ssml\r\n\r\n\
             {ssml}"
        );
        ws_stream.send(Message::Text(ssml_payload.into())).await?;

        let mut audio_mp3: Vec<u8> = Vec::new();
        let mut boundaries: Vec<BoundaryEvent> = Vec::new();

        let receive_loop = async {
            loop {
                let next_frame = timeout(Duration::from_secs(20), ws_stream.next())
                    .await
                    .map_err(|_| TtsError::Timeout("Edge TTS stream idle timed out".into()))?;
                let Some(frame) = next_frame else {
                    break;
                };
                match frame? {
                    Message::Text(text) => {
                        let s = text.as_str();
                        if let Some((header, body)) = s.split_once("\r\n\r\n") {
                            if header.contains("Path:turn.end") {
                                break;
                            }
                            if header.contains("Path:audio.metadata") {
                                parse_metadata_body(body, &mut boundaries);
                            }
                        }
                    }
                    Message::Binary(bin) => {
                        if bin.len() >= 2 {
                            let header_len = u16::from_be_bytes([bin[0], bin[1]]) as usize;
                            let data_start = 2 + header_len;
                            if data_start <= bin.len() {
                                let header_str = String::from_utf8_lossy(&bin[2..data_start]);
                                if header_str.contains("Path:audio") {
                                    audio_mp3.extend_from_slice(&bin[data_start..]);
                                }
                            }
                        }
                    }
                    Message::Close(_) => break,
                    _ => {}
                }
            }
            Ok::<(), TtsError>(())
        };

        timeout(Duration::from_secs(60), receive_loop)
            .await
            .map_err(|_| TtsError::Timeout("Edge TTS synthesis timed out".into()))??;

        if audio_mp3.is_empty() {
            return Err(TtsError::NoAudioReceived);
        }

        let boundary_dur = boundaries
            .iter()
            .map(|b| b.offset_secs + b.duration_secs)
            .fold(0.0_f64, f64::max);
        let mp3_dur = estimate_mp3_duration_secs(&audio_mp3);
        let duration_secs = mp3_dur.max(boundary_dur);

        Ok(RawSynthesisOutput {
            audio_mp3,
            boundaries,
            duration_secs,
        })
    }
}

#[derive(Debug, Deserialize)]
struct MetadataEnvelope {
    #[serde(rename = "Metadata")]
    metadata: Vec<MetadataItem>,
}

#[derive(Debug, Deserialize)]
struct MetadataItem {
    #[serde(rename = "Type")]
    item_type: String,
    #[serde(rename = "Data")]
    data: MetadataData,
}

#[derive(Debug, Deserialize)]
struct MetadataData {
    #[serde(rename = "Offset")]
    offset: u64,
    #[serde(rename = "Duration")]
    duration: u64,
    text: MetadataText,
}

#[derive(Debug, Deserialize)]
struct MetadataText {
    #[serde(rename = "Text")]
    text: String,
}

fn parse_metadata_body(body: &str, out: &mut Vec<BoundaryEvent>) {
    if let Ok(env) = serde_json::from_str::<MetadataEnvelope>(body) {
        for item in env.metadata {
            let kind = match item.item_type.as_str() {
                "SentenceBoundary" => BoundaryKind::Sentence,
                "WordBoundary" => BoundaryKind::Word,
                _ => continue,
            };
            out.push(BoundaryEvent {
                kind,
                offset_secs: item.data.offset as f64 / 10_000_000.0,
                duration_secs: item.data.duration as f64 / 10_000_000.0,
                text: item.data.text.text,
            });
        }
    }
}

fn format_rfc1123_now() -> String {
    // Edge TTS expects a JS Date-like UTC timestamp string.
    let secs = current_unix_secs();
    format!("Thu Jan 01 1970 00:00:00 GMT+0000 (Coordinated Universal Time) {secs}")
}

/// Splits long text into chunks that fit comfortably inside a single Edge TTS SSML request,
/// preferring paragraph/newline, sentence, clause, and whitespace boundaries.
pub fn split_text_for_tts(text: &str, max_chars: usize, max_utf8_bytes: usize) -> Vec<String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }
    let max_chars = max_chars.max(1);
    let max_utf8_bytes = max_utf8_bytes.max(4);

    if trimmed.chars().count() <= max_chars && trimmed.len() <= max_utf8_bytes {
        return vec![trimmed.to_string()];
    }

    let mut chunks = Vec::new();
    let mut remaining = trimmed;

    while !remaining.is_empty() {
        remaining = remaining.trim_start();
        if remaining.is_empty() {
            break;
        }

        // Find the largest valid UTF-8 byte boundary <= max_chars and <= max_utf8_bytes.
        let mut limit_byte = 0usize;
        let mut char_count = 0usize;
        for (byte_idx, ch) in remaining.char_indices() {
            let next_byte = byte_idx + ch.len_utf8();
            if char_count >= max_chars || next_byte > max_utf8_bytes {
                break;
            }
            limit_byte = next_byte;
            char_count += 1;
        }

        if limit_byte == 0 {
            // Single character exceeds max_utf8_bytes; take one char to guarantee progress.
            if let Some(ch) = remaining.chars().next() {
                limit_byte = ch.len_utf8();
            } else {
                break;
            }
        }

        if limit_byte >= remaining.len() {
            let piece = remaining.trim();
            if !piece.is_empty() {
                chunks.push(piece.to_string());
            }
            break;
        }

        let window = &remaining[..limit_byte];
        let split_at = find_best_split_point(window, limit_byte);

        let piece = remaining[..split_at].trim();
        if !piece.is_empty() {
            chunks.push(piece.to_string());
        }
        remaining = &remaining[split_at..];
    }

    chunks
}

fn find_best_split_point(window: &str, limit_byte: usize) -> usize {
    // 1. Prefer newline boundary.
    if let Some(pos) = window.rfind('\n') {
        if pos > 0 {
            return pos + 1;
        }
    }

    // 2. Prefer sentence-ending punctuation (keeping trailing closing quotes/brackets).
    let mut last_sentence_end: Option<usize> = None;
    let mut iter = window.char_indices().peekable();
    while let Some((idx, ch)) = iter.next() {
        let is_sentence_punct = match ch {
            '。' | '！' | '？' | '；' | '…' | '!' | '?' | ';' => true,
            '.' => {
                // Avoid splitting inside decimals (1.5), dates (2025.12), or filenames (a.png).
                match iter.peek() {
                    None => true,
                    Some(&(_, next_ch)) => {
                        next_ch.is_whitespace() || is_closing_punct(next_ch) || !next_ch.is_ascii_alphanumeric()
                    }
                }
            }
            _ => false,
        };
        if is_sentence_punct {
            let mut end = idx + ch.len_utf8();
            while let Some(&(_, next_ch)) = iter.peek() {
                if is_closing_punct(next_ch) && end + next_ch.len_utf8() <= limit_byte {
                    end += next_ch.len_utf8();
                    iter.next();
                } else {
                    break;
                }
            }
            last_sentence_end = Some(end);
        }
    }
    if let Some(end) = last_sentence_end {
        if end > 0 {
            return end;
        }
    }

    // 3. Fallback to clause-level punctuation.
    if let Some((idx, ch)) = window
        .char_indices()
        .rev()
        .find(|&(_, c)| matches!(c, '，' | ',' | '、' | '：' | ':'))
    {
        let end = idx + ch.len_utf8();
        if end > 0 {
            return end;
        }
    }

    // 4. Fallback to whitespace boundary.
    if let Some((idx, ch)) = window.char_indices().rev().find(|&(_, c)| c.is_whitespace()) {
        if idx > 0 {
            return idx + ch.len_utf8();
        }
    }

    // 5. Hard char boundary.
    limit_byte
}

fn is_closing_punct(ch: char) -> bool {
    matches!(ch, '”' | '’' | '」' | '』' | '）' | '】' | '》' | '"' | '\'' | ')' | ']')
}

/// Generates valid silent MPEG-2 Layer III frames matching `DEFAULT_OUTPUT_FORMAT`
/// (`audio-24khz-48kbitrate-mono-mp3`: 144 bytes/frame, 24ms/frame).
/// Returns `(mp3_bytes, exact_duration_secs)`.
pub fn generate_mp3_silence(duration_ms: u32) -> (Vec<u8>, f64) {
    if duration_ms == 0 {
        return (Vec::new(), 0.0);
    }
    const FRAME_BYTES: usize = 144;
    const FRAME_DURATION_SECS: f64 = 576.0 / 24_000.0; // 0.024s per frame

    let frame_count = ((duration_ms as f64) / 24.0).round().max(1.0) as usize;
    let mut out = vec![0u8; frame_count * FRAME_BYTES];
    for idx in 0..frame_count {
        let off = idx * FRAME_BYTES;
        // MPEG-2, Layer III, no CRC, 48 kbps, 24 kHz, no padding, mono, original=1.
        out[off] = 0xFF;
        out[off + 1] = 0xF3;
        out[off + 2] = 0x64;
        out[off + 3] = 0xC4;
    }

    (out, frame_count as f64 * FRAME_DURATION_SECS)
}

/// Computes exact playback duration in seconds by scanning MPEG-1/2/2.5 Layer III frames.
/// Returns `0.0` if no valid MP3 frames are found.
pub fn estimate_mp3_duration_secs(mp3: &[u8]) -> f64 {
    const BITRATES_V1_L3: [u32; 16] = [
        0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0,
    ];
    const BITRATES_V2_L3: [u32; 16] = [
        0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0,
    ];
    const SR_V1: [u32; 4] = [44_100, 48_000, 32_000, 0];
    const SR_V2: [u32; 4] = [22_050, 24_000, 16_000, 0];
    const SR_V25: [u32; 4] = [11_025, 12_000, 8_000, 0];

    let mut i = 0usize;
    let mut total_secs = 0.0_f64;

    // Skip optional ID3v2 header at the start.
    if mp3.len() >= 10 && &mp3[0..3] == b"ID3" {
        let size = (((mp3[6] & 0x7F) as usize) << 21)
            | (((mp3[7] & 0x7F) as usize) << 14)
            | (((mp3[8] & 0x7F) as usize) << 7)
            | ((mp3[9] & 0x7F) as usize);
        i = (10 + size).min(mp3.len());
    }

    while i + 4 <= mp3.len() {
        if mp3[i] != 0xFF || (mp3[i + 1] & 0xE0) != 0xE0 {
            i += 1;
            continue;
        }

        let version_bits = (mp3[i + 1] >> 3) & 0x03;
        let layer_bits = (mp3[i + 1] >> 1) & 0x03;
        let bitrate_idx = ((mp3[i + 2] >> 4) & 0x0F) as usize;
        let sr_idx = ((mp3[i + 2] >> 2) & 0x03) as usize;
        let padding = ((mp3[i + 2] >> 1) & 0x01) as usize;

        // Only Layer III (layer_bits == 1) and valid MPEG versions (0, 2, 3).
        if layer_bits != 1 || version_bits == 1 {
            i += 1;
            continue;
        }

        let (bitrate_kbps, sample_rate, samples_per_frame, coeff) = match version_bits {
            3 => (BITRATES_V1_L3[bitrate_idx], SR_V1[sr_idx], 1152_usize, 144_usize),
            2 => (BITRATES_V2_L3[bitrate_idx], SR_V2[sr_idx], 576_usize, 72_usize),
            0 => (BITRATES_V2_L3[bitrate_idx], SR_V25[sr_idx], 576_usize, 72_usize),
            _ => {
                i += 1;
                continue;
            }
        };

        if bitrate_kbps == 0 || sample_rate == 0 {
            i += 1;
            continue;
        }

        let frame_len = (coeff * (bitrate_kbps as usize) * 1000) / (sample_rate as usize) + padding;
        if frame_len < 4 || i + frame_len > mp3.len() {
            break;
        }

        total_secs += samples_per_frame as f64 / sample_rate as f64;
        i += frame_len;
    }

    total_secs
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn generates_deterministic_v2_gec() {
        let token = generate_sec_ms_gec(1_700_000_000);
        assert_eq!(token.len(), 81);
        assert_eq!(token.as_bytes()[16], b'-');
        // Same 5-minute window yields identical token
        assert_eq!(token, generate_sec_ms_gec(1_700_000_050));
    }

    #[test]
    fn escapes_ssml_xml_entities() {
        assert_eq!(escape_xml("A & B <C> \"D\" 'E'"), "A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;");
    }

    #[test]
    fn parses_sentence_boundary_metadata() {
        let sample = r#"{"Metadata":[{"Type":"SentenceBoundary","Data":{"Offset":500000,"Duration":24500000,"text":{"Text":"Hello world.","Length":12,"BoundaryType":"SentenceBoundary"}}}]}"#;
        let mut events = Vec::new();
        parse_metadata_body(sample, &mut events);
        assert_eq!(events.len(), 1);
        assert_eq!(events[0].kind, BoundaryKind::Sentence);
        assert!((events[0].offset_secs - 0.05).abs() < 1e-6);
        assert!((events[0].duration_secs - 2.45).abs() < 1e-6);
        assert_eq!(events[0].text, "Hello world.");
    }

    #[test]
    fn splits_long_chinese_text_on_sentences_within_limits() {
        let para = "出海这条路是没问题的，社群教程也是没问题的，有问题的是我们自己。".repeat(40);
        let chunks = split_text_for_tts(&para, 200, 600);
        assert!(chunks.len() > 2);
        for chunk in &chunks {
            assert!(chunk.chars().count() <= 200);
            assert!(chunk.len() <= 600);
            assert!(chunk.ends_with('。'), "chunk should end on sentence boundary: {chunk}");
        }
        assert_eq!(chunks.concat(), para);
    }

    #[test]
    fn splits_long_text_without_breaking_decimals_or_filenames() {
        let text = "In 2025.12 we shipped img_v3.png and reached 1.5x growth. Next we scaled to 10k users.";
        let chunks = split_text_for_tts(text, 65, 65);
        assert_eq!(chunks.len(), 2);
        assert_eq!(chunks[0], "In 2025.12 we shipped img_v3.png and reached 1.5x growth.");
        assert_eq!(chunks[1], "Next we scaled to 10k users.");
    }

    #[test]
    fn estimates_mpeg2_24khz_48kbps_mp3_duration() {
        // MPEG-2 (version=2), Layer III (layer=1), 48kbps (idx=6), 24kHz (idx=1), padding=0
        // Frame length = 72 * 48000 / 24000 = 144 bytes, duration = 576 / 24000 = 0.024s.
        let mut frame = vec![0u8; 144];
        frame[0] = 0xFF;
        frame[1] = 0xF3;
        frame[2] = 0x64;
        frame[3] = 0xC4;

        let mut ten_frames = Vec::with_capacity(144 * 10);
        for _ in 0..10 {
            ten_frames.extend_from_slice(&frame);
        }
        let dur = estimate_mp3_duration_secs(&ten_frames);
        assert!((dur - 0.24).abs() < 1e-6, "expected 0.24s, got {dur}");
    }

    #[test]
    fn generates_valid_mp3_silence_matching_estimated_duration() {
        let (mp3, secs) = generate_mp3_silence(600);
        assert_eq!(mp3.len(), 25 * 144);
        assert!((secs - 0.6).abs() < 1e-6);
        let parsed = estimate_mp3_duration_secs(&mp3);
        assert!((parsed - 0.6).abs() < 1e-6);
    }

    #[test]
    fn generates_empty_silence_for_zero_ms() {
        let (mp3, secs) = generate_mp3_silence(0);
        assert!(mp3.is_empty());
        assert_eq!(secs, 0.0);
    }

    #[test]
    fn classifies_retryable_vs_terminal_errors() {
        assert!(is_retryable_error(&TtsError::Timeout("ws".into())));
        assert!(is_retryable_error(&TtsError::Io(std::io::Error::new(
            std::io::ErrorKind::ConnectionReset,
            "reset"
        ))));
        assert!(!is_retryable_error(&TtsError::NoAudioReceived));
        assert!(!is_retryable_error(&TtsError::EmptyText));
        assert!(!is_retryable_error(&TtsError::Cancelled));
        assert!(!is_retryable_error(&TtsError::InvalidRequest("bad".into())));
    }

    #[test]
    fn builds_ssml_with_inferred_locale_and_escaped_text() {
        let req = SynthesizeRequest {
            text: "A & B < C".to_string(),
            voice: "zh-CN-YunxiNeural".to_string(),
            rate: "+10%".to_string(),
            pitch: "-2Hz".to_string(),
            volume: "+0%".to_string(),
        };
        let ssml = build_ssml(&req);
        assert!(ssml.contains("xml:lang='zh-CN'"));
        assert!(ssml.contains("name='zh-CN-YunxiNeural'"));
        assert!(ssml.contains("A &amp; B &lt; C"));
    }
}

/// Returns true when a synthesis error is likely transient and worth retrying.
pub fn is_retryable_error(err: &TtsError) -> bool {
    !matches!(
        err,
        TtsError::NoAudioReceived
            | TtsError::EmptyText
            | TtsError::InvalidRequest(_)
            | TtsError::Cancelled
    )
}
