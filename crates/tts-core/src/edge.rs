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

pub const TRUSTED_CLIENT_TOKEN: &str = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
pub const CHROMIUM_FULL_VERSION: &str = "143.0.3650.75";
pub const CHROMIUM_MAJOR_VERSION: &str = "143";
pub const SEC_MS_GEC_VERSION: &str = "2-143.0.3650.75";
pub const DEFAULT_OUTPUT_FORMAT: &str = "audio-24khz-48kbitrate-mono-mp3";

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
            .build()
            .expect("failed to build reqwest client");
        Self { http }
    }

    /// Fetches the full Microsoft Edge Neural voice catalog (~300+ voices).
    pub async fn list_voices(&self) -> Result<Vec<VoiceInfo>> {
        let gec = generate_sec_ms_gec(current_unix_secs());
        let url = format!(
            "{VOICES_LIST_URL}?trustedclienttoken={TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC={gec}&Sec-MS-GEC-Version={SEC_MS_GEC_VERSION}"
        );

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
        Ok(raw
            .into_iter()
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
            .collect())
    }

    /// Synthesizes text to MP3 bytes and captures `SentenceBoundary` & `WordBoundary` metadata.
    pub async fn synthesize(&self, req: &SynthesizeRequest) -> Result<RawSynthesisOutput> {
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
            .map_err(|_| TtsError::InvalidRequest("Edge TTS WebSocket connect timed out".into()))??;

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
            while let Some(frame) = ws_stream.next().await {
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

        timeout(Duration::from_secs(25), receive_loop)
            .await
            .map_err(|_| TtsError::InvalidRequest("Edge TTS synthesis timed out".into()))??;

        if audio_mp3.is_empty() {
            return Err(TtsError::NoAudioReceived);
        }

        let duration_secs = boundaries
            .iter()
            .map(|b| b.offset_secs + b.duration_secs)
            .fold(0.0_f64, f64::max);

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
}
