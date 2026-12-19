use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use uuid::Uuid;

pub const APP_IDENTIFIER: &str = "com.tidesparrow.edgettsstudio";
pub const HISTORY_FILE_NAME: &str = "mcp-history.json";
pub const HISTORY_PATH_ENV: &str = "EDGE_TTS_MCP_HISTORY_PATH";
pub const DEFAULT_MAX_ENTRIES: usize = 200;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct McpHistoryEntry {
    pub id: String,
    pub tool: String,
    pub title: String,
    pub audio_path: String,
    pub voice: String,
    pub rate: String,
    pub pitch: String,
    pub duration_secs: f64,
    pub bytes: u64,
    pub cue_count: usize,
    #[serde(default)]
    pub block_count: Option<usize>,
    #[serde(default)]
    pub text_preview: String,
    #[serde(default)]
    pub written_files: Vec<String>,
    pub created_at_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct McpHistoryFile {
    version: u32,
    entries: Vec<McpHistoryEntry>,
}

impl Default for McpHistoryFile {
    fn default() -> Self {
        Self {
            version: 1,
            entries: Vec::new(),
        }
    }
}

pub fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn new_entry_id() -> String {
    Uuid::new_v4().to_string()
}

pub fn build_text_preview(raw: &str, max_chars: usize) -> String {
    let collapsed = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    if max_chars == 0 {
        return String::new();
    }
    let mut chars = collapsed.chars();
    let preview: String = chars.by_ref().take(max_chars).collect();
    if chars.next().is_some() {
        format!("{preview}…")
    } else {
        preview
    }
}

/// Resolve the shared MCP generation history file path used by both `edge-tts-mcp`
/// and the desktop app (`com.tidesparrow.edgettsstudio`).
pub fn default_history_path() -> Option<PathBuf> {
    if let Ok(override_path) = std::env::var(HISTORY_PATH_ENV) {
        let trimmed = override_path.trim();
        if !trimmed.is_empty() {
            return Some(PathBuf::from(trimmed));
        }
    }

    #[cfg(target_os = "macos")]
    {
        std::env::var_os("HOME").map(|home| {
            PathBuf::from(home)
                .join("Library")
                .join("Application Support")
                .join(APP_IDENTIFIER)
                .join(HISTORY_FILE_NAME)
        })
    }

    #[cfg(target_os = "windows")]
    {
        std::env::var_os("APPDATA")
            .or_else(|| std::env::var_os("LOCALAPPDATA"))
            .or_else(|| std::env::var_os("USERPROFILE"))
            .map(|base| PathBuf::from(base).join(APP_IDENTIFIER).join(HISTORY_FILE_NAME))
    }

    #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
    {
        if let Some(xdg) = std::env::var_os("XDG_DATA_HOME").filter(|v| !v.is_empty()) {
            return Some(PathBuf::from(xdg).join(APP_IDENTIFIER).join(HISTORY_FILE_NAME));
        }
        std::env::var_os("HOME").map(|home| {
            PathBuf::from(home)
                .join(".local")
                .join("share")
                .join(APP_IDENTIFIER)
                .join(HISTORY_FILE_NAME)
        })
    }
}

pub fn load_history_from(path: &Path) -> Vec<McpHistoryEntry> {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return Vec::new();
    };
    if raw.trim().is_empty() {
        return Vec::new();
    }
    let mut entries = if let Ok(file) = serde_json::from_str::<McpHistoryFile>(&raw) {
        file.entries
    } else if let Ok(vec) = serde_json::from_str::<Vec<McpHistoryEntry>>(&raw) {
        vec
    } else {
        return Vec::new();
    };
    entries.sort_by(|a, b| b.created_at_ms.cmp(&a.created_at_ms));
    entries
}

pub fn load_history() -> Vec<McpHistoryEntry> {
    match default_history_path() {
        Some(path) => load_history_from(&path),
        None => Vec::new(),
    }
}

fn write_history_atomic(path: &Path, entries: Vec<McpHistoryEntry>) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }

    let payload = McpHistoryFile {
        version: 1,
        entries,
    };
    let json_bytes = serde_json::to_vec_pretty(&payload)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;

    let tmp_name = format!(
        ".{}.{}.{}.tmp",
        path.file_name()
            .and_then(|s| s.to_str())
            .unwrap_or(HISTORY_FILE_NAME),
        std::process::id(),
        Uuid::new_v4()
    );
    let tmp_path = path.with_file_name(tmp_name);
    std::fs::write(&tmp_path, json_bytes)?;

    match std::fs::rename(&tmp_path, path) {
        Ok(()) => Ok(()),
        Err(rename_err) => {
            // On Windows, rename over an existing file can fail; fall back to direct write.
            let write_res = std::fs::copy(&tmp_path, path).map(|_| ());
            let _ = std::fs::remove_file(&tmp_path);
            write_res.map_err(|_| rename_err)
        }
    }
}

pub fn append_history_entry_to(
    path: &Path,
    entry: McpHistoryEntry,
    max_entries: usize,
) -> std::io::Result<()> {
    let mut entries = load_history_from(path);
    entries.retain(|existing| existing.id != entry.id);
    entries.insert(0, entry);
    entries.sort_by(|a, b| b.created_at_ms.cmp(&a.created_at_ms));
    if max_entries > 0 && entries.len() > max_entries {
        entries.truncate(max_entries);
    }
    write_history_atomic(path, entries)
}

pub fn append_history_entry(entry: McpHistoryEntry) -> std::io::Result<()> {
    let Some(path) = default_history_path() else {
        return Err(std::io::Error::new(
            std::io::ErrorKind::NotFound,
            "Unable to resolve MCP history file path",
        ));
    };
    append_history_entry_to(&path, entry, DEFAULT_MAX_ENTRIES)
}

pub fn delete_history_entry_from(path: &Path, id: &str) -> std::io::Result<bool> {
    let mut entries = load_history_from(path);
    let before = entries.len();
    entries.retain(|e| e.id != id);
    if entries.len() == before {
        return Ok(false);
    }
    write_history_atomic(path, entries)?;
    Ok(true)
}

pub fn delete_history_entry(id: &str) -> std::io::Result<bool> {
    let Some(path) = default_history_path() else {
        return Ok(false);
    };
    delete_history_entry_from(&path, id)
}

pub fn clear_history_at(path: &Path) -> std::io::Result<()> {
    write_history_atomic(path, Vec::new())
}

pub fn clear_history() -> std::io::Result<()> {
    let Some(path) = default_history_path() else {
        return Ok(());
    };
    clear_history_at(&path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_entry(id: &str, created_at_ms: u64) -> McpHistoryEntry {
        McpHistoryEntry {
            id: id.to_string(),
            tool: "synthesize_speech".to_string(),
            title: format!("Clip {id}"),
            audio_path: format!("/tmp/{id}.mp3"),
            voice: "zh-CN-XiaoxiaoNeural".to_string(),
            rate: "+0%".to_string(),
            pitch: "+0Hz".to_string(),
            duration_secs: 4.25,
            bytes: 25600,
            cue_count: 2,
            block_count: Some(1),
            text_preview: "Hello world".to_string(),
            written_files: vec![format!("/tmp/{id}.mp3")],
            created_at_ms,
        }
    }

    #[test]
    fn append_orders_newest_first_trims_deletes_and_clears() {
        let dir = std::env::temp_dir().join(format!("tts-core-mcp-history-{}", Uuid::new_v4()));
        let history_file = dir.join(HISTORY_FILE_NAME);

        append_history_entry_to(&history_file, sample_entry("e1", 1000), 3).unwrap();
        append_history_entry_to(&history_file, sample_entry("e2", 3000), 3).unwrap();
        append_history_entry_to(&history_file, sample_entry("e3", 2000), 3).unwrap();
        append_history_entry_to(&history_file, sample_entry("e4", 4000), 3).unwrap();

        let loaded = load_history_from(&history_file);
        let ids: Vec<&str> = loaded.iter().map(|e| e.id.as_str()).collect();
        assert_eq!(ids, vec!["e4", "e2", "e3"]);

        assert!(delete_history_entry_from(&history_file, "e2").unwrap());
        assert!(!delete_history_entry_from(&history_file, "missing").unwrap());
        let after_delete: Vec<String> = load_history_from(&history_file)
            .into_iter()
            .map(|e| e.id)
            .collect();
        assert_eq!(after_delete, vec!["e4".to_string(), "e3".to_string()]);

        clear_history_at(&history_file).unwrap();
        assert!(load_history_from(&history_file).is_empty());

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn builds_text_preview_cleanly_for_utf8() {
        assert_eq!(build_text_preview("  hello \n\t world  ", 20), "hello world");
        assert_eq!(build_text_preview("你好世界欢迎来到语音工作室", 6), "你好世界欢迎…");
    }
}
