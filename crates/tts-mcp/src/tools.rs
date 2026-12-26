use std::collections::HashMap;
use std::fmt;
use std::path::{Path, PathBuf};

use serde::Deserialize;
use serde_json::{json, Value};
use tokio::sync::Mutex;
use tts_core::{
    aligner::align_block_cues,
    edge::{EdgeTtsClient, SynthesizeRequest, VoiceInfo},
    export::{to_cues_json, to_srt, to_vtt, CuesManifest},
    mcp_history::{
        append_history_entry, build_text_preview, new_entry_id, now_epoch_ms, McpHistoryEntry,
    },
    parser::{compute_block_hash, parse_markdown_blocks, BlockKind, DocumentBlock, ParseOptions},
    synthesize_markdown_document, CachedBlockAudio,
};

const DEFAULT_VOICE: &str = "en-US-AndrewMultilingualNeural";
const DEFAULT_RATE: &str = "+0%";
const DEFAULT_PITCH: &str = "+0Hz";
const DEFAULT_VOLUME: &str = "+0%";

#[derive(Debug)]
pub enum ToolError {
    UnknownTool(String),
    InvalidArgs(String),
    Execution(String),
}

impl fmt::Display for ToolError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ToolError::UnknownTool(name) => write!(f, "Unknown tool: {name}"),
            ToolError::InvalidArgs(msg) => write!(f, "Invalid arguments: {msg}"),
            ToolError::Execution(msg) => write!(f, "{msg}"),
        }
    }
}

impl std::error::Error for ToolError {}

pub struct ToolState {
    client: EdgeTtsClient,
    voices_cache: Mutex<Option<Vec<VoiceInfo>>>,
    block_cache: Mutex<HashMap<String, CachedBlockAudio>>,
}

impl Default for ToolState {
    fn default() -> Self {
        Self::new()
    }
}

impl ToolState {
    pub fn new() -> Self {
        Self {
            client: EdgeTtsClient::new(),
            voices_cache: Mutex::new(None),
            block_cache: Mutex::new(HashMap::new()),
        }
    }

    pub async fn call_tool(&self, name: &str, arguments: Value) -> Result<Value, ToolError> {
        match name {
            "list_voices" => self.handle_list_voices(arguments).await,
            "synthesize_speech" => self.handle_synthesize_speech(arguments).await,
            "synthesize_markdown" => self.handle_synthesize_markdown(arguments).await,
            "parse_markdown_script" => self.handle_parse_markdown_script(arguments).await,
            other => Err(ToolError::UnknownTool(other.to_string())),
        }
    }

    async fn handle_list_voices(&self, arguments: Value) -> Result<Value, ToolError> {
        let args: ListVoicesArgs = serde_json::from_value(arguments)
            .map_err(|e| ToolError::InvalidArgs(e.to_string()))?;

        let voices = {
            let mut guard = self.voices_cache.lock().await;
            if args.refresh || guard.is_none() {
                let fetched = self
                    .client
                    .list_voices()
                    .await
                    .map_err(|e| ToolError::Execution(format!("Failed to list voices: {e}")))?;
                *guard = Some(fetched);
            }
            guard.as_ref().cloned().unwrap_or_default()
        };

        let locale_filter = args.locale.as_deref().map(|s| s.trim().to_ascii_lowercase());
        let gender_filter = args.gender.as_deref().map(|s| s.trim().to_ascii_lowercase());
        let search_filter = args.search.as_deref().map(|s| s.trim().to_ascii_lowercase());

        let filtered: Vec<&VoiceInfo> = voices
            .iter()
            .filter(|v| {
                if let Some(ref loc) = locale_filter {
                    if !loc.is_empty() && !v.locale.to_ascii_lowercase().starts_with(loc) {
                        return false;
                    }
                }
                if let Some(ref gen) = gender_filter {
                    if !gen.is_empty() && v.gender.to_ascii_lowercase() != *gen {
                        return false;
                    }
                }
                if let Some(ref q) = search_filter {
                    if !q.is_empty() {
                        let hay_short = v.short_name.to_ascii_lowercase();
                        let hay_friendly = v.friendly_name.to_ascii_lowercase();
                        let hay_locale = v.locale.to_ascii_lowercase();
                        if !hay_short.contains(q)
                            && !hay_friendly.contains(q)
                            && !hay_locale.contains(q)
                        {
                            return false;
                        }
                    }
                }
                true
            })
            .collect();

        let total_matched = filtered.len();
        let limit = args.limit.unwrap_or(50).clamp(1, 500);
        let returned: Vec<Value> = filtered
            .into_iter()
            .take(limit)
            .map(|v| {
                json!({
                    "shortName": v.short_name,
                    "locale": v.locale,
                    "gender": v.gender,
                    "friendlyName": v.friendly_name,
                })
            })
            .collect();

        Ok(json!({
            "totalCatalog": voices.len(),
            "totalMatched": total_matched,
            "returned": returned.len(),
            "voices": returned,
        }))
    }

    async fn handle_synthesize_speech(&self, arguments: Value) -> Result<Value, ToolError> {
        let args: SynthesizeSpeechArgs = serde_json::from_value(arguments)
            .map_err(|e| ToolError::InvalidArgs(e.to_string()))?;

        let text = args.text.trim();
        if text.is_empty() {
            return Err(ToolError::InvalidArgs("`text` must not be empty".to_string()));
        }

        let output_path = resolve_path(&args.output_path)?;
        if let Some(parent) = output_path.parent() {
            if !parent.as_os_str().is_empty() {
                tokio::fs::create_dir_all(parent).await.map_err(|e| {
                    ToolError::Execution(format!(
                        "Failed to create directory {}: {e}",
                        parent.display()
                    ))
                })?;
            }
        }

        let voice = args.voice.unwrap_or_else(|| DEFAULT_VOICE.to_string());
        let rate = args.rate.unwrap_or_else(|| DEFAULT_RATE.to_string());
        let pitch = args.pitch.unwrap_or_else(|| DEFAULT_PITCH.to_string());
        let volume = args.volume.unwrap_or_else(|| DEFAULT_VOLUME.to_string());

        let req = SynthesizeRequest {
            text: text.to_string(),
            voice: voice.clone(),
            rate: rate.clone(),
            pitch: pitch.clone(),
            volume: volume.clone(),
        };

        let output = self
            .client
            .synthesize(&req)
            .await
            .map_err(|e| ToolError::Execution(format!("Edge TTS synthesis failed: {e}")))?;

        tokio::fs::write(&output_path, &output.audio_mp3)
            .await
            .map_err(|e| {
                ToolError::Execution(format!(
                    "Failed to write MP3 to {}: {e}",
                    output_path.display()
                ))
            })?;

        let cues = align_block_cues(
            "blk-001",
            text,
            &output.boundaries,
            0.0,
            output.duration_secs,
            0,
        );

        let duration_secs = (output.duration_secs * 1000.0).round() / 1000.0;
        let audio_file_name = output_path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("audio.mp3")
            .to_string();
        let default_title = output_path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("audio")
            .to_string();
        let title = args.title.unwrap_or(default_title);

        let mut written_files = serde_json::Map::new();
        written_files.insert(
            "mp3".to_string(),
            Value::String(output_path.display().to_string()),
        );

        let subtitle_formats = args.subtitle_formats.unwrap_or_default();
        for fmt_name in &subtitle_formats {
            match fmt_name.as_str() {
                "srt" => {
                    let path = sibling_path(&output_path, "srt");
                    tokio::fs::write(&path, to_srt(&cues)).await.map_err(|e| {
                        ToolError::Execution(format!("Failed to write {}: {e}", path.display()))
                    })?;
                    written_files.insert("srt".to_string(), Value::String(path.display().to_string()));
                }
                "vtt" => {
                    let path = sibling_path(&output_path, "vtt");
                    tokio::fs::write(&path, to_vtt(&cues)).await.map_err(|e| {
                        ToolError::Execution(format!("Failed to write {}: {e}", path.display()))
                    })?;
                    written_files.insert("vtt".to_string(), Value::String(path.display().to_string()));
                }
                "cues_json" => {
                    let block = DocumentBlock {
                        id: "blk-001".to_string(),
                        index: 0,
                        kind: BlockKind::Paragraph,
                        raw_markdown: text.to_string(),
                        plain_text: text.to_string(),
                        voice: voice.clone(),
                        rate: rate.clone(),
                        pitch: pitch.clone(),
                        content_hash: compute_block_hash(text, &voice, &rate, &pitch),
                        pause_before_ms: 0,
                    };
                    let manifest = CuesManifest {
                        version: "1.0".to_string(),
                        title: title.clone(),
                        audio_url: audio_file_name.clone(),
                        duration: duration_secs,
                        blocks: vec![block],
                        cues: cues.clone(),
                    };
                    let json_str = to_cues_json(&manifest)
                        .map_err(|e| ToolError::Execution(format!("Failed to serialize cues.json: {e}")))?;
                    let path = sibling_path(&output_path, "cues.json");
                    tokio::fs::write(&path, json_str).await.map_err(|e| {
                        ToolError::Execution(format!("Failed to write {}: {e}", path.display()))
                    })?;
                    written_files.insert(
                        "cuesJson".to_string(),
                        Value::String(path.display().to_string()),
                    );
                }
                other => {
                    return Err(ToolError::InvalidArgs(format!(
                        "Unsupported subtitle format `{other}` (expected `srt`, `vtt`, or `cues_json`)"
                    )));
                }
            }
        }

        let written_file_list: Vec<String> = written_files
            .values()
            .filter_map(|v| v.as_str().map(str::to_string))
            .collect();
        let history_entry = McpHistoryEntry {
            id: new_entry_id(),
            tool: "synthesize_speech".to_string(),
            title: title.clone(),
            audio_path: output_path.display().to_string(),
            voice: voice.clone(),
            rate: rate.clone(),
            pitch: pitch.clone(),
            duration_secs,
            bytes: output.audio_mp3.len() as u64,
            cue_count: cues.len(),
            block_count: Some(1),
            text_preview: build_text_preview(text, 160),
            written_files: written_file_list,
            created_at_ms: now_epoch_ms(),
        };
        if let Err(err) = append_history_entry(history_entry) {
            eprintln!("[edge-tts-mcp] warning: failed to record MCP history: {err}");
        }

        Ok(json!({
            "audioPath": output_path.display().to_string(),
            "bytes": output.audio_mp3.len(),
            "durationSecs": duration_secs,
            "voice": voice,
            "rate": rate,
            "pitch": pitch,
            "volume": volume,
            "cueCount": cues.len(),
            "writtenFiles": written_files,
        }))
    }

    async fn handle_synthesize_markdown(&self, arguments: Value) -> Result<Value, ToolError> {
        let args: SynthesizeMarkdownArgs = serde_json::from_value(arguments)
            .map_err(|e| ToolError::InvalidArgs(e.to_string()))?;

        let (markdown, inferred_base) =
            load_markdown_source(args.markdown.as_deref(), args.input_path.as_deref()).await?;

        let output_dir = resolve_path(&args.output_dir)?;
        tokio::fs::create_dir_all(&output_dir).await.map_err(|e| {
            ToolError::Execution(format!(
                "Failed to create output directory {}: {e}",
                output_dir.display()
            ))
        })?;

        let base_name = args
            .base_name
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(sanitize_base_name)
            .or(inferred_base)
            .unwrap_or_else(|| "audio".to_string());

        let title = args
            .title
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or(&base_name)
            .to_string();

        let options = ParseOptions {
            default_voice: args
                .default_voice
                .unwrap_or_else(|| DEFAULT_VOICE.to_string()),
            default_rate: args
                .default_rate
                .unwrap_or_else(|| DEFAULT_RATE.to_string()),
            default_pitch: args
                .default_pitch
                .unwrap_or_else(|| DEFAULT_PITCH.to_string()),
        };

        let result = {
            let mut cache_guard = self.block_cache.lock().await;
            synthesize_markdown_document(
                &self.client,
                &title,
                &markdown,
                &options,
                &mut cache_guard,
            )
            .await
            .map_err(|e| ToolError::Execution(format!("Markdown synthesis failed: {e}")))?
        };

        let mp3_file_name = format!("{base_name}.mp3");
        let mp3_path = output_dir.join(&mp3_file_name);
        tokio::fs::write(&mp3_path, &result.audio_mp3)
            .await
            .map_err(|e| {
                ToolError::Execution(format!("Failed to write {}: {e}", mp3_path.display()))
            })?;

        let mut written_files = serde_json::Map::new();
        written_files.insert(
            "mp3".to_string(),
            Value::String(mp3_path.display().to_string()),
        );

        let subtitle_formats = args.subtitle_formats.unwrap_or_else(|| {
            vec![
                "srt".to_string(),
                "vtt".to_string(),
                "cues_json".to_string(),
            ]
        });

        for fmt_name in &subtitle_formats {
            match fmt_name.as_str() {
                "srt" => {
                    let path = output_dir.join(format!("{base_name}.srt"));
                    tokio::fs::write(&path, &result.summary.srt)
                        .await
                        .map_err(|e| {
                            ToolError::Execution(format!("Failed to write {}: {e}", path.display()))
                        })?;
                    written_files.insert("srt".to_string(), Value::String(path.display().to_string()));
                }
                "vtt" => {
                    let path = output_dir.join(format!("{base_name}.vtt"));
                    tokio::fs::write(&path, &result.summary.vtt)
                        .await
                        .map_err(|e| {
                            ToolError::Execution(format!("Failed to write {}: {e}", path.display()))
                        })?;
                    written_files.insert("vtt".to_string(), Value::String(path.display().to_string()));
                }
                "cues_json" => {
                    let manifest = CuesManifest {
                        version: "1.0".to_string(),
                        title: title.clone(),
                        audio_url: mp3_file_name.clone(),
                        duration: result.summary.duration_secs,
                        blocks: result.summary.blocks.clone(),
                        cues: result.summary.cues.clone(),
                    };
                    let cues_json = to_cues_json(&manifest).map_err(|e| {
                        ToolError::Execution(format!("Failed to serialize cues.json: {e}"))
                    })?;
                    let path = output_dir.join(format!("{base_name}.cues.json"));
                    tokio::fs::write(&path, cues_json).await.map_err(|e| {
                        ToolError::Execution(format!("Failed to write {}: {e}", path.display()))
                    })?;
                    written_files.insert(
                        "cuesJson".to_string(),
                        Value::String(path.display().to_string()),
                    );
                }
                other => {
                    return Err(ToolError::InvalidArgs(format!(
                        "Unsupported subtitle format `{other}` (expected `srt`, `vtt`, or `cues_json`)"
                    )));
                }
            }
        }

        let written_file_list: Vec<String> = written_files
            .values()
            .filter_map(|v| v.as_str().map(str::to_string))
            .collect();
        let primary_voice = result
            .summary
            .blocks
            .first()
            .map(|b| b.voice.clone())
            .unwrap_or_else(|| options.default_voice.clone());
        let preview_source = result
            .summary
            .blocks
            .iter()
            .map(|b| b.plain_text.as_str())
            .collect::<Vec<_>>()
            .join(" ");
        let history_entry = McpHistoryEntry {
            id: new_entry_id(),
            tool: "synthesize_markdown".to_string(),
            title: title.clone(),
            audio_path: mp3_path.display().to_string(),
            voice: primary_voice,
            rate: options.default_rate.clone(),
            pitch: options.default_pitch.clone(),
            duration_secs: result.summary.duration_secs,
            bytes: result.audio_mp3.len() as u64,
            cue_count: result.summary.cues.len(),
            block_count: Some(result.summary.blocks.len()),
            text_preview: build_text_preview(
                if preview_source.trim().is_empty() {
                    &markdown
                } else {
                    &preview_source
                },
                160,
            ),
            written_files: written_file_list,
            created_at_ms: now_epoch_ms(),
        };
        if let Err(err) = append_history_entry(history_entry) {
            eprintln!("[edge-tts-mcp] warning: failed to record MCP history: {err}");
        }

        Ok(json!({
            "audioPath": mp3_path.display().to_string(),
            "bytes": result.audio_mp3.len(),
            "durationSecs": result.summary.duration_secs,
            "blockCount": result.summary.blocks.len(),
            "cueCount": result.summary.cues.len(),
            "cacheHits": result.summary.cache_hits,
            "synthesizedCount": result.summary.synthesized_count,
            "writtenFiles": written_files,
        }))
    }

    async fn handle_parse_markdown_script(&self, arguments: Value) -> Result<Value, ToolError> {
        let args: ParseMarkdownArgs = serde_json::from_value(arguments)
            .map_err(|e| ToolError::InvalidArgs(e.to_string()))?;

        let (markdown, _) =
            load_markdown_source(args.markdown.as_deref(), args.input_path.as_deref()).await?;

        let options = ParseOptions {
            default_voice: args
                .default_voice
                .unwrap_or_else(|| DEFAULT_VOICE.to_string()),
            default_rate: args
                .default_rate
                .unwrap_or_else(|| DEFAULT_RATE.to_string()),
            default_pitch: args
                .default_pitch
                .unwrap_or_else(|| DEFAULT_PITCH.to_string()),
        };

        let blocks = parse_markdown_blocks(&markdown, &options);
        Ok(json!({
            "blockCount": blocks.len(),
            "blocks": blocks,
        }))
    }
}

async fn load_markdown_source(
    inline_markdown: Option<&str>,
    input_path: Option<&str>,
) -> Result<(String, Option<String>), ToolError> {
    match (inline_markdown, input_path) {
        (Some(_), Some(_)) => Err(ToolError::InvalidArgs(
            "Provide either `markdown` or `input_path`, not both".to_string(),
        )),
        (None, None) => Err(ToolError::InvalidArgs(
            "Either `markdown` or `input_path` is required".to_string(),
        )),
        (Some(md), None) => {
            if md.trim().is_empty() {
                return Err(ToolError::InvalidArgs(
                    "`markdown` must not be empty".to_string(),
                ));
            }
            Ok((md.to_string(), None))
        }
        (None, Some(path_str)) => {
            let path = resolve_path(path_str)?;
            let content = tokio::fs::read_to_string(&path).await.map_err(|e| {
                ToolError::Execution(format!("Failed to read {}: {e}", path.display()))
            })?;
            let stem = path
                .file_stem()
                .and_then(|s| s.to_str())
                .map(sanitize_base_name)
                .filter(|s| !s.is_empty());
            Ok((content, stem))
        }
    }
}

fn resolve_path(raw: &str) -> Result<PathBuf, ToolError> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(ToolError::InvalidArgs("Path must not be empty".to_string()));
    }
    let path = PathBuf::from(trimmed);
    if path.is_absolute() {
        Ok(path)
    } else {
        let cwd = std::env::current_dir()
            .map_err(|e| ToolError::Execution(format!("Failed to resolve current directory: {e}")))?;
        Ok(cwd.join(path))
    }
}

fn sibling_path(mp3_path: &Path, suffix: &str) -> PathBuf {
    let stem = mp3_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("audio");
    let file_name = format!("{stem}.{suffix}");
    match mp3_path.parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.join(file_name),
        _ => PathBuf::from(file_name),
    }
}

fn sanitize_base_name(raw: &str) -> String {
    let cleaned: String = raw
        .chars()
        .map(|c| {
            if c.is_alphanumeric() || matches!(c, '-' | '_' | '.') {
                c
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches(|c| c == '-' || c == '.');
    if trimmed.is_empty() {
        "audio".to_string()
    } else {
        trimmed.to_string()
    }
}

#[derive(Debug, Deserialize)]
struct ListVoicesArgs {
    locale: Option<String>,
    gender: Option<String>,
    search: Option<String>,
    limit: Option<usize>,
    #[serde(default)]
    refresh: bool,
}

#[derive(Debug, Deserialize)]
struct SynthesizeSpeechArgs {
    text: String,
    output_path: String,
    voice: Option<String>,
    rate: Option<String>,
    pitch: Option<String>,
    volume: Option<String>,
    subtitle_formats: Option<Vec<String>>,
    title: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SynthesizeMarkdownArgs {
    markdown: Option<String>,
    input_path: Option<String>,
    output_dir: String,
    base_name: Option<String>,
    title: Option<String>,
    default_voice: Option<String>,
    default_rate: Option<String>,
    default_pitch: Option<String>,
    subtitle_formats: Option<Vec<String>>,
}

#[derive(Debug, Deserialize)]
struct ParseMarkdownArgs {
    markdown: Option<String>,
    input_path: Option<String>,
    default_voice: Option<String>,
    default_rate: Option<String>,
    default_pitch: Option<String>,
}

pub fn tool_definitions() -> Vec<Value> {
    vec![
        json!({
            "name": "list_voices",
            "description": "List available Microsoft Edge Neural TTS voices (300+ free voices, no API key). Supports filtering by locale prefix (e.g. 'zh-CN', 'en-US', 'ja'), gender ('Male'/'Female'), or keyword search.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "locale": {
                        "type": "string",
                        "description": "Case-insensitive locale prefix filter, e.g. 'zh-CN', 'zh', 'en-US', 'ja-JP'."
                    },
                    "gender": {
                        "type": "string",
                        "enum": ["Male", "Female"],
                        "description": "Filter voices by gender."
                    },
                    "search": {
                        "type": "string",
                        "description": "Case-insensitive substring match against voice shortName, friendlyName, or locale."
                    },
                    "limit": {
                        "type": "integer",
                        "minimum": 1,
                        "maximum": 500,
                        "default": 50,
                        "description": "Maximum number of voices to return (default 50)."
                    },
                    "refresh": {
                        "type": "boolean",
                        "default": false,
                        "description": "Bypass in-memory voice catalog cache and re-fetch from Edge."
                    }
                }
            },
            "annotations": {
                "readOnlyHint": true,
                "idempotentHint": true,
                "openWorldHint": true
            }
        }),
        json!({
            "name": "synthesize_speech",
            "description": "Synthesize plain text into an MP3 audio file using free Microsoft Edge Neural TTS, with optional sentence-aligned SRT, VTT, and cues.json subtitle files.",
            "inputSchema": {
                "type": "object",
                "required": ["text", "output_path"],
                "properties": {
                    "text": {
                        "type": "string",
                        "description": "Plain text to synthesize into speech."
                    },
                    "output_path": {
                        "type": "string",
                        "description": "Destination file path for the generated MP3 audio (parent directories are created automatically)."
                    },
                    "voice": {
                        "type": "string",
                        "default": "en-US-AndrewMultilingualNeural",
                        "description": "Edge Neural voice shortName (e.g. 'zh-CN-XiaoxiaoNeural', 'zh-CN-YunxiNeural', 'en-US-AndrewMultilingualNeural', 'ja-JP-NanamiNeural'). Call `list_voices` to browse all voices."
                    },
                    "rate": {
                        "type": "string",
                        "default": "+0%",
                        "description": "Speaking rate adjustment, e.g. '+0%', '+15%', '-10%'."
                    },
                    "pitch": {
                        "type": "string",
                        "default": "+0Hz",
                        "description": "Voice pitch adjustment, e.g. '+0Hz', '+5Hz', '-5Hz'."
                    },
                    "volume": {
                        "type": "string",
                        "default": "+0%",
                        "description": "Volume adjustment, e.g. '+0%', '+10%', '-10%'."
                    },
                    "subtitle_formats": {
                        "type": "array",
                        "items": {
                            "type": "string",
                            "enum": ["srt", "vtt", "cues_json"]
                        },
                        "description": "Optional subtitle/alignment formats to write alongside the MP3 file."
                    },
                    "title": {
                        "type": "string",
                        "description": "Optional title stored in cues.json manifest (defaults to output_path file stem)."
                    }
                }
            },
            "annotations": {
                "readOnlyHint": false,
                "destructiveHint": false,
                "openWorldHint": true
            }
        }),
        json!({
            "name": "synthesize_markdown",
            "description": "Batch-synthesize a Markdown document or multi-speaker script into a combined MP3 plus SRT, VTT, and cues.json files. Supports per-block voice switching (`<!-- voice: zh-CN-YunxiNeural -->` or `[voice: en-US-AvaMultilingualNeural]`), silence insertion (`<!-- pause: 600ms -->` or `[pause: 1.5s]`), automatic long-text chunking, and incremental SHA-256 block caching.",
            "inputSchema": {
                "type": "object",
                "required": ["output_dir"],
                "properties": {
                    "markdown": {
                        "type": "string",
                        "description": "Inline Markdown/script content. Provide either `markdown` or `input_path`."
                    },
                    "input_path": {
                        "type": "string",
                        "description": "Path to a local Markdown or text file. Provide either `markdown` or `input_path`."
                    },
                    "output_dir": {
                        "type": "string",
                        "description": "Directory where the MP3 and subtitle files will be written (created if missing)."
                    },
                    "base_name": {
                        "type": "string",
                        "description": "Output filename stem without extension (defaults to input_path stem or 'audio')."
                    },
                    "title": {
                        "type": "string",
                        "description": "Document title stored in cues.json (defaults to base_name)."
                    },
                    "default_voice": {
                        "type": "string",
                        "default": "en-US-AndrewMultilingualNeural",
                        "description": "Default Edge Neural voice for blocks without an inline voice directive."
                    },
                    "default_rate": {
                        "type": "string",
                        "default": "+0%",
                        "description": "Default speaking rate, e.g. '+0%', '+10%', '-10%'."
                    },
                    "default_pitch": {
                        "type": "string",
                        "default": "+0Hz",
                        "description": "Default voice pitch, e.g. '+0Hz', '+5Hz', '-5Hz'."
                    },
                    "subtitle_formats": {
                        "type": "array",
                        "items": {
                            "type": "string",
                            "enum": ["srt", "vtt", "cues_json"]
                        },
                        "default": ["srt", "vtt", "cues_json"],
                        "description": "Subtitle/alignment files to generate alongside the MP3 (defaults to all three)."
                    }
                }
            },
            "annotations": {
                "readOnlyHint": false,
                "destructiveHint": false,
                "openWorldHint": true
            }
        }),
        json!({
            "name": "parse_markdown_script",
            "description": "Dry-run parser that splits Markdown (inline or file) into speech blocks with resolved voices and SHA-256 content hashes, without making any network calls.",
            "inputSchema": {
                "type": "object",
                "properties": {
                    "markdown": {
                        "type": "string",
                        "description": "Inline Markdown/script content. Provide either `markdown` or `input_path`."
                    },
                    "input_path": {
                        "type": "string",
                        "description": "Path to a local Markdown or text file. Provide either `markdown` or `input_path`."
                    },
                    "default_voice": {
                        "type": "string",
                        "default": "en-US-AndrewMultilingualNeural",
                        "description": "Default voice applied to blocks without an inline voice directive."
                    },
                    "default_rate": {
                        "type": "string",
                        "default": "+0%",
                        "description": "Default speaking rate."
                    },
                    "default_pitch": {
                        "type": "string",
                        "default": "+0Hz",
                        "description": "Default pitch."
                    }
                }
            },
            "annotations": {
                "readOnlyHint": true,
                "idempotentHint": true,
                "openWorldHint": false
            }
        }),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_sibling_subtitle_paths() {
        let mp3 = Path::new("/tmp/out/episode-01.mp3");
        assert_eq!(sibling_path(mp3, "srt"), PathBuf::from("/tmp/out/episode-01.srt"));
        assert_eq!(sibling_path(mp3, "vtt"), PathBuf::from("/tmp/out/episode-01.vtt"));
        assert_eq!(
            sibling_path(mp3, "cues.json"),
            PathBuf::from("/tmp/out/episode-01.cues.json")
        );
    }

    #[test]
    fn sanitizes_base_name() {
        assert_eq!(sanitize_base_name("my episode / 01"), "my-episode---01");
        assert_eq!(sanitize_base_name("..."), "audio");
        assert_eq!(sanitize_base_name("demo_v2"), "demo_v2");
    }

    #[tokio::test]
    async fn rejects_conflicting_markdown_sources() {
        let state = ToolState::new();
        let err = state
            .call_tool(
                "parse_markdown_script",
                json!({ "markdown": "hi", "input_path": "/tmp/a.md" }),
            )
            .await
            .unwrap_err();
        assert!(matches!(err, ToolError::InvalidArgs(_)));

        let err2 = state
            .call_tool("parse_markdown_script", json!({}))
            .await
            .unwrap_err();
        assert!(matches!(err2, ToolError::InvalidArgs(_)));
    }

    #[tokio::test]
    async fn list_voices_filters_by_locale_gender_search_and_limit() {
        let state = ToolState::new();
        {
            let mut guard = state.voices_cache.lock().await;
            *guard = Some(vec![
                VoiceInfo {
                    name: "Microsoft Server Speech Text to Speech Voice (en-US, AndrewMultilingualNeural)".into(),
                    short_name: "en-US-AndrewMultilingualNeural".into(),
                    gender: "Male".into(),
                    locale: "en-US".into(),
                    friendly_name: "Microsoft AndrewMultilingual Online".into(),
                    suggested_codec: "audio-24khz-48kbitrate-mono-mp3".into(),
                    status: "GA".into(),
                },
                VoiceInfo {
                    name: "Microsoft Server Speech Text to Speech Voice (zh-CN, XiaoxiaoNeural)".into(),
                    short_name: "zh-CN-XiaoxiaoNeural".into(),
                    gender: "Female".into(),
                    locale: "zh-CN".into(),
                    friendly_name: "Microsoft Xiaoxiao Online".into(),
                    suggested_codec: "audio-24khz-48kbitrate-mono-mp3".into(),
                    status: "GA".into(),
                },
                VoiceInfo {
                    name: "Microsoft Server Speech Text to Speech Voice (zh-CN, YunxiNeural)".into(),
                    short_name: "zh-CN-YunxiNeural".into(),
                    gender: "Male".into(),
                    locale: "zh-CN".into(),
                    friendly_name: "Microsoft Yunxi Online".into(),
                    suggested_codec: "audio-24khz-48kbitrate-mono-mp3".into(),
                    status: "GA".into(),
                },
            ]);
        }

        let res = state
            .call_tool(
                "list_voices",
                json!({ "locale": "zh", "gender": "Female", "search": "xiao", "limit": 5 }),
            )
            .await
            .expect("list_voices should succeed from cache");
        assert_eq!(res["totalCatalog"], 3);
        assert_eq!(res["totalMatched"], 1);
        assert_eq!(res["voices"][0]["shortName"], "zh-CN-XiaoxiaoNeural");
    }

    #[tokio::test]
    async fn synthesize_speech_rejects_empty_text() {
        let state = ToolState::new();
        let err = state
            .call_tool(
                "synthesize_speech",
                json!({ "text": "   ", "output_path": "/tmp/empty.mp3" }),
            )
            .await
            .unwrap_err();
        assert!(matches!(err, ToolError::InvalidArgs(_)));
    }

    #[tokio::test]
    async fn synthesize_markdown_uses_block_cache_and_writes_all_outputs() {
        let state = ToolState::new();
        let md = "Cached MCP paragraph.";
        let options = ParseOptions {
            default_voice: DEFAULT_VOICE.to_string(),
            default_rate: DEFAULT_RATE.to_string(),
            default_pitch: DEFAULT_PITCH.to_string(),
        };
        let blocks = parse_markdown_blocks(md, &options);
        assert_eq!(blocks.len(), 1);

        {
            let mut guard = state.block_cache.lock().await;
            guard.insert(
                blocks[0].content_hash.clone(),
                CachedBlockAudio {
                    audio_mp3: vec![0xFF, 0xF3, 0x64, 0xC4],
                    boundaries: Vec::new(),
                    duration_secs: 1.25,
                },
            );
        }

        let out_dir = std::env::temp_dir().join(format!(
            "voxfoundry-mcp-test-{}",
            new_entry_id()
        ));
        let res = state
            .call_tool(
                "synthesize_markdown",
                json!({
                    "markdown": md,
                    "output_dir": out_dir.display().to_string(),
                    "base_name": "cached_ep",
                    "subtitle_formats": ["srt", "vtt", "cues_json"]
                }),
            )
            .await
            .expect("cached synthesize_markdown should succeed offline");

        assert_eq!(res["cacheHits"], 1);
        assert_eq!(res["synthesizedCount"], 0);
        assert!(out_dir.join("cached_ep.mp3").is_file());
        assert!(out_dir.join("cached_ep.srt").is_file());
        assert!(out_dir.join("cached_ep.vtt").is_file());
        assert!(out_dir.join("cached_ep.cues.json").is_file());

        let _ = std::fs::remove_dir_all(&out_dir);
    }
}
