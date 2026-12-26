mod audio_cache;
mod cloud_tts;
mod local_voice;
mod quick_read;
mod s3_storage;
mod scenarios;

use std::collections::HashMap;
use std::path::PathBuf;
#[cfg(desktop)]
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
#[cfg(desktop)]
use std::time::{Duration, Instant};

use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use serde::{Deserialize, Serialize};
use tauri::{Emitter, Manager, State};
use tauri_plugin_opener::OpenerExt;
#[cfg(desktop)]
use tokio::io::AsyncWriteExt;
#[cfg(desktop)]
use tokio::process::Command;
use tokio::sync::Mutex;
use tts_core::{
    cloud::{
        cloud_voices_for_config, is_cloud_voice, synthesize_cloud_request, test_cloud_provider,
        CloudProvider, CloudProviderTestResult, CloudTtsConfig,
    },
    edge::{EdgeTtsClient, SynthesizeRequest, VoiceInfo},
    engine::{is_local_voice, LocalTtsClient, LocalVoiceProfile},
    mcp_history::{
        clear_history as clear_shared_mcp_history,
        default_history_path as default_shared_mcp_history_path,
        delete_history_entry as delete_shared_mcp_history_entry,
        load_history as load_shared_mcp_history, McpHistoryEntry,
    },
    parser::{parse_markdown_blocks, DocumentBlock, ParseOptions},
    pronunciation::{
        apply_pronunciation_rules, compute_rules_fingerprint, PronunciationRule,
    },
    synthesize_markdown_document_with_cloud, CachedBlockAudio,
    DocumentSynthesisSummary,
};

struct AppState {
    client: EdgeTtsClient,
    cache: Arc<Mutex<HashMap<String, CachedBlockAudio>>>,
    preview_cache: Arc<Mutex<HashMap<String, String>>>,
    batch_cancel: Arc<AtomicBool>,
    local_voice: local_voice::LocalVoiceState,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct BatchDocProgressPayload {
    doc_id: String,
    completed_blocks: usize,
    total_blocks: usize,
    cache_hits: usize,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct SynthesizeDocumentResponse {
    audio_base64: String,
    summary: DocumentSynthesisSummary,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SynthesizeDocumentInput {
    #[serde(default)]
    doc_id: Option<String>,
    title: String,
    markdown: String,
    default_voice: String,
    default_rate: String,
    default_pitch: String,
    #[serde(default)]
    force_refresh: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LoadDocAudioCacheInput {
    markdown: String,
    default_voice: String,
    default_rate: String,
    default_pitch: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportBundleInput {
    directory: String,
    base_name: String,
    audio_base64: String,
    srt: String,
    vtt: String,
    cues_json: String,
    player_js: String,
    index_html: String,
    standalone_html: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DroppedTextFile {
    title: String,
    content: String,
    path: String,
}

#[tauri::command]
async fn read_dropped_text_files(paths: Vec<String>) -> Result<Vec<DroppedTextFile>, String> {
    const MAX_BYTES: u64 = 5 * 1024 * 1024;
    let mut results = Vec::new();

    for raw_path in paths {
        let path = PathBuf::from(&raw_path);
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();

        if !matches!(
            ext.as_str(),
            "md" | "markdown" | "txt" | "mdx" | "rst" | "srt" | "vtt" | ""
        ) {
            continue;
        }

        let meta = match tokio::fs::metadata(&path).await {
            Ok(m) if m.is_file() && m.len() <= MAX_BYTES => m,
            _ => continue,
        };
        let _ = meta;

        let content = tokio::fs::read_to_string(&path)
            .await
            .map_err(|e| format!("Failed to read {}: {e}", path.display()))?;

        let title = path
            .file_stem()
            .and_then(|s| s.to_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Imported Script".to_string());

        results.push(DroppedTextFile {
            title,
            content,
            path: raw_path,
        });
    }

    Ok(results)
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
async fn list_voices(state: State<'_, AppState>) -> Result<Vec<VoiceInfo>, String> {
    state
        .client
        .list_voices()
        .await
        .map_err(|e| e.to_string())
}

fn pronunciation_rules_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    use tauri::Manager;
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join("pronunciation-rules.json"))
}

fn load_pronunciation_rules(app: &tauri::AppHandle) -> Vec<PronunciationRule> {
    let Ok(path) = pronunciation_rules_path(app) else {
        return Vec::new();
    };
    let Ok(raw) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

#[tauri::command]
async fn get_pronunciation_rules(app: tauri::AppHandle) -> Vec<PronunciationRule> {
    tauri::async_runtime::spawn_blocking(move || load_pronunciation_rules(&app))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn save_pronunciation_rules(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    rules: Vec<PronunciationRule>,
) -> Result<Vec<PronunciationRule>, String> {
    let path = pronunciation_rules_path(&app)?;
    let raw = serde_json::to_string_pretty(&rules)
        .map_err(|e| format!("Failed to serialize pronunciation rules: {e}"))?;
    std::fs::write(path, raw).map_err(|e| format!("Failed to save pronunciation rules: {e}"))?;
    // Clear in-memory block & preview caches so updated rules take effect immediately.
    state.cache.lock().await.clear();
    state.preview_cache.lock().await.clear();
    Ok(rules)
}

#[tauri::command]
async fn get_cloud_tts_config(app: tauri::AppHandle) -> CloudTtsConfig {
    tauri::async_runtime::spawn_blocking(move || cloud_tts::load_config(&app))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn save_cloud_tts_config(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    config: CloudTtsConfig,
) -> Result<CloudTtsConfig, String> {
    let to_save = config.clone();
    let app_clone = app.clone();
    tauri::async_runtime::spawn_blocking(move || cloud_tts::save_config(&app_clone, &to_save))
        .await
        .map_err(|e| format!("Task join error: {e}"))??;
    state.cache.lock().await.clear();
    state.preview_cache.lock().await.clear();
    Ok(config)
}

#[tauri::command]
async fn list_cloud_voices(app: tauri::AppHandle) -> Vec<VoiceInfo> {
    tauri::async_runtime::spawn_blocking(move || {
        let cfg = cloud_tts::load_config(&app);
        cloud_voices_for_config(&cfg)
    })
    .await
    .unwrap_or_default()
}

#[tauri::command]
async fn test_cloud_tts_provider(
    provider: String,
    config: CloudTtsConfig,
) -> Result<CloudProviderTestResult, String> {
    let parsed = CloudProvider::from_id(&provider)
        .ok_or_else(|| format!("Unknown cloud TTS provider: {provider}"))?;
    Ok(test_cloud_provider(&config, parsed).await)
}

#[tauri::command]
async fn get_s3_storage_config(app: tauri::AppHandle) -> s3_storage::S3StorageConfig {
    tauri::async_runtime::spawn_blocking(move || s3_storage::load_config(&app))
        .await
        .unwrap_or_default()
}

#[tauri::command]
async fn save_s3_storage_config(
    app: tauri::AppHandle,
    config: s3_storage::S3StorageConfig,
) -> Result<s3_storage::S3StorageConfig, String> {
    let to_save = config.clone();
    let app_clone = app.clone();
    tauri::async_runtime::spawn_blocking(move || s3_storage::save_config(&app_clone, &to_save))
        .await
        .map_err(|e| format!("Task join error: {e}"))??;
    Ok(config)
}

#[tauri::command]
async fn test_s3_storage_connection(
    config: s3_storage::S3StorageConfig,
) -> s3_storage::S3TestResult {
    s3_storage::test_connection(&config).await
}

#[tauri::command]
async fn upload_web_bundle_to_s3(
    app: tauri::AppHandle,
    input: s3_storage::S3UploadBundleInput,
) -> Result<s3_storage::S3UploadBundleResult, String> {
    let config = tauri::async_runtime::spawn_blocking(move || s3_storage::load_config(&app))
        .await
        .map_err(|e| format!("Task join error: {e}"))?;
    if !config.enabled {
        return Err("Cloudflare R2 / S3 upload is disabled in Settings.".to_string());
    }
    s3_storage::upload_web_bundle(&config, &input).await
}

#[tauri::command]
async fn get_scenarios_dir(
    app: tauri::AppHandle,
    kind: Option<String>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = scenarios::scenarios_root_dir(&app)?;
        let dir = match kind.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            Some(k) => root.join(scenarios::sanitize_segment(k)),
            None => root,
        };
        std::fs::create_dir_all(&dir)
            .map_err(|e| format!("Failed to create scenarios directory: {e}"))?;
        Ok(dir.display().to_string())
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn list_scenario_projects(
    app: tauri::AppHandle,
    kind: Option<String>,
) -> Result<Vec<scenarios::ScenarioProjectSummary>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = scenarios::scenarios_root_dir(&app)?;
        scenarios::list_projects_in_dir(&root, kind.as_deref())
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn get_scenario_project(
    app: tauri::AppHandle,
    kind: String,
    id: String,
) -> Result<Option<scenarios::ScenarioProject>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = scenarios::scenarios_root_dir(&app)?;
        scenarios::get_project_in_dir(&root, &kind, &id)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn save_scenario_project(
    app: tauri::AppHandle,
    project: scenarios::ScenarioProject,
) -> Result<scenarios::ScenarioProject, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = scenarios::scenarios_root_dir(&app)?;
        scenarios::save_project_in_dir(&root, project)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn delete_scenario_project(
    app: tauri::AppHandle,
    kind: String,
    id: String,
) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let root = scenarios::scenarios_root_dir(&app)?;
        scenarios::delete_project_in_dir(&root, &kind, &id)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn compile_scenario_project(
    project: scenarios::ScenarioProject,
    default_voice: String,
    default_rate: String,
    default_pitch: String,
) -> Result<scenarios::CompiledScenarioResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        scenarios::compile_project(&project, &default_voice, &default_rate, &default_pitch)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))
}

#[tauri::command]
async fn export_dialogue_mp4(
    app: tauri::AppHandle,
    input: scenarios::ExportDialogueMp4Input,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let base_dir = input
            .default_export_dir
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(PathBuf::from)
            .or_else(|| app.path().download_dir().ok())
            .or_else(|| app.path().app_data_dir().ok())
            .ok_or_else(|| "Could not determine export folder.".to_string())?;
        let safe_name = scenarios::sanitize_segment(
            input
                .file_name
                .strip_suffix(".mp4")
                .unwrap_or(&input.file_name),
        );
        let output_path = base_dir.join(format!("{safe_name}.mp4"));
        scenarios::export_dialogue_mp4_to_path(&output_path, &input.frames, &input.audio_base64)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn preview_voice(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    voice: String,
    sample_text: String,
) -> Result<String, String> {
    let rules = load_pronunciation_rules(&app);
    let spoken_sample = apply_pronunciation_rules(&sample_text, &rules);
    let cache_key = format!("{voice}|{spoken_sample}");
    {
        let guard = state.preview_cache.lock().await;
        if let Some(cached) = guard.get(&cache_key) {
            return Ok(cached.clone());
        }
    }

    let req = SynthesizeRequest {
        text: spoken_sample,
        voice: voice.clone(),
        rate: "+0%".to_string(),
        pitch: "+0Hz".to_string(),
        volume: "+0%".to_string(),
    };
    let output = if is_local_voice(&voice) {
        let _local_guard = local_voice::ActiveLocalRequestGuard::acquire(&state.local_voice);
        let ctx = local_voice::build_local_synthesis_context(&app, &state.local_voice).await?;
        LocalTtsClient::new()
            .synthesize(&ctx, &req)
            .await
            .map_err(|e| e.to_string())?
    } else if is_cloud_voice(&voice) {
        let cfg = cloud_tts::load_config(&app);
        synthesize_cloud_request(&cfg, &req)
            .await
            .map_err(|e| e.to_string())?
    } else {
        state
            .client
            .synthesize(&req)
            .await
            .map_err(|e| e.to_string())?
    };
    let b64 = BASE64.encode(&output.audio_mp3);

    {
        let mut guard = state.preview_cache.lock().await;
        guard.insert(cache_key, b64.clone());
    }

    Ok(b64)
}

#[tauri::command]
fn parse_document(
    markdown: String,
    default_voice: String,
    default_rate: String,
    default_pitch: String,
) -> Vec<DocumentBlock> {
    parse_markdown_blocks(
        &markdown,
        &ParseOptions {
            default_voice,
            default_rate,
            default_pitch,
        },
    )
}

#[tauri::command]
async fn synthesize_document(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    input: SynthesizeDocumentInput,
) -> Result<SynthesizeDocumentResponse, String> {
    let rules = load_pronunciation_rules(&app);
    let rules_fp = compute_rules_fingerprint(&rules);
    let pitch_with_rules = if rules_fp.is_empty() {
        input.default_pitch.clone()
    } else {
        format!("{}#r:{rules_fp}", input.default_pitch)
    };
    let content_hash = audio_cache::compute_content_hash(
        &input.markdown,
        &input.default_voice,
        &input.default_rate,
        &pitch_with_rules,
    );

    if !input.force_refresh {
        if let Some(cached) = audio_cache::load_by_hash(&app, &content_hash) {
            return Ok(SynthesizeDocumentResponse {
                audio_base64: BASE64.encode(&cached.audio_mp3),
                summary: cached.summary,
            });
        }
    }

    let options = ParseOptions {
        default_voice: input.default_voice,
        default_rate: input.default_rate,
        default_pitch: input.default_pitch,
    };

    let parsed_blocks = parse_markdown_blocks(&input.markdown, &options);
    let uses_local = parsed_blocks.iter().any(|b| is_local_voice(&b.voice));
    let uses_cloud = parsed_blocks.iter().any(|b| is_cloud_voice(&b.voice));
    let _local_guard = uses_local
        .then(|| local_voice::ActiveLocalRequestGuard::acquire(&state.local_voice));
    let local_ctx = if uses_local {
        Some(local_voice::build_local_synthesis_context(&app, &state.local_voice).await?)
    } else {
        None
    };
    let cloud_cfg = uses_cloud.then(|| cloud_tts::load_config(&app));

    let mut cache_guard = state.cache.lock().await;
    if input.force_refresh {
        for blk in &parsed_blocks {
            cache_guard.remove(&blk.content_hash);
        }
    }
    let result = synthesize_markdown_document_with_cloud(
        &state.client,
        local_ctx.as_ref(),
        cloud_cfg.as_ref(),
        &rules,
        &input.title,
        &input.markdown,
        &options,
        &mut cache_guard,
        None,
        |_| {},
    )
    .await
    .map_err(|e| e.to_string())?;
    drop(cache_guard);

    audio_cache::save_by_hash(
        &app,
        input.doc_id.as_deref(),
        &content_hash,
        &result.audio_mp3,
        &result.summary,
    );

    Ok(SynthesizeDocumentResponse {
        audio_base64: BASE64.encode(&result.audio_mp3),
        summary: result.summary,
    })
}

#[tauri::command]
fn start_batch_synthesis(state: State<'_, AppState>) {
    state.batch_cancel.store(false, Ordering::SeqCst);
}

#[tauri::command]
fn cancel_batch_synthesis(state: State<'_, AppState>) {
    state.batch_cancel.store(true, Ordering::SeqCst);
}

#[tauri::command]
async fn synthesize_batch_document(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    input: SynthesizeDocumentInput,
) -> Result<SynthesizeDocumentResponse, String> {
    if state.batch_cancel.load(Ordering::Relaxed) {
        return Err("BATCH_CANCELLED".to_string());
    }

    let rules = load_pronunciation_rules(&app);
    let rules_fp = compute_rules_fingerprint(&rules);
    let pitch_with_rules = if rules_fp.is_empty() {
        input.default_pitch.clone()
    } else {
        format!("{}#r:{rules_fp}", input.default_pitch)
    };
    let doc_id_for_event = input.doc_id.clone().unwrap_or_else(|| input.title.clone());
    let content_hash = audio_cache::compute_content_hash(
        &input.markdown,
        &input.default_voice,
        &input.default_rate,
        &pitch_with_rules,
    );

    if let Some(cached) = audio_cache::load_by_hash(&app, &content_hash) {
        let total = cached.summary.blocks.len().max(1);
        let _ = app.emit(
            "batch-doc-progress",
            BatchDocProgressPayload {
                doc_id: doc_id_for_event,
                completed_blocks: total,
                total_blocks: total,
                cache_hits: total,
            },
        );
        return Ok(SynthesizeDocumentResponse {
            audio_base64: BASE64.encode(&cached.audio_mp3),
            summary: cached.summary,
        });
    }

    let options = ParseOptions {
        default_voice: input.default_voice,
        default_rate: input.default_rate,
        default_pitch: input.default_pitch,
    };

    let parsed_blocks = parse_markdown_blocks(&input.markdown, &options);
    let uses_local = parsed_blocks.iter().any(|b| is_local_voice(&b.voice));
    let uses_cloud = parsed_blocks.iter().any(|b| is_cloud_voice(&b.voice));
    let _local_guard = uses_local
        .then(|| local_voice::ActiveLocalRequestGuard::acquire(&state.local_voice));
    let local_ctx = if uses_local {
        Some(local_voice::build_local_synthesis_context(&app, &state.local_voice).await?)
    } else {
        None
    };
    let cloud_cfg = uses_cloud.then(|| cloud_tts::load_config(&app));

    let mut cache_guard = state.cache.lock().await;
    let emit_app = app.clone();
    let emit_doc_id = doc_id_for_event.clone();
    let result = synthesize_markdown_document_with_cloud(
        &state.client,
        local_ctx.as_ref(),
        cloud_cfg.as_ref(),
        &rules,
        &input.title,
        &input.markdown,
        &options,
        &mut cache_guard,
        Some(state.batch_cancel.as_ref()),
        |progress| {
            let _ = emit_app.emit(
                "batch-doc-progress",
                BatchDocProgressPayload {
                    doc_id: emit_doc_id.clone(),
                    completed_blocks: progress.completed_blocks,
                    total_blocks: progress.total_blocks,
                    cache_hits: progress.cache_hits,
                },
            );
        },
    )
    .await
    .map_err(|e| match e {
        tts_core::error::TtsError::Cancelled => "BATCH_CANCELLED".to_string(),
        other => other.to_string(),
    })?;
    drop(cache_guard);

    audio_cache::save_by_hash(
        &app,
        input.doc_id.as_deref(),
        &content_hash,
        &result.audio_mp3,
        &result.summary,
    );

    Ok(SynthesizeDocumentResponse {
        audio_base64: BASE64.encode(&result.audio_mp3),
        summary: result.summary,
    })
}

#[tauri::command]
async fn load_doc_audio_cache(
    app: tauri::AppHandle,
    input: LoadDocAudioCacheInput,
) -> Option<SynthesizeDocumentResponse> {
    tauri::async_runtime::spawn_blocking(move || {
        let rules = load_pronunciation_rules(&app);
        let rules_fp = compute_rules_fingerprint(&rules);
        let pitch_with_rules = if rules_fp.is_empty() {
            input.default_pitch.clone()
        } else {
            format!("{}#r:{rules_fp}", input.default_pitch)
        };
        let content_hash = audio_cache::compute_content_hash(
            &input.markdown,
            &input.default_voice,
            &input.default_rate,
            &pitch_with_rules,
        );
        let cached = audio_cache::load_by_hash(&app, &content_hash)?;
        Some(SynthesizeDocumentResponse {
            audio_base64: BASE64.encode(&cached.audio_mp3),
            summary: cached.summary,
        })
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
async fn delete_doc_audio_cache(app: tauri::AppHandle, doc_id: String) {
    let _ = tauri::async_runtime::spawn_blocking(move || {
        audio_cache::delete_by_doc_id(&app, &doc_id);
    })
    .await;
}

#[tauri::command]
async fn get_audio_cache_stats(app: tauri::AppHandle) -> Result<audio_cache::AudioCacheStats, String> {
    tauri::async_runtime::spawn_blocking(move || audio_cache::get_stats(&app))
        .await
        .map_err(|e| format!("Task join error: {e}"))
}

#[tauri::command]
async fn update_audio_cache_settings(
    app: tauri::AppHandle,
    settings: audio_cache::AudioCacheSettings,
) -> Result<audio_cache::AudioCacheStats, String> {
    tauri::async_runtime::spawn_blocking(move || {
        audio_cache::save_settings(&app, &settings);
        audio_cache::enforce_size_limit(&app, &settings);
        audio_cache::get_stats(&app)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))
}

#[tauri::command]
async fn clear_audio_cache(app: tauri::AppHandle) -> Result<audio_cache::AudioCacheStats, String> {
    tauri::async_runtime::spawn_blocking(move || {
        audio_cache::clear_cache(&app);
        audio_cache::get_stats(&app)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportFileInput {
    directory: String,
    file_name: String,
    #[serde(default)]
    content_text: Option<String>,
    #[serde(default)]
    content_base64: Option<String>,
}

async fn write_export_file(input: &ExportFileInput) -> Result<PathBuf, String> {
    let trimmed_dir = input.directory.trim();
    if trimmed_dir.is_empty() {
        return Err("Export directory is empty".to_string());
    }

    let safe_name = std::path::Path::new(input.file_name.trim())
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|n| !n.is_empty() && *n != "." && *n != "..")
        .ok_or_else(|| "Invalid export file name".to_string())?;

    let dir = PathBuf::from(trimmed_dir);
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| format!("Failed to create export directory {}: {e}", dir.display()))?;

    let file_path = dir.join(safe_name);
    if let Some(b64) = &input.content_base64 {
        let bytes = BASE64
            .decode(b64)
            .map_err(|e| format!("Failed to decode base64 export payload: {e}"))?;
        tokio::fs::write(&file_path, bytes)
            .await
            .map_err(|e| format!("Failed to write {}: {e}", file_path.display()))?;
    } else if let Some(text) = &input.content_text {
        tokio::fs::write(&file_path, text.as_bytes())
            .await
            .map_err(|e| format!("Failed to write {}: {e}", file_path.display()))?;
    } else {
        return Err("Export payload is empty".to_string());
    }

    Ok(file_path)
}

#[tauri::command]
async fn export_file(input: ExportFileInput) -> Result<String, String> {
    let path = write_export_file(&input).await?;
    Ok(path.display().to_string())
}

#[tauri::command]
async fn export_bundle(input: ExportBundleInput) -> Result<Vec<String>, String> {
    let dir = PathBuf::from(&input.directory);
    tokio::fs::create_dir_all(&dir)
        .await
        .map_err(|e| e.to_string())?;

    let mp3_bytes = BASE64
        .decode(&input.audio_base64)
        .map_err(|e| e.to_string())?;

    let mp3_path = dir.join(format!("{}.mp3", input.base_name));
    let srt_path = dir.join(format!("{}.srt", input.base_name));
    let vtt_path = dir.join(format!("{}.vtt", input.base_name));
    let cues_path = dir.join(format!("{}.cues.json", input.base_name));
    let player_js_path = dir.join("voxfoundry-player.js");
    let index_html_path = dir.join("index.html");
    let standalone_html_path = dir.join(format!("{}.standalone.html", input.base_name));

    tokio::fs::write(&mp3_path, mp3_bytes)
        .await
        .map_err(|e| e.to_string())?;
    tokio::fs::write(&srt_path, input.srt)
        .await
        .map_err(|e| e.to_string())?;
    tokio::fs::write(&vtt_path, input.vtt)
        .await
        .map_err(|e| e.to_string())?;
    tokio::fs::write(&cues_path, input.cues_json)
        .await
        .map_err(|e| e.to_string())?;
    tokio::fs::write(&player_js_path, input.player_js)
        .await
        .map_err(|e| e.to_string())?;
    tokio::fs::write(&index_html_path, input.index_html)
        .await
        .map_err(|e| e.to_string())?;
    tokio::fs::write(&standalone_html_path, input.standalone_html)
        .await
        .map_err(|e| e.to_string())?;

    Ok(vec![
        mp3_path.display().to_string(),
        cues_path.display().to_string(),
        player_js_path.display().to_string(),
        index_html_path.display().to_string(),
        standalone_html_path.display().to_string(),
        srt_path.display().to_string(),
        vtt_path.display().to_string(),
    ])
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct McpToolSummary {
    name: &'static str,
    description: &'static str,
}

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct McpClientStatus {
    id: &'static str,
    name: &'static str,
    config_path: String,
    detected: bool,
    configured: bool,
    configured_command: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct McpServerInfo {
    binary_path: String,
    binary_exists: bool,
    version: String,
    tools: Vec<McpToolSummary>,
    clients: Vec<McpClientStatus>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct McpTestResult {
    ok: bool,
    protocol_version: Option<String>,
    server_name: Option<String>,
    server_version: Option<String>,
    tool_count: usize,
    latency_ms: u64,
    error: Option<String>,
}

fn mcp_binary_name() -> &'static str {
    if cfg!(windows) {
        "edge-tts-mcp.exe"
    } else {
        "edge-tts-mcp"
    }
}

#[cfg(target_os = "linux")]
fn materialize_appimage_sidecar(bundled_path: &PathBuf) -> PathBuf {
    let is_appimage = std::env::var_os("APPIMAGE").is_some()
        || bundled_path
            .to_str()
            .map(|s| s.starts_with("/tmp/.mount_"))
            .unwrap_or(false);
    if !is_appimage {
        return bundled_path.clone();
    }
    let Some(home) = user_home_dir() else {
        return bundled_path.clone();
    };
    let dest_dir = home
        .join(".local")
        .join("share")
        .join("text-to-voice-studio")
        .join("bin");
    let dest = dest_dir.join(mcp_binary_name());
    if std::fs::create_dir_all(&dest_dir).is_ok() && std::fs::copy(bundled_path, &dest).is_ok() {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&dest, std::fs::Permissions::from_mode(0o755));
        return dest;
    }
    bundled_path.clone()
}

fn locate_mcp_binary() -> (PathBuf, bool) {
    let bin_name = mcp_binary_name();
    let mut candidates: Vec<PathBuf> = Vec::new();

    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            // 1. Bundled Tauri sidecar next to the app executable (highest priority)
            let bundled = dir.join(bin_name);
            if bundled.is_file() {
                #[cfg(target_os = "linux")]
                let bundled = materialize_appimage_sidecar(&bundled);
                return (bundled, true);
            }
            candidates.push(bundled);

            // 2. Local Cargo workspace target/release & target/debug during development
            if let Some(target_dir) = dir.parent() {
                candidates.push(target_dir.join("release").join(bin_name));
                candidates.push(target_dir.join("debug").join(bin_name));
            }
        }
    }

    // Check workspace root target/release & target/debug in dev
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd.join("target").join("release").join(bin_name));
        candidates.push(cwd.join("target").join("debug").join(bin_name));
        if let Some(parent) = cwd.parent().and_then(|p| p.parent()) {
            candidates.push(parent.join("target").join("release").join(bin_name));
            candidates.push(parent.join("target").join("debug").join(bin_name));
        }
    }

    // Check PATH
    if let Some(path_var) = std::env::var_os("PATH") {
        for dir in std::env::split_paths(&path_var) {
            candidates.push(dir.join(bin_name));
        }
    }

    for candidate in &candidates {
        if candidate.is_file() {
            return (candidate.clone(), true);
        }
    }

    let fallback = candidates
        .into_iter()
        .next()
        .unwrap_or_else(|| PathBuf::from(bin_name));
    (fallback, false)
}

const MCP_SERVER_KEY: &str = "voxfoundry";

struct ClientTarget {
    id: &'static str,
    name: &'static str,
    config_path: PathBuf,
    detect_dir: PathBuf,
}

fn user_home_dir() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("USERPROFILE").map(PathBuf::from))
}

fn known_mcp_clients() -> Vec<ClientTarget> {
    let Some(home) = user_home_dir() else {
        return Vec::new();
    };

    // Antigravity: prefer ~/.gemini/config/mcp_config.json if ~/.gemini/config exists
    let gemini_config_dir = home.join(".gemini").join("config");
    let agy_path = if gemini_config_dir.exists() {
        gemini_config_dir.join("mcp_config.json")
    } else {
        home.join(".gemini").join("antigravity").join("mcp_config.json")
    };
    let agy_detect = home.join(".gemini");

    let cursor_dir = home.join(".cursor");
    let cursor_path = cursor_dir.join("mcp.json");

    let claude_desktop_dir = if cfg!(target_os = "macos") {
        home.join("Library").join("Application Support").join("Claude")
    } else if cfg!(windows) {
        std::env::var_os("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| home.join("AppData").join("Roaming"))
            .join("Claude")
    } else {
        home.join(".config").join("Claude")
    };
    let claude_desktop_path = claude_desktop_dir.join("claude_desktop_config.json");

    let claude_code_path = home.join(".claude.json");
    let claude_code_detect = home.join(".claude");

    vec![
        ClientTarget {
            id: "antigravity",
            name: "Antigravity",
            config_path: agy_path,
            detect_dir: agy_detect,
        },
        ClientTarget {
            id: "cursor",
            name: "Cursor",
            config_path: cursor_path,
            detect_dir: cursor_dir,
        },
        ClientTarget {
            id: "claude-desktop",
            name: "Claude Desktop",
            config_path: claude_desktop_path,
            detect_dir: claude_desktop_dir,
        },
        ClientTarget {
            id: "claude-code",
            name: "Claude Code",
            config_path: claude_code_path,
            detect_dir: claude_code_detect,
        },
    ]
}

fn inspect_client_status(target: &ClientTarget) -> McpClientStatus {
    let detected = target.config_path.is_file() || target.detect_dir.is_dir();
    let mut configured = false;
    let mut configured_command = None;

    if let Ok(raw) = std::fs::read_to_string(&target.config_path) {
        if let Ok(json) = serde_json::from_str::<serde_json::Value>(&raw) {
            if let Some(entry) = json.pointer(&format!("/mcpServers/{MCP_SERVER_KEY}")) {
                configured = true;
                configured_command = entry
                    .get("command")
                    .and_then(|v| v.as_str())
                    .map(String::from);
            }
        }
    }

    McpClientStatus {
        id: target.id,
        name: target.name,
        config_path: target.config_path.display().to_string(),
        detected,
        configured,
        configured_command,
    }
}

#[tauri::command]
async fn get_mcp_server_info() -> Result<McpServerInfo, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let (binary_path, binary_exists) = locate_mcp_binary();
        let clients = known_mcp_clients()
            .iter()
            .map(inspect_client_status)
            .collect();

        McpServerInfo {
            binary_path: binary_path.display().to_string(),
            binary_exists,
            version: env!("CARGO_PKG_VERSION").to_string(),
            tools: vec![
                McpToolSummary {
                    name: "list_voices",
                    description: "List and filter 300+ free Microsoft Edge Neural voices by locale, gender, or keyword.",
                },
                McpToolSummary {
                    name: "synthesize_speech",
                    description: "Synthesize plain text into an MP3 file with optional SRT, VTT, and cues.json subtitles.",
                },
                McpToolSummary {
                    name: "synthesize_markdown",
                    description: "Batch-synthesize Markdown or multi-speaker scripts with SHA-256 incremental caching.",
                },
                McpToolSummary {
                    name: "parse_markdown_script",
                    description: "Dry-run Markdown parser showing resolved speech blocks, voices, and hashes.",
                },
            ],
            clients,
        }
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))
}

#[tauri::command]
async fn install_mcp_client(
    client_id: String,
    binary_path: Option<String>,
) -> Result<McpClientStatus, String> {
    let target = known_mcp_clients()
        .into_iter()
        .find(|c| c.id == client_id)
        .ok_or_else(|| format!("Unknown MCP client: {client_id}"))?;

    let command_path = match binary_path.filter(|s| !s.trim().is_empty()) {
        Some(p) => p,
        None => locate_mcp_binary().0.display().to_string(),
    };

    if let Some(parent) = target.config_path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| format!("Failed to create {}: {e}", parent.display()))?;
    }

    let mut root: serde_json::Value = if target.config_path.is_file() {
        let raw = tokio::fs::read_to_string(&target.config_path)
            .await
            .map_err(|e| format!("Failed to read {}: {e}", target.config_path.display()))?;
        if raw.trim().is_empty() {
            serde_json::json!({})
        } else {
            serde_json::from_str(&raw).map_err(|e| {
                format!(
                    "Existing config {} is not valid JSON: {e}",
                    target.config_path.display()
                )
            })?
        }
    } else {
        serde_json::json!({})
    };

    let obj = root
        .as_object_mut()
        .ok_or_else(|| "MCP config root must be a JSON object".to_string())?;

    if !obj.contains_key("mcpServers") || !obj["mcpServers"].is_object() {
        obj.insert("mcpServers".to_string(), serde_json::json!({}));
    }

    if let Some(servers) = obj.get_mut("mcpServers").and_then(|v| v.as_object_mut()) {
        servers.insert(
            MCP_SERVER_KEY.to_string(),
            serde_json::json!({
                "command": command_path,
                "args": []
            }),
        );
    }

    let formatted = serde_json::to_string_pretty(&root)
        .map_err(|e| format!("Failed to serialize JSON: {e}"))?;
    tokio::fs::write(&target.config_path, format!("{formatted}\n"))
        .await
        .map_err(|e| format!("Failed to write {}: {e}", target.config_path.display()))?;

    Ok(inspect_client_status(&target))
}

#[tauri::command]
async fn uninstall_mcp_client(client_id: String) -> Result<McpClientStatus, String> {
    let target = known_mcp_clients()
        .into_iter()
        .find(|c| c.id == client_id)
        .ok_or_else(|| format!("Unknown MCP client: {client_id}"))?;

    if target.config_path.is_file() {
        let raw = tokio::fs::read_to_string(&target.config_path)
            .await
            .map_err(|e| format!("Failed to read {}: {e}", target.config_path.display()))?;
        if !raw.trim().is_empty() {
            let mut root: serde_json::Value = serde_json::from_str(&raw).map_err(|e| {
                format!(
                    "Existing config {} is not valid JSON: {e}",
                    target.config_path.display()
                )
            })?;
            if let Some(servers) = root
                .get_mut("mcpServers")
                .and_then(|v| v.as_object_mut())
            {
                servers.remove(MCP_SERVER_KEY);
                let formatted = serde_json::to_string_pretty(&root)
                    .map_err(|e| format!("Failed to serialize JSON: {e}"))?;
                tokio::fs::write(&target.config_path, format!("{formatted}\n"))
                    .await
                    .map_err(|e| format!("Failed to write {}: {e}", target.config_path.display()))?;
            }
        }
    }

    Ok(inspect_client_status(&target))
}

#[tauri::command]
async fn test_mcp_server(binary_path: Option<String>) -> McpTestResult {
    #[cfg(not(desktop))]
    {
        let _ = binary_path;
        return McpTestResult {
            ok: false,
            protocol_version: None,
            server_name: None,
            server_version: None,
            tool_count: 0,
            latency_ms: 0,
            error: Some("MCP server is only available on desktop platforms.".to_string()),
        };
    }

    #[cfg(desktop)]
    {
    let start = Instant::now();
    let path = match binary_path.filter(|s| !s.trim().is_empty()) {
        Some(p) => PathBuf::from(p),
        None => locate_mcp_binary().0,
    };

    if !path.is_file() {
        return McpTestResult {
            ok: false,
            protocol_version: None,
            server_name: None,
            server_version: None,
            tool_count: 0,
            latency_ms: start.elapsed().as_millis() as u64,
            error: Some(format!("Binary not found at {}", path.display())),
        };
    }

    let mut child = match Command::new(&path)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
    {
        Ok(c) => c,
        Err(e) => {
            return McpTestResult {
                ok: false,
                protocol_version: None,
                server_name: None,
                server_version: None,
                tool_count: 0,
                latency_ms: start.elapsed().as_millis() as u64,
                error: Some(format!("Failed to launch {}: {e}", path.display())),
            };
        }
    };

    let handshake = concat!(
        r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"voxfoundry-desktop","version":"0.1.0"}}}"#,
        "\n",
        r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#,
        "\n",
        r#"{"jsonrpc":"2.0","id":2,"method":"tools/list"}"#,
        "\n"
    );

    if let Some(mut stdin) = child.stdin.take() {
        let _ = stdin.write_all(handshake.as_bytes()).await;
        let _ = stdin.shutdown().await;
    }

    let output = match tokio::time::timeout(Duration::from_secs(5), child.wait_with_output()).await {
        Ok(Ok(out)) => out,
        Ok(Err(e)) => {
            return McpTestResult {
                ok: false,
                protocol_version: None,
                server_name: None,
                server_version: None,
                tool_count: 0,
                latency_ms: start.elapsed().as_millis() as u64,
                error: Some(format!("Process error: {e}")),
            };
        }
        Err(_) => {
            return McpTestResult {
                ok: false,
                protocol_version: None,
                server_name: None,
                server_version: None,
                tool_count: 0,
                latency_ms: start.elapsed().as_millis() as u64,
                error: Some("MCP handshake timed out after 5s".to_string()),
            };
        }
    };

    let stdout_str = String::from_utf8_lossy(&output.stdout);
    let mut protocol_version = None;
    let mut server_name = None;
    let mut server_version = None;
    let mut tool_count = 0usize;

    for line in stdout_str.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(trimmed) {
            if val.get("id").and_then(|v| v.as_i64()) == Some(1) {
                protocol_version = val
                    .pointer("/result/protocolVersion")
                    .and_then(|v| v.as_str())
                    .map(String::from);
                server_name = val
                    .pointer("/result/serverInfo/name")
                    .and_then(|v| v.as_str())
                    .map(String::from);
                server_version = val
                    .pointer("/result/serverInfo/version")
                    .and_then(|v| v.as_str())
                    .map(String::from);
            } else if val.get("id").and_then(|v| v.as_i64()) == Some(2) {
                tool_count = val
                    .pointer("/result/tools")
                    .and_then(|v| v.as_array())
                    .map(|a| a.len())
                    .unwrap_or(0);
            }
        }
    }

    let ok = protocol_version.is_some() && tool_count > 0;
    let error = if ok {
        None
    } else {
        let stderr_str = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Some(if stderr_str.is_empty() {
            "Unexpected MCP response from binary".to_string()
        } else {
            stderr_str
        })
    };

    McpTestResult {
        ok,
        protocol_version,
        server_name,
        server_version,
        tool_count,
        latency_ms: start.elapsed().as_millis() as u64,
        error,
    }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct McpHistoryItemView {
    #[serde(flatten)]
    entry: McpHistoryEntry,
    file_exists: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct McpHistoryListResponse {
    history_path: String,
    entries: Vec<McpHistoryItemView>,
}

#[tauri::command]
async fn list_mcp_history() -> Result<McpHistoryListResponse, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let history_path = default_shared_mcp_history_path()
            .map(|p| p.display().to_string())
            .unwrap_or_default();
        let entries = load_shared_mcp_history()
            .into_iter()
            .map(|entry| {
                let file_exists = PathBuf::from(&entry.audio_path).is_file();
                McpHistoryItemView { entry, file_exists }
            })
            .collect();
        Ok(McpHistoryListResponse {
            history_path,
            entries,
        })
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn delete_mcp_history_entry(id: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        delete_shared_mcp_history_entry(id.trim())
            .map_err(|e| format!("Failed to delete history entry: {e}"))
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn clear_mcp_history() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(|| {
        clear_shared_mcp_history().map_err(|e| format!("Failed to clear MCP history: {e}"))
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn read_local_audio_base64(path: String) -> Result<String, String> {
    const MAX_AUDIO_BYTES: u64 = 80 * 1024 * 1024;
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Audio path is empty".to_string());
    }
    let target = PathBuf::from(trimmed);
    let ext = target
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();
    if !matches!(ext.as_str(), "mp3" | "wav" | "ogg" | "m4a" | "aac" | "flac") {
        return Err(format!("Unsupported audio file extension: .{ext}"));
    }
    let meta = tokio::fs::metadata(&target)
        .await
        .map_err(|e| format!("Audio file not found ({trimmed}): {e}"))?;
    if !meta.is_file() {
        return Err(format!("Path is not a file: {trimmed}"));
    }
    if meta.len() > MAX_AUDIO_BYTES {
        return Err("Audio file exceeds 80 MB audition limit".to_string());
    }
    let bytes = tokio::fs::read(&target)
        .await
        .map_err(|e| format!("Failed to read audio file: {e}"))?;
    Ok(BASE64.encode(bytes))
}

#[tauri::command]
fn open_local_folder(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Path is empty".to_string());
    }
    app.opener()
        .open_path(trimmed, None::<&str>)
        .map_err(|e| format!("Failed to open {trimmed}: {e}"))
}

#[tauri::command]
fn reveal_in_file_manager(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("Path is empty".to_string());
    }

    let target = PathBuf::from(trimmed);
    if target.is_dir() {
        return app
            .opener()
            .open_path(trimmed, None::<&str>)
            .map_err(|e| format!("Failed to open {trimmed}: {e}"));
    }

    #[cfg(desktop)]
    {
        if app.opener().reveal_item_in_dir(&target).is_ok() {
            return Ok(());
        }
    }

    let fallback = target
        .parent()
        .map(|p| p.display().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| trimmed.to_string());
    app.opener()
        .open_path(&fallback, None::<&str>)
        .map_err(|e| format!("Failed to reveal {trimmed}: {e}"))
}

#[tauri::command]
fn restart_app(app: tauri::AppHandle) {
    #[cfg(target_os = "macos")]
    {
        if let Ok(exe) = std::env::current_exe() {
            if let Some(bundle_path) = exe
                .ancestors()
                .find(|p| p.extension().and_then(|e| e.to_str()) == Some("app"))
            {
                let _ = std::process::Command::new("/bin/sh")
                    .arg("-c")
                    .arg("sleep 0.4; open \"$1\"")
                    .arg("--")
                    .arg(bundle_path)
                    .spawn();
                app.exit(0);
                return;
            }
        }
        app.restart();
    }
    #[cfg(all(desktop, not(target_os = "macos")))]
    app.restart();
    #[cfg(not(desktop))]
    let _ = app;
}

#[tauri::command]
fn get_quick_read_latest_selection(
    qr_state: State<'_, quick_read::QuickReadState>,
) -> Option<quick_read::QuickReadSelectionPayload> {
    qr_state.get_latest_selection()
}

#[tauri::command]
fn get_quick_read_settings(
    qr_state: State<'_, quick_read::QuickReadState>,
) -> quick_read::QuickReadSettings {
    qr_state.get_settings()
}

#[tauri::command]
fn update_quick_read_settings(
    app: tauri::AppHandle,
    qr_state: State<'_, quick_read::QuickReadState>,
    settings: quick_read::QuickReadSettings,
) -> quick_read::QuickReadPermissionStatus {
    use tauri::Emitter;

    let prev_enabled = qr_state.get_settings().enabled;
    qr_state.set_settings(settings.clone());
    quick_read::save_persisted_settings(&app, &settings);

    #[cfg(desktop)]
    {
        quick_read::sync_global_shortcut(&app, &qr_state);
        quick_read::maybe_start_selection_monitor(&app, &qr_state);
        // Only auto-hide the orb when the user explicitly toggles Quick Read off (true -> false),
        // never when updating playback speed or voice while the orb is active.
        if prev_enabled
            && !settings.enabled
            && !qr_state
                .orb_busy_playing
                .load(std::sync::atomic::Ordering::Relaxed)
        {
            quick_read::hide_orb_without_activating_main(&app, &qr_state);
        }
    }

    let _ = app.emit("quick-read:settings-updated", settings);
    qr_state.permission_status()
}

#[tauri::command]
fn get_quick_read_permissions(
    app: tauri::AppHandle,
    qr_state: State<'_, quick_read::QuickReadState>,
) -> quick_read::QuickReadPermissionStatus {
    #[cfg(desktop)]
    quick_read::maybe_start_selection_monitor(&app, &qr_state);
    qr_state.permission_status()
}

#[tauri::command]
fn request_quick_read_permission(
    app: tauri::AppHandle,
    qr_state: State<'_, quick_read::QuickReadState>,
) -> quick_read::QuickReadPermissionStatus {
    let _ = quick_read::request_accessibility_permission();
    #[cfg(desktop)]
    quick_read::maybe_start_selection_monitor(&app, &qr_state);
    qr_state.permission_status()
}

#[tauri::command]
fn open_accessibility_settings() -> Result<(), String> {
    quick_read::open_accessibility_settings()
}

#[tauri::command]
fn reset_quick_read_permission(
    qr_state: State<'_, quick_read::QuickReadState>,
) -> Result<quick_read::QuickReadPermissionStatus, String> {
    quick_read::reset_accessibility_permission()?;
    Ok(qr_state.permission_status())
}

#[tauri::command]
fn trigger_quick_read_demo(
    app: tauri::AppHandle,
    text: String,
    auto_play: Option<bool>,
) -> Result<(), String> {
    let (cx, cy) = quick_read::get_cursor_position().unwrap_or((420.0, 240.0));
    quick_read::show_quick_read_orb(
        &app,
        text,
        "demo",
        auto_play.unwrap_or(false),
        cx,
        cy,
    )
}

#[tauri::command]
fn quick_read_resize_window(app: tauri::AppHandle, width: f64, height: f64) -> Result<(), String> {
    #[cfg(desktop)]
    {
        use tauri::Manager;
        if let Some(win) = app.get_webview_window(quick_read::QUICK_READ_WINDOW_LABEL) {
            quick_read::resize_orb_window(&win, width, height)?;
        }
    }
    #[cfg(not(desktop))]
    let _ = (app, width, height);
    Ok(())
}

#[tauri::command]
fn quick_read_hide_window(
    app: tauri::AppHandle,
    qr_state: State<'_, quick_read::QuickReadState>,
) -> Result<(), String> {
    quick_read::hide_orb_without_activating_main(&app, &qr_state);
    Ok(())
}

#[tauri::command]
fn quick_read_set_playing_state(
    qr_state: State<'_, quick_read::QuickReadState>,
    playing: bool,
) {
    use std::sync::atomic::Ordering;
    qr_state.orb_busy_playing.store(playing, Ordering::Relaxed);
}

#[tauri::command]
fn quick_read_orb_interacted(
    app: tauri::AppHandle,
    qr_state: State<'_, quick_read::QuickReadState>,
) {
    qr_state.mark_orb_interaction();
    quick_read::keep_main_background_for_orb(&app, &qr_state, true);
}

#[tauri::command]
fn quick_read_send_to_main(
    app: tauri::AppHandle,
    payload: quick_read::QuickReadClipPayload,
) -> Result<(), String> {
    use tauri::Emitter;
    let focus_main = payload.focus_main;
    let _ = app.emit_to("main", "quick-read:clip", payload);
    #[cfg(desktop)]
    if focus_main {
        quick_read::show_and_focus_main_window(&app);
    }
    #[cfg(not(desktop))]
    let _ = focus_main;
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct QuickReadSynthResponse {
    audio_base64: String,
    duration_secs: f64,
}

#[tauri::command]
async fn quick_read_synthesize(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    text: String,
    voice: String,
    rate: String,
) -> Result<QuickReadSynthResponse, String> {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return Err("Empty text".to_string());
    }

    let rules = load_pronunciation_rules(&app);
    let rules_fp = compute_rules_fingerprint(&rules);
    let pitch = "+0Hz".to_string();
    let pitch_with_rules = if rules_fp.is_empty() {
        pitch.clone()
    } else {
        format!("{pitch}#r:{rules_fp}")
    };
    let content_hash =
        audio_cache::compute_content_hash(trimmed, &voice, &rate, &pitch_with_rules);

    // 1. Check shared disk audio cache first (instant replay for repeated quick reads & docs)
    if let Some(cached) = audio_cache::load_by_hash(&app, &content_hash) {
        let duration_secs = cached
            .summary
            .duration_secs
            .max((cached.audio_mp3.len() as f64 / 6000.0).max(1.0));
        return Ok(QuickReadSynthResponse {
            audio_base64: BASE64.encode(&cached.audio_mp3),
            duration_secs,
        });
    }

    // 2. Synthesize via full multi-engine markdown pipeline (supports local:<id> voices,
    // pronunciation rules, and full sentence cues / SRT / VTT for the main studio library).
    let options = ParseOptions {
        default_voice: voice.clone(),
        default_rate: rate.clone(),
        default_pitch: pitch,
    };
    let parsed_blocks = parse_markdown_blocks(trimmed, &options);
    let uses_local =
        is_local_voice(&voice) || parsed_blocks.iter().any(|b| is_local_voice(&b.voice));
    let uses_cloud =
        is_cloud_voice(&voice) || parsed_blocks.iter().any(|b| is_cloud_voice(&b.voice));
    let _local_guard = uses_local
        .then(|| local_voice::ActiveLocalRequestGuard::acquire(&state.local_voice));
    let local_ctx = if uses_local {
        Some(local_voice::build_local_synthesis_context(&app, &state.local_voice).await?)
    } else {
        None
    };
    let cloud_cfg = uses_cloud.then(|| cloud_tts::load_config(&app));

    let mut cache_guard = state.cache.lock().await;
    let doc_result = synthesize_markdown_document_with_cloud(
        &state.client,
        local_ctx.as_ref(),
        cloud_cfg.as_ref(),
        &rules,
        "Quick Read",
        trimmed,
        &options,
        &mut cache_guard,
        None,
        |_| {},
    )
    .await;
    drop(cache_guard);

    match doc_result {
        Ok(result) => {
            audio_cache::save_by_hash(
                &app,
                None,
                &content_hash,
                &result.audio_mp3,
                &result.summary,
            );
            let duration_secs = result
                .summary
                .duration_secs
                .max((result.audio_mp3.len() as f64 / 6000.0).max(1.0));
            return Ok(QuickReadSynthResponse {
                audio_base64: BASE64.encode(&result.audio_mp3),
                duration_secs,
            });
        }
        Err(err) if uses_local || uses_cloud => {
            return Err(err.to_string());
        }
        Err(_) => {}
    }

    // Fallback to raw single-request Edge synthesis if markdown parser produced no blocks
    let req = SynthesizeRequest {
        text: trimmed.to_string(),
        voice,
        rate,
        pitch: "+0Hz".to_string(),
        volume: "+0%".to_string(),
    };

    let result = state
        .client
        .synthesize(&req)
        .await
        .map_err(|e| e.to_string())?;

    let duration_secs = result
        .boundaries
        .last()
        .map(|b| b.offset_secs + b.duration_secs)
        .unwrap_or_else(|| (result.audio_mp3.len() as f64 / 6000.0).max(1.0));

    Ok(QuickReadSynthResponse {
        audio_base64: BASE64.encode(&result.audio_mp3),
        duration_secs,
    })
}

#[tauri::command]
async fn detect_local_hardware(app: tauri::AppHandle) -> Result<local_voice::LocalHardwareInfo, String> {
    tauri::async_runtime::spawn_blocking(move || local_voice::detect_hardware_info(&app))
        .await
        .map_err(|e| format!("Task join error: {e}"))
}

#[tauri::command]
async fn get_local_voice_config(app: tauri::AppHandle) -> Result<local_voice::LocalVoiceConfig, String> {
    tauri::async_runtime::spawn_blocking(move || local_voice::load_config(&app))
        .await
        .map_err(|e| format!("Task join error: {e}"))
}

#[tauri::command]
async fn update_local_voice_config(
    app: tauri::AppHandle,
    config: local_voice::LocalVoiceConfig,
) -> Result<local_voice::LocalVoiceConfig, String> {
    tauri::async_runtime::spawn_blocking(move || {
        local_voice::save_config(&app, &config)?;
        Ok(config)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn list_local_models(app: tauri::AppHandle) -> Result<Vec<local_voice::LocalModelInfo>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let cfg = local_voice::load_config(&app);
        local_voice::build_model_catalog(&app, &cfg)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))
}

#[tauri::command]
async fn get_local_tts_status(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<local_voice::LocalEngineStatus, String> {
    Ok(local_voice::get_engine_status(&app, &state.local_voice).await)
}

#[tauri::command]
async fn install_local_model(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    model_id: String,
) -> Result<(), String> {
    local_voice::install_managed_model(&app, &state.local_voice, &model_id).await
}

#[tauri::command]
async fn get_local_model_storage_stats(
    app: tauri::AppHandle,
) -> Result<local_voice::LocalModelStorageStats, String> {
    tauri::async_runtime::spawn_blocking(move || local_voice::get_local_model_storage_stats(&app))
        .await
        .map_err(|e| format!("Task join error: {e}"))
}

#[tauri::command]
async fn clear_local_model_cache(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    include_envs: bool,
) -> Result<local_voice::LocalModelStorageStats, String> {
    local_voice::clear_local_model_cache(&app, &state.local_voice, include_envs).await
}

#[tauri::command]
async fn uninstall_local_model(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    model_id: String,
) -> Result<(), String> {
    local_voice::uninstall_managed_model(&app, &state.local_voice, &model_id).await
}

#[tauri::command]
async fn stop_local_tts_server(state: State<'_, AppState>) -> Result<(), String> {
    local_voice::stop_managed_server(&state.local_voice).await;
    Ok(())
}

#[tauri::command]
async fn test_local_tts_endpoint(endpoint_url: String) -> Result<String, String> {
    LocalTtsClient::new()
        .health_check(&endpoint_url)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn list_local_voices(app: tauri::AppHandle) -> Result<Vec<LocalVoiceProfile>, String> {
    tauri::async_runtime::spawn_blocking(move || local_voice::list_voice_profiles(&app))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn save_local_voice(
    app: tauri::AppHandle,
    input: local_voice::SaveLocalVoiceInput,
) -> Result<LocalVoiceProfile, String> {
    tauri::async_runtime::spawn_blocking(move || local_voice::save_voice_profile(&app, input))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn delete_local_voice(app: tauri::AppHandle, voice_id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || local_voice::delete_voice_profile(&app, &voice_id))
        .await
        .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
async fn read_local_voice_ref_audio(
    app: tauri::AppHandle,
    voice_id: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        local_voice::read_voice_profile_audio_base64(&app, &voice_id)
    })
    .await
    .map_err(|e| format!("Task join error: {e}"))?
}

#[tauri::command]
fn open_microphone_settings() -> Result<(), String> {
    local_voice::open_microphone_settings()
}

#[tauri::command]
async fn start_mic_recording(state: State<'_, AppState>) -> Result<(), String> {
    local_voice::start_mic_recording(&state.local_voice).await
}

#[tauri::command]
async fn stop_mic_recording(
    state: State<'_, AppState>,
) -> Result<local_voice::MicRecordingResult, String> {
    local_voice::stop_mic_recording(&state.local_voice).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let local_voice_state = local_voice::LocalVoiceState::default();
    let state = AppState {
        client: EdgeTtsClient::new(),
        cache: Arc::new(Mutex::new(HashMap::new())),
        preview_cache: Arc::new(Mutex::new(HashMap::new())),
        batch_cancel: Arc::new(AtomicBool::new(false)),
        local_voice: local_voice_state.clone(),
    };

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init());

    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build());

    builder
        .manage(state)
        .setup(move |app| {
            use tauri::Manager;

            let persisted = quick_read::load_persisted_settings(app.handle());
            let qr_state = quick_read::QuickReadState::new(persisted);
            app.manage(qr_state.clone());

            #[cfg(desktop)]
            {
                local_voice::spawn_idle_reaper(app.handle().clone(), local_voice_state.clone());
                quick_read::terminate_other_bundle_instances();
                let _ = quick_read::ensure_quick_read_window(app.handle());
                quick_read::sync_global_shortcut(app.handle(), &qr_state);
                quick_read::maybe_start_selection_monitor(app.handle(), &qr_state);

                // Background permission watcher: starts monitor automatically once macOS Accessibility is granted
                let watch_app = app.handle().clone();
                let watch_state = qr_state.clone();
                std::thread::spawn(move || loop {
                    std::thread::sleep(Duration::from_secs(3));
                    quick_read::maybe_start_selection_monitor(&watch_app, &watch_state);
                });

                // System Tray icon for background quick-read
                use tauri::menu::{Menu, MenuItem};
                use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

                let show_item = MenuItem::with_id(app, "tray_show", "Show VoxFoundry", true, None::<&str>)?;
                let demo_item = MenuItem::with_id(app, "tray_demo", "Test Floating Orb", true, None::<&str>)?;
                let quit_item = MenuItem::with_id(app, "tray_quit", "Quit", true, None::<&str>)?;
                let tray_menu = Menu::with_items(app, &[&show_item, &demo_item, &quit_item])?;

                let mut tray_builder = TrayIconBuilder::with_id("main-tray")
                    .menu(&tray_menu)
                    .tooltip("VoxFoundry")
                    .on_menu_event(|app_h, event| match event.id.as_ref() {
                        "tray_show" => {
                            quick_read::show_and_focus_main_window(app_h);
                        }
                        "tray_demo" => {
                            let (cx, cy) = quick_read::get_cursor_position().unwrap_or((420.0, 240.0));
                            let _ = quick_read::show_quick_read_orb(
                                app_h,
                                "你好，这是 VoxFoundry 全局划词朗读悬浮球演示。点击即可立刻合成并播放。".to_string(),
                                "demo",
                                false,
                                cx,
                                cy,
                            );
                        }
                        "tray_quit" => {
                            app_h.exit(0);
                        }
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            quick_read::show_and_focus_main_window(tray.app_handle());
                        }
                    });

                if let Some(icon) = app.default_window_icon() {
                    tray_builder = tray_builder.icon(icon.clone());
                }
                let _ = tray_builder.build(app);
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            #[cfg(desktop)]
            {
                use tauri::Manager;
                if window.label() == "main" {
                    if let Some(qr_state) =
                        window.try_state::<quick_read::QuickReadState>()
                    {
                        match event {
                            tauri::WindowEvent::Focused(true) => {
                                #[cfg(target_os = "macos")]
                                {
                                    if qr_state.allow_main_focus_once.swap(false, Ordering::SeqCst) {
                                        qr_state.main_focused.store(true, Ordering::Relaxed);
                                    } else if qr_state.orb_visible.load(Ordering::Relaxed)
                                        && qr_state.orb_opened_from_external.load(Ordering::Relaxed)
                                        && (qr_state.is_recent_orb_interaction(1000)
                                            || quick_read::is_cursor_inside_orb(window.app_handle()))
                                    {
                                        // Clicking a button on the floating orb caused macOS to activate our app;
                                        // keep main window in the background and return focus to the user's app.
                                        qr_state.main_focused.store(false, Ordering::Relaxed);
                                        quick_read::keep_main_background_for_orb(
                                            window.app_handle(),
                                            &qr_state,
                                            true,
                                        );
                                    } else {
                                        qr_state.orb_opened_from_external.store(false, Ordering::Relaxed);
                                        qr_state.main_focused.store(true, Ordering::Relaxed);
                                    }
                                }
                                #[cfg(not(target_os = "macos"))]
                                {
                                    qr_state.main_focused.store(true, Ordering::Relaxed);
                                }
                            }
                            tauri::WindowEvent::Focused(false) => {
                                qr_state.main_focused.store(false, Ordering::Relaxed);
                            }
                            tauri::WindowEvent::CloseRequested { api, .. } => {
                                if qr_state.get_settings().close_to_tray {
                                    api.prevent_close();
                                    qr_state.main_focused.store(false, Ordering::Relaxed);
                                    let _ = window.hide();
                                }
                            }
                            _ => {}
                        }
                    }
                }
            }
            #[cfg(not(desktop))]
            let _ = (window, event);
        })
        .invoke_handler(tauri::generate_handler![
            get_app_version,
            list_voices,
            preview_voice,
            read_dropped_text_files,
            parse_document,
            synthesize_document,
            start_batch_synthesis,
            cancel_batch_synthesis,
            synthesize_batch_document,
            load_doc_audio_cache,
            delete_doc_audio_cache,
            get_audio_cache_stats,
            update_audio_cache_settings,
            clear_audio_cache,
            export_file,
            export_bundle,
            get_mcp_server_info,
            test_mcp_server,
            install_mcp_client,
            uninstall_mcp_client,
            list_mcp_history,
            delete_mcp_history_entry,
            clear_mcp_history,
            read_local_audio_base64,
            open_local_folder,
            reveal_in_file_manager,
            restart_app,
            get_quick_read_latest_selection,
            get_quick_read_settings,
            update_quick_read_settings,
            get_quick_read_permissions,
            request_quick_read_permission,
            open_accessibility_settings,
            reset_quick_read_permission,
            trigger_quick_read_demo,
            quick_read_resize_window,
            quick_read_hide_window,
            quick_read_set_playing_state,
            quick_read_orb_interacted,
            quick_read_send_to_main,
            quick_read_synthesize,
            detect_local_hardware,
            get_local_voice_config,
            update_local_voice_config,
            list_local_models,
            get_local_tts_status,
            install_local_model,
            uninstall_local_model,
            get_local_model_storage_stats,
            clear_local_model_cache,
            stop_local_tts_server,
            test_local_tts_endpoint,
            list_local_voices,
            save_local_voice,
            delete_local_voice,
            read_local_voice_ref_audio,
            open_microphone_settings,
            start_mic_recording,
            stop_mic_recording,
            get_pronunciation_rules,
            save_pronunciation_rules,
            get_cloud_tts_config,
            save_cloud_tts_config,
            list_cloud_voices,
            test_cloud_tts_provider,
            get_s3_storage_config,
            save_s3_storage_config,
            test_s3_storage_connection,
            upload_web_bundle_to_s3,
            get_scenarios_dir,
            list_scenario_projects,
            get_scenario_project,
            save_scenario_project,
            delete_scenario_project,
            compile_scenario_project,
            export_dialogue_mp4
        ])
        .build(tauri::generate_context!())
        .expect("error while building VoxFoundry")
        .run(|app_handle, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                quick_read::show_and_focus_main_window(app_handle);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app_handle, event);
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn write_export_file_writes_text_and_base64_and_sanitizes_name() {
        let base_dir = std::env::temp_dir().join(format!(
            "edge-tts-studio-export-test-{}",
            std::process::id()
        ));
        let nested_dir = base_dir.join("nested");

        let text_path = write_export_file(&ExportFileInput {
            directory: nested_dir.display().to_string(),
            file_name: "../../sample.srt".to_string(),
            content_text: Some("1\n00:00:00,000 --> 00:00:01,000\nHello\n".to_string()),
            content_base64: None,
        })
        .await
        .expect("text export should succeed");

        assert_eq!(text_path, nested_dir.join("sample.srt"));
        let text_content = tokio::fs::read_to_string(&text_path)
            .await
            .expect("should read exported srt");
        assert!(text_content.contains("Hello"));

        let b64_path = write_export_file(&ExportFileInput {
            directory: nested_dir.display().to_string(),
            file_name: "sample.mp3".to_string(),
            content_text: None,
            content_base64: Some(BASE64.encode(b"ID3-test-audio")),
        })
        .await
        .expect("base64 export should succeed");

        assert_eq!(b64_path, nested_dir.join("sample.mp3"));
        let mp3_bytes = tokio::fs::read(&b64_path)
            .await
            .expect("should read exported mp3");
        assert_eq!(mp3_bytes, b"ID3-test-audio");

        let _ = tokio::fs::remove_dir_all(&base_dir).await;
    }
}
