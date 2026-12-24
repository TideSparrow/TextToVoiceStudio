use std::path::PathBuf;

use tauri::Manager;
use tts_core::cloud::CloudTtsConfig;

fn config_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join("cloud-tts-config.json"))
}

pub fn load_config(app: &tauri::AppHandle) -> CloudTtsConfig {
    let Ok(path) = config_path(app) else {
        return CloudTtsConfig::default();
    };
    let Ok(raw) = std::fs::read_to_string(path) else {
        return CloudTtsConfig::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn save_config(app: &tauri::AppHandle, config: &CloudTtsConfig) -> Result<(), String> {
    let path = config_path(app)?;
    let raw = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Failed to serialize cloud TTS config: {e}"))?;
    std::fs::write(path, raw).map_err(|e| format!("Failed to save cloud TTS config: {e}"))
}
