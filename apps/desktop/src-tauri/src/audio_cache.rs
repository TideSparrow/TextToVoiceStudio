use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager};
use tts_core::DocumentSynthesisSummary;

fn default_enabled() -> bool {
    true
}

fn default_max_size_mb() -> u64 {
    200
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioCacheSettings {
    #[serde(default = "default_enabled")]
    pub enabled: bool,
    /// Maximum disk cache size in MB (0 = unlimited)
    #[serde(default = "default_max_size_mb")]
    pub max_size_mb: u64,
}

impl Default for AudioCacheSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            max_size_mb: 200,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioCacheStats {
    pub enabled: bool,
    pub max_size_mb: u64,
    pub entry_count: usize,
    pub total_bytes: u64,
    pub cache_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct CachedAudioMeta {
    #[serde(default)]
    doc_id: Option<String>,
    content_hash: String,
    updated_at_ms: u64,
    summary: DocumentSynthesisSummary,
}

pub struct LoadedCachedAudio {
    pub audio_mp3: Vec<u8>,
    pub summary: DocumentSynthesisSummary,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Deterministic SHA-256 key shared by both main documents and Quick Read clippings.
pub fn compute_content_hash(
    markdown: &str,
    default_voice: &str,
    default_rate: &str,
    default_pitch: &str,
) -> String {
    let mut hasher = Sha256::new();
    hasher.update(default_voice.trim().as_bytes());
    hasher.update(b"\n");
    hasher.update(default_rate.trim().as_bytes());
    hasher.update(b"\n");
    hasher.update(default_pitch.trim().as_bytes());
    hasher.update(b"\n");
    hasher.update(markdown.trim().as_bytes());
    let digest = hasher.finalize();
    let full = hex::encode(digest);
    full[..32].to_string()
}

fn settings_file_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join("audio-cache-settings.json"))
}

pub fn cache_dir_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_cache_dir()
        .ok()
        .map(|dir| dir.join("audio-cache"))
}

pub fn load_settings(app: &AppHandle) -> AudioCacheSettings {
    if let Some(path) = settings_file_path(app) {
        if let Ok(raw) = std::fs::read_to_string(path) {
            if let Ok(parsed) = serde_json::from_str::<AudioCacheSettings>(&raw) {
                return parsed;
            }
        }
    }
    AudioCacheSettings::default()
}

pub fn save_settings(app: &AppHandle, settings: &AudioCacheSettings) {
    if let Some(path) = settings_file_path(app) {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        if let Ok(json) = serde_json::to_string_pretty(settings) {
            let _ = std::fs::write(path, json);
        }
    }
}

fn entry_paths(dir: &Path, content_hash: &str) -> (PathBuf, PathBuf) {
    (
        dir.join(format!("{content_hash}.mp3")),
        dir.join(format!("{content_hash}.json")),
    )
}

pub fn load_by_hash(app: &AppHandle, content_hash: &str) -> Option<LoadedCachedAudio> {
    let settings = load_settings(app);
    if !settings.enabled || content_hash.trim().is_empty() {
        return None;
    }

    let dir = cache_dir_path(app)?;
    let (mp3_path, meta_path) = entry_paths(&dir, content_hash);
    if !mp3_path.is_file() || !meta_path.is_file() {
        return None;
    }

    let meta_raw = std::fs::read_to_string(&meta_path).ok()?;
    let mut meta: CachedAudioMeta = serde_json::from_str(&meta_raw).ok()?;

    let audio_mp3 = std::fs::read(&mp3_path).ok()?;
    if audio_mp3.is_empty() {
        return None;
    }

    // Touch LRU timestamp
    meta.updated_at_ms = now_ms();
    if let Ok(updated_json) = serde_json::to_string(&meta) {
        let _ = std::fs::write(&meta_path, updated_json);
    }

    let mut summary = meta.summary;
    summary.cache_hits = summary.blocks.len();
    summary.synthesized_count = 0;

    Some(LoadedCachedAudio { audio_mp3, summary })
}

pub fn save_by_hash(
    app: &AppHandle,
    doc_id: Option<&str>,
    content_hash: &str,
    audio_mp3: &[u8],
    summary: &DocumentSynthesisSummary,
) {
    let settings = load_settings(app);
    if !settings.enabled || content_hash.trim().is_empty() || audio_mp3.is_empty() {
        return;
    }

    let Some(dir) = cache_dir_path(app) else {
        return;
    };
    if std::fs::create_dir_all(&dir).is_err() {
        return;
    }

    let (mp3_path, meta_path) = entry_paths(&dir, content_hash);
    let meta = CachedAudioMeta {
        doc_id: doc_id.map(|s| s.to_string()),
        content_hash: content_hash.to_string(),
        updated_at_ms: now_ms(),
        summary: summary.clone(),
    };

    if std::fs::write(&mp3_path, audio_mp3).is_ok() {
        if let Ok(json) = serde_json::to_string(&meta) {
            let _ = std::fs::write(&meta_path, json);
        }
    }

    enforce_size_limit(app, &settings);
}

pub fn delete_by_doc_id(app: &AppHandle, doc_id: &str) {
    let Some(dir) = cache_dir_path(app) else {
        return;
    };
    let Ok(read_dir) = std::fs::read_dir(&dir) else {
        return;
    };
    for entry in read_dir.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let matches = std::fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
            .and_then(|v| v.get("docId").and_then(|d| d.as_str()).map(|s| s == doc_id))
            .unwrap_or(false);
        if matches {
            if let Some(stem) = path.file_stem().and_then(|s| s.to_str()) {
                let _ = std::fs::remove_file(dir.join(format!("{stem}.mp3")));
            }
            let _ = std::fs::remove_file(&path);
        }
    }
}

pub fn clear_cache(app: &AppHandle) {
    if let Some(dir) = cache_dir_path(app) {
        if let Ok(entries) = std::fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() {
                    let _ = std::fs::remove_file(path);
                }
            }
        }
    }
}

struct DiskEntry {
    stem: String,
    updated_at_ms: u64,
    bytes: u64,
}

fn scan_entries(dir: &Path) -> Vec<DiskEntry> {
    let mut items = Vec::new();
    let Ok(read_dir) = std::fs::read_dir(dir) else {
        return items;
    };

    for entry in read_dir.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        let Some(stem) = path.file_stem().and_then(|s| s.to_str()).map(String::from) else {
            continue;
        };
        let mp3_path = dir.join(format!("{stem}.mp3"));
        let json_len = std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0);
        let mp3_len = std::fs::metadata(&mp3_path).map(|m| m.len()).unwrap_or(0);

        let updated_at_ms = std::fs::read_to_string(&path)
            .ok()
            .and_then(|raw| serde_json::from_str::<serde_json::Value>(&raw).ok())
            .and_then(|v| v.get("updatedAtMs").and_then(|t| t.as_u64()))
            .unwrap_or(0);

        items.push(DiskEntry {
            stem,
            updated_at_ms,
            bytes: json_len + mp3_len,
        });
    }

    items
}

pub fn enforce_size_limit(app: &AppHandle, settings: &AudioCacheSettings) {
    if settings.max_size_mb == 0 {
        return;
    }
    let max_bytes = settings.max_size_mb.saturating_mul(1024 * 1024);
    let Some(dir) = cache_dir_path(app) else {
        return;
    };

    let mut entries = scan_entries(&dir);
    let mut total: u64 = entries.iter().map(|e| e.bytes).sum();
    if total <= max_bytes {
        return;
    }

    // Oldest first (LRU)
    entries.sort_by_key(|e| e.updated_at_ms);

    for entry in entries {
        if total <= max_bytes {
            break;
        }
        let _ = std::fs::remove_file(dir.join(format!("{}.mp3", entry.stem)));
        let _ = std::fs::remove_file(dir.join(format!("{}.json", entry.stem)));
        total = total.saturating_sub(entry.bytes);
    }
}

pub fn get_stats(app: &AppHandle) -> AudioCacheStats {
    let settings = load_settings(app);
    let dir = cache_dir_path(app);
    let (entry_count, total_bytes, cache_dir) = match dir {
        Some(d) => {
            let entries = scan_entries(&d);
            let total: u64 = entries.iter().map(|e| e.bytes).sum();
            (entries.len(), total, d.display().to_string())
        }
        None => (0, 0, String::new()),
    };

    AudioCacheStats {
        enabled: settings.enabled,
        max_size_mb: settings.max_size_mb,
        entry_count,
        total_bytes,
        cache_dir,
    }
}
