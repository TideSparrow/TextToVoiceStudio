use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::Mutex;
use tts_core::engine::{LocalSynthesisContext, LocalTtsClient, LocalVoiceProfile};

const MANAGED_SERVER_PY: &str = include_str!("local_tts_server.py");
const DEFAULT_MANAGED_PORT: u16 = 18923;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalVoiceConfig {
    pub enabled: bool,
    /// "managed" | "custom"
    pub mode: String,
    pub active_model_id: String,
    /// "hf-mirror" | "huggingface"
    pub mirror: String,
    pub idle_unload_minutes: u64,
    pub custom_endpoint_url: String,
}

impl Default for LocalVoiceConfig {
    fn default() -> Self {
        let default_model = if cfg!(all(target_os = "macos", target_arch = "aarch64")) {
            "f5-tts-mlx"
        } else {
            "f5-tts"
        };
        Self {
            enabled: false,
            mode: "managed".to_string(),
            active_model_id: default_model.to_string(),
            mirror: "huggingface".to_string(),
            idle_unload_minutes: 5,
            custom_endpoint_url: "http://127.0.0.1:9880".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalHardwareInfo {
    pub os: String,
    pub arch: String,
    pub cpu_brand: String,
    pub total_memory_gb: f64,
    pub is_apple_silicon: bool,
    pub recommended_model_id: String,
    pub accelerator_label: String,
    pub has_uv: bool,
    pub has_python: bool,
    pub has_ffmpeg: bool,
    pub data_dir: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalModelInfo {
    pub id: String,
    pub name: String,
    pub description_zh: String,
    pub description_en: String,
    pub size_label: String,
    pub tags_zh: Vec<String>,
    pub tags_en: Vec<String>,
    pub recommended: bool,
    pub managed_installable: bool,
    pub installed: bool,
    pub installed_bytes: u64,
    pub active: bool,
    pub platform_note_zh: String,
    pub platform_note_en: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalEngineStatus {
    pub state: String, // "running" | "idle" | "installing" | "error" | "disabled"
    pub endpoint_url: String,
    pub active_model_id: String,
    pub pid: Option<u32>,
    pub last_error: Option<String>,
    pub installing_model_id: Option<String>,
    pub install_progress: Option<u8>,
    pub install_message: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalInstallProgressPayload {
    pub model_id: String,
    pub percent: u8,
    pub stage: String,
    pub message: String,
    pub done: bool,
    pub error: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveLocalVoiceInput {
    pub name: String,
    pub locale: String,
    pub ref_text: String,
    pub audio_base64: String,
    #[serde(default = "default_audio_ext")]
    pub audio_ext: String,
    #[serde(default)]
    pub duration_secs: f64,
}

fn default_audio_ext() -> String {
    "wav".to_string()
}

pub struct ManagedProcess {
    #[cfg(desktop)]
    pub child: tokio::process::Child,
    pub pid: Option<u32>,
    pub model_id: String,
    pub port: u16,
    pub last_used: Instant,
}

pub struct ActiveMicRecording {
    #[cfg(desktop)]
    pub child: tokio::process::Child,
    pub wav_path: PathBuf,
    pub started_at: Instant,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MicRecordingResult {
    pub audio_base64: String,
    pub duration_secs: f64,
}

#[derive(Default)]
pub struct LocalRuntimeInner {
    pub process: Option<ManagedProcess>,
    pub mic_recording: Option<ActiveMicRecording>,
    pub last_error: Option<String>,
    pub installing_model_id: Option<String>,
    pub install_progress: Option<u8>,
    pub install_message: Option<String>,
}

#[derive(Clone, Default)]
pub struct LocalVoiceState {
    pub inner: Arc<Mutex<LocalRuntimeInner>>,
    pub active_requests: Arc<AtomicUsize>,
}

/// RAII guard that keeps the managed local TTS server alive while synthesis is running
/// and refreshes `last_used` once the request completes.
pub struct ActiveLocalRequestGuard {
    state: LocalVoiceState,
}

impl ActiveLocalRequestGuard {
    pub fn acquire(state: &LocalVoiceState) -> Self {
        state.active_requests.fetch_add(1, Ordering::SeqCst);
        Self {
            state: state.clone(),
        }
    }
}

impl Drop for ActiveLocalRequestGuard {
    fn drop(&mut self) {
        self.state.active_requests.fetch_sub(1, Ordering::SeqCst);
        if let Ok(mut guard) = self.state.inner.try_lock() {
            if let Some(proc) = guard.process.as_mut() {
                proc.last_used = Instant::now();
            }
        }
    }
}

pub fn local_voices_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    let dir = base.join("local-voices");
    std::fs::create_dir_all(&dir)
        .map_err(|e| format!("Failed to create local-voices dir: {e}"))?;
    Ok(dir)
}

pub fn local_tts_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    let dir = base.join("local-tts");
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create local-tts dir: {e}"))?;
    Ok(dir)
}

fn config_file_path(app: &AppHandle) -> Result<PathBuf, String> {
    Ok(local_tts_dir(app)?.join("config.json"))
}

pub fn load_config(app: &AppHandle) -> LocalVoiceConfig {
    let Ok(path) = config_file_path(app) else {
        return LocalVoiceConfig::default();
    };
    let Ok(raw) = std::fs::read_to_string(path) else {
        return LocalVoiceConfig::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn save_config(app: &AppHandle, config: &LocalVoiceConfig) -> Result<(), String> {
    let path = config_file_path(app)?;
    let raw = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Failed to serialize local voice config: {e}"))?;
    std::fs::write(path, raw).map_err(|e| format!("Failed to save local voice config: {e}"))
}

fn model_env_dir(base_dir: &Path, model_id: &str) -> PathBuf {
    base_dir.join("envs").join(model_id)
}

fn model_installed_marker(base_dir: &Path, model_id: &str) -> PathBuf {
    model_env_dir(base_dir, model_id).join(".installed.json")
}

fn venv_python_path(env_dir: &Path) -> PathBuf {
    if cfg!(windows) {
        env_dir.join("Scripts").join("python.exe")
    } else {
        env_dir.join("bin").join("python")
    }
}

fn find_executable(names: &[&str]) -> Option<PathBuf> {
    let mut search_dirs: Vec<PathBuf> = Vec::new();
    if let Ok(path_var) = std::env::var("PATH") {
        search_dirs.extend(std::env::split_paths(&path_var));
    }
    if let Ok(home) = std::env::var("HOME") {
        let h = PathBuf::from(home);
        search_dirs.push(h.join(".local/bin"));
        search_dirs.push(h.join(".cargo/bin"));
    }
    #[cfg(target_os = "macos")]
    {
        search_dirs.push(PathBuf::from("/opt/homebrew/bin"));
        search_dirs.push(PathBuf::from("/usr/local/bin"));
    }

    for name in names {
        for dir in &search_dirs {
            let candidate = dir.join(name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn dir_size_bytes(path: &Path) -> u64 {
    let Ok(read_dir) = std::fs::read_dir(path) else {
        return 0;
    };
    let mut total = 0u64;
    for entry in read_dir.flatten() {
        let p = entry.path();
        if let Ok(meta) = entry.metadata() {
            if meta.is_dir() {
                total = total.saturating_add(dir_size_bytes(&p));
            } else {
                total = total.saturating_add(meta.len());
            }
        }
    }
    total
}

pub fn detect_hardware_info(app: &AppHandle) -> LocalHardwareInfo {
    let os = std::env::consts::OS.to_string();
    let arch = std::env::consts::ARCH.to_string();
    let is_apple_silicon = os == "macos" && arch == "aarch64";

    let mut cpu_brand = format!("{os} ({arch})");
    let mut total_memory_gb = 8.0_f64;

    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = std::process::Command::new("sysctl")
            .args(["-n", "machdep.cpu.brand_string"])
            .output()
        {
            let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !s.is_empty() {
                cpu_brand = s;
            }
        }
        if let Ok(out) = std::process::Command::new("sysctl")
            .args(["-n", "hw.memsize"])
            .output()
        {
            if let Ok(bytes) = String::from_utf8_lossy(&out.stdout).trim().parse::<u64>() {
                total_memory_gb = (bytes as f64 / (1024.0 * 1024.0 * 1024.0) * 10.0).round() / 10.0;
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        if let Ok(cpuinfo) = std::fs::read_to_string("/proc/cpuinfo") {
            if let Some(line) = cpuinfo.lines().find(|l| l.starts_with("model name")) {
                if let Some((_, val)) = line.split_once(':') {
                    cpu_brand = val.trim().to_string();
                }
            }
        }
        if let Ok(meminfo) = std::fs::read_to_string("/proc/meminfo") {
            if let Some(line) = meminfo.lines().find(|l| l.starts_with("MemTotal:")) {
                if let Some(kb) = line
                    .split_whitespace()
                    .nth(1)
                    .and_then(|v| v.parse::<u64>().ok())
                {
                    total_memory_gb = (kb as f64 / (1024.0 * 1024.0) * 10.0).round() / 10.0;
                }
            }
        }
    }

    let recommended_model_id = if is_apple_silicon {
        "f5-tts-mlx".to_string()
    } else {
        "f5-tts".to_string()
    };

    let accelerator_label = if is_apple_silicon {
        "MLX (Apple Silicon)".to_string()
    } else if os == "windows" || os == "linux" {
        "CUDA / CPU".to_string()
    } else {
        "CPU".to_string()
    };

    let data_dir = local_tts_dir(app)
        .map(|p| p.display().to_string())
        .unwrap_or_default();

    LocalHardwareInfo {
        os,
        arch,
        cpu_brand,
        total_memory_gb,
        is_apple_silicon,
        recommended_model_id,
        accelerator_label,
        has_uv: find_executable(&["uv", "uv.exe"]).is_some(),
        has_python: find_executable(&["python3", "python", "python.exe"]).is_some(),
        has_ffmpeg: find_executable(&["ffmpeg", "ffmpeg.exe"]).is_some(),
        data_dir,
    }
}

pub fn build_model_catalog(app: &AppHandle, config: &LocalVoiceConfig) -> Vec<LocalModelInfo> {
    let base = local_tts_dir(app).unwrap_or_default();
    let is_apple_silicon =
        std::env::consts::OS == "macos" && std::env::consts::ARCH == "aarch64";

    let check_installed = |id: &str| -> (bool, u64) {
        let marker = model_installed_marker(&base, id);
        if marker.is_file() {
            let size = dir_size_bytes(&model_env_dir(&base, id));
            (true, size)
        } else {
            (false, 0)
        }
    };

    let (mlx_installed, mlx_bytes) = check_installed("f5-tts-mlx");
    let (f5_installed, f5_bytes) = check_installed("f5-tts");

    vec![
        LocalModelInfo {
            id: "f5-tts-mlx".to_string(),
            name: "F5-TTS MLX".to_string(),
            description_zh: "专为 Apple 芯片优化的零样本声音克隆引擎，5–15 秒干声即可复刻个人音色。当前仅支持中文与英文；日/韩/西/法等语种段落建议在编辑器里混排微软 Edge 音色。".to_string(),
            description_en: "Apple Silicon MLX-accelerated zero-shot voice cloning (5–15s sample). Supports Chinese & English only; use Microsoft Edge voices for Japanese, Korean, or other language blocks.".to_string(),
            size_label: "~514 MB (8-bit)".to_string(),
            tags_zh: vec!["Apple 芯片极速".to_string(), "仅支持中 / 英".to_string(), "零样本克隆".to_string()],
            tags_en: vec!["Apple Silicon MLX".to_string(), "ZH / EN Only".to_string(), "Zero-shot Clone".to_string()],
            recommended: is_apple_silicon,
            managed_installable: is_apple_silicon,
            installed: mlx_installed,
            installed_bytes: mlx_bytes,
            active: config.active_model_id == "f5-tts-mlx",
            platform_note_zh: if is_apple_silicon {
                "最适配当前 Mac 设备".to_string()
            } else {
                "仅支持 Apple Silicon (M1–M4) Mac".to_string()
            },
            platform_note_en: if is_apple_silicon {
                "Best match for this Mac".to_string()
            } else {
                "Requires Apple Silicon (M1–M4) Mac".to_string()
            },
        },
        LocalModelInfo {
            id: "f5-tts".to_string(),
            name: "F5-TTS (PyTorch)".to_string(),
            description_zh: "跨平台零样本声音克隆模型，支持 NVIDIA CUDA 显卡与 CPU 推理。当前仅支持中文与英文；其他语种段落可混排微软 Edge 音色。".to_string(),
            description_en: "Cross-platform PyTorch zero-shot voice cloning (CUDA & CPU). Supports Chinese & English only; mix with Edge voices for other languages.".to_string(),
            size_label: "~1.8 GB".to_string(),
            tags_zh: vec!["跨平台".to_string(), "仅支持中 / 英".to_string(), "CUDA / CPU".to_string()],
            tags_en: vec!["Cross-platform".to_string(), "ZH / EN Only".to_string(), "CUDA / CPU".to_string()],
            recommended: !is_apple_silicon,
            managed_installable: true,
            installed: f5_installed,
            installed_bytes: f5_bytes,
            active: config.active_model_id == "f5-tts",
            platform_note_zh: "支持 Windows / Linux / macOS".to_string(),
            platform_note_en: "Supports Windows / Linux / macOS".to_string(),
        },
        LocalModelInfo {
            id: "cosyvoice-2".to_string(),
            name: "CosyVoice 2 / 自定义服务".to_string(),
            description_zh: "高表现力中英混读克隆模型，可通过下方「自定义本地服务」接入外部运行的 CosyVoice / Fish-Speech / GPT-SoVITS。".to_string(),
            description_en: "Connect an external CosyVoice 2, Fish-Speech, or GPT-SoVITS HTTP server via Custom Endpoint below.".to_string(),
            size_label: "外部服务".to_string(),
            tags_zh: vec!["高表现力".to_string(), "自定义 HTTP".to_string()],
            tags_en: vec!["Expressive".to_string(), "Custom HTTP".to_string()],
            recommended: false,
            managed_installable: false,
            installed: false,
            installed_bytes: 0,
            active: config.mode == "custom",
            platform_note_zh: "通过自定义本地地址接入".to_string(),
            platform_note_en: "Connect via Custom Local Service".to_string(),
        },
    ]
}

// ---------------------------------------------------------------------------
// Local Voice Profile CRUD
// ---------------------------------------------------------------------------

pub fn list_voice_profiles_in_dir(dir: &Path) -> Vec<LocalVoiceProfile> {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut profiles = Vec::new();
    for entry in entries.flatten() {
        let meta_path = entry.path().join("meta.json");
        if let Ok(raw) = std::fs::read_to_string(&meta_path) {
            if let Ok(profile) = serde_json::from_str::<LocalVoiceProfile>(&raw) {
                if Path::new(&profile.ref_audio_path).is_file() {
                    profiles.push(profile);
                }
            }
        }
    }
    profiles.sort_by(|a, b| b.created_at_ms.cmp(&a.created_at_ms));
    profiles
}

pub fn list_voice_profiles(app: &AppHandle) -> Result<Vec<LocalVoiceProfile>, String> {
    let dir = local_voices_dir(app)?;
    Ok(list_voice_profiles_in_dir(&dir))
}

pub fn save_voice_profile(
    app: &AppHandle,
    input: SaveLocalVoiceInput,
) -> Result<LocalVoiceProfile, String> {
    let name = input.name.trim().to_string();
    if name.is_empty() {
        return Err("Voice name cannot be empty".to_string());
    }
    let ref_text = input.ref_text.trim().to_string();
    if ref_text.is_empty() {
        return Err("Reference transcript cannot be empty".to_string());
    }

    let raw_bytes = BASE64
        .decode(input.audio_base64.trim())
        .map_err(|e| format!("Invalid audio base64 payload: {e}"))?;
    if raw_bytes.len() < 1000 {
        return Err("Recorded audio is too short".to_string());
    }

    let id = format!(
        "v-{}",
        &uuid::Uuid::new_v4().to_string().replace('-', "")[..10]
    );
    let voices_root = local_voices_dir(app)?;
    let profile_dir = voices_root.join(&id);
    std::fs::create_dir_all(&profile_dir)
        .map_err(|e| format!("Failed to create voice profile folder: {e}"))?;

    let ext = input
        .audio_ext
        .trim()
        .trim_start_matches('.')
        .to_ascii_lowercase();
    let final_wav_path = profile_dir.join("ref.wav");

    if ext == "wav" || ext.is_empty() {
        std::fs::write(&final_wav_path, &raw_bytes)
            .map_err(|e| format!("Failed to write ref.wav: {e}"))?;
    } else {
        let raw_tmp_path = profile_dir.join(format!("source.{ext}"));
        std::fs::write(&raw_tmp_path, &raw_bytes)
            .map_err(|e| format!("Failed to write source audio: {e}"))?;

        if let Some(ffmpeg) = find_executable(&["ffmpeg", "ffmpeg.exe"]) {
            let out = std::process::Command::new(ffmpeg)
                .args([
                    "-y",
                    "-hide_banner",
                    "-loglevel",
                    "error",
                    "-i",
                    &raw_tmp_path.display().to_string(),
                    "-ar",
                    "24000",
                    "-ac",
                    "1",
                    "-c:a",
                    "pcm_s16le",
                    &final_wav_path.display().to_string(),
                ])
                .output()
                .map_err(|e| format!("Failed to run ffmpeg for audio normalization: {e}"))?;
            let _ = std::fs::remove_file(&raw_tmp_path);
            if !out.status.success() {
                let err_txt = String::from_utf8_lossy(&out.stderr);
                return Err(format!("Audio conversion failed: {err_txt}"));
            }
        } else {
            let _ = std::fs::rename(&raw_tmp_path, &final_wav_path);
        }
    }

    let ref_txt_path = profile_dir.join("ref.txt");
    std::fs::write(&ref_txt_path, &ref_text)
        .map_err(|e| format!("Failed to write ref.txt: {e}"))?;

    let wav_bytes = std::fs::read(&final_wav_path).unwrap_or_default();
    let mut hasher = Sha256::new();
    hasher.update(&wav_bytes);
    hasher.update(b"|");
    hasher.update(ref_text.as_bytes());
    let content_hash = hex::encode(hasher.finalize())[..16].to_string();

    let created_at_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64;

    let profile = LocalVoiceProfile {
        id,
        name,
        locale: if input.locale.trim().is_empty() {
            "zh-CN".to_string()
        } else {
            input.locale.trim().to_string()
        },
        ref_audio_path: final_wav_path.display().to_string(),
        ref_text,
        duration_secs: if input.duration_secs > 0.0 {
            (input.duration_secs * 10.0).round() / 10.0
        } else {
            estimate_wav_duration(&wav_bytes)
        },
        created_at_ms,
        content_hash,
    };

    let meta_json = serde_json::to_string_pretty(&profile)
        .map_err(|e| format!("Failed to serialize voice profile: {e}"))?;
    std::fs::write(profile_dir.join("meta.json"), meta_json)
        .map_err(|e| format!("Failed to write meta.json: {e}"))?;

    Ok(profile)
}

fn estimate_wav_duration(bytes: &[u8]) -> f64 {
    // Standard 24kHz 16-bit mono PCM WAV is 48,000 bytes/sec after 44-byte header.
    if bytes.len() <= 44 {
        return 0.0;
    }
    (((bytes.len() - 44) as f64) / 48000.0 * 10.0).round() / 10.0
}

pub fn delete_voice_profile(app: &AppHandle, voice_id: &str) -> Result<(), String> {
    let clean = voice_id.trim();
    if clean.is_empty() || clean.contains('/') || clean.contains('\\') || clean.contains("..") {
        return Err("Invalid voice id".to_string());
    }
    let dir = local_voices_dir(app)?.join(clean);
    if dir.exists() {
        std::fs::remove_dir_all(&dir)
            .map_err(|e| format!("Failed to delete voice profile: {e}"))?;
    }
    Ok(())
}

pub fn read_voice_profile_audio_base64(app: &AppHandle, voice_id: &str) -> Result<String, String> {
    let clean = voice_id.trim();
    if clean.is_empty() || clean.contains('/') || clean.contains('\\') || clean.contains("..") {
        return Err("Invalid voice id".to_string());
    }
    let path = local_voices_dir(app)?.join(clean).join("ref.wav");
    let bytes =
        std::fs::read(&path).map_err(|e| format!("Failed to read reference audio: {e}"))?;
    Ok(BASE64.encode(bytes))
}

// ---------------------------------------------------------------------------
// Managed Local Engine Lifecycle & Installation
// ---------------------------------------------------------------------------

pub async fn get_engine_status(app: &AppHandle, state: &LocalVoiceState) -> LocalEngineStatus {
    let cfg = load_config(app);
    let mut guard = state.inner.lock().await;

    // Reap exited child process if needed
    #[cfg(desktop)]
    if let Some(proc) = guard.process.as_mut() {
        if let Ok(Some(_)) = proc.child.try_wait() {
            guard.process = None;
        }
    }

    let endpoint_url = if cfg.mode == "custom" {
        cfg.custom_endpoint_url.clone()
    } else {
        let port = guard
            .process
            .as_ref()
            .map(|p| p.port)
            .unwrap_or(DEFAULT_MANAGED_PORT);
        format!("http://127.0.0.1:{port}")
    };

    let engine_state = if guard.installing_model_id.is_some() {
        "installing"
    } else if !cfg.enabled {
        "disabled"
    } else if cfg.mode == "custom" {
        "idle"
    } else if guard.process.is_some() {
        "running"
    } else if guard.last_error.is_some() {
        "error"
    } else {
        "idle"
    };

    LocalEngineStatus {
        state: engine_state.to_string(),
        endpoint_url,
        active_model_id: cfg.active_model_id,
        pid: guard.process.as_ref().and_then(|p| p.pid),
        last_error: guard.last_error.clone(),
        installing_model_id: guard.installing_model_id.clone(),
        install_progress: guard.install_progress,
        install_message: guard.install_message.clone(),
    }
}

#[cfg(desktop)]
pub async fn stop_managed_server(state: &LocalVoiceState) {
    let mut guard = state.inner.lock().await;
    if let Some(mut proc) = guard.process.take() {
        let _ = proc.child.kill().await;
    }
}

#[cfg(not(desktop))]
pub async fn stop_managed_server(_state: &LocalVoiceState) {}

#[cfg(desktop)]
pub async fn ensure_managed_server_running(
    app: &AppHandle,
    state: &LocalVoiceState,
    config: &LocalVoiceConfig,
) -> Result<String, String> {
    let base_dir = local_tts_dir(app)?;
    let model_id = config.active_model_id.clone();

    if !model_installed_marker(&base_dir, &model_id).is_file() {
        return Err(format!(
            "Local model '{model_id}' is not installed yet. Please download it in Settings -> Local Voice & Clone."
        ));
    }

    {
        let mut guard = state.inner.lock().await;
        if let Some(proc) = guard.process.as_mut() {
            if proc.model_id == model_id {
                if let Ok(None) = proc.child.try_wait() {
                    proc.last_used = Instant::now();
                    return Ok(format!("http://127.0.0.1:{}", proc.port));
                }
            }
            let _ = proc.child.kill().await;
            guard.process = None;
        }
    }

    let server_py = base_dir.join("server.py");
    std::fs::write(&server_py, MANAGED_SERVER_PY)
        .map_err(|e| format!("Failed to write managed server.py: {e}"))?;

    let env_dir = model_env_dir(&base_dir, &model_id);
    let python = venv_python_path(&env_dir);
    if !python.is_file() {
        return Err(format!(
            "Python environment for '{model_id}' is missing. Please reinstall the model in Settings."
        ));
    }

    let log_path = base_dir.join("server.log");
    let log_file = std::fs::OpenOptions::new()
        .create(true)
        .truncate(true)
        .write(true)
        .open(&log_path)
        .ok();
    let stderr_stdio = log_file
        .map(std::process::Stdio::from)
        .unwrap_or_else(std::process::Stdio::null);

    // Pick a guaranteed-free loopback port so stale processes or port conflicts never break startup.
    let port = std::net::TcpListener::bind("127.0.0.1:0")
        .and_then(|l| l.local_addr())
        .map(|addr| addr.port())
        .unwrap_or(DEFAULT_MANAGED_PORT);
    let mut cmd = tokio::process::Command::new(&python);
    cmd.arg(&server_py)
        .arg("--host")
        .arg("127.0.0.1")
        .arg("--port")
        .arg(port.to_string())
        .arg("--model-id")
        .arg(&model_id)
        .env("LOCAL_TTS_MODEL_ID", &model_id)
        .env("HF_HOME", base_dir.join("hf-cache"))
        .stdout(std::process::Stdio::null())
        .stderr(stderr_stdio);

    if config.mirror == "hf-mirror" {
        cmd.env("HF_ENDPOINT", "https://hf-mirror.com");
    }
    if let Some(ffmpeg) = find_executable(&["ffmpeg", "ffmpeg.exe"]) {
        cmd.env("LOCAL_TTS_FFMPEG", ffmpeg);
    }

    let child = cmd
        .spawn()
        .map_err(|e| format!("Failed to start local TTS engine: {e}"))?;
    let pid = child.id();

    {
        let mut guard = state.inner.lock().await;
        guard.last_error = None;
        guard.process = Some(ManagedProcess {
            child,
            pid,
            model_id: model_id.clone(),
            port,
            last_used: Instant::now(),
        });
    }

    let endpoint = format!("http://127.0.0.1:{port}");
    let client = LocalTtsClient::new();
    for _ in 0..60 {
        if client.health_check(&endpoint).await.is_ok() {
            return Ok(endpoint);
        }
        tokio::time::sleep(Duration::from_millis(250)).await;
    }

    stop_managed_server(state).await;
    let tail_log = std::fs::read_to_string(&log_path)
        .ok()
        .map(|s| {
            s.lines()
                .rev()
                .take(4)
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .collect::<Vec<_>>()
                .join(" | ")
        })
        .unwrap_or_default();
    let msg = if tail_log.trim().is_empty() {
        "Local TTS engine did not become healthy within 15 seconds.".to_string()
    } else {
        format!("Local TTS engine failed to start: {tail_log}")
    };
    {
        let mut guard = state.inner.lock().await;
        guard.last_error = Some(msg.clone());
    }
    Err(msg)
}

#[cfg(not(desktop))]
pub async fn ensure_managed_server_running(
    _app: &AppHandle,
    _state: &LocalVoiceState,
    _config: &LocalVoiceConfig,
) -> Result<String, String> {
    Err("Managed local TTS engine is only available on desktop.".to_string())
}

pub async fn build_local_synthesis_context(
    app: &AppHandle,
    state: &LocalVoiceState,
) -> Result<LocalSynthesisContext, String> {
    let cfg = load_config(app);
    if !cfg.enabled {
        return Err(
            "Local voice cloning is disabled. Enable it in Settings -> Local Voice & Clone."
                .to_string(),
        );
    }

    let endpoint_url = if cfg.mode == "custom" {
        let url = cfg.custom_endpoint_url.trim().to_string();
        if url.is_empty() {
            return Err("Custom local TTS endpoint URL is empty.".to_string());
        }
        url
    } else {
        ensure_managed_server_running(app, state, &cfg).await?
    };

    let profiles_list = list_voice_profiles(app)?;
    let profiles: HashMap<String, LocalVoiceProfile> = profiles_list
        .into_iter()
        .map(|p| (p.id.clone(), p))
        .collect();

    Ok(LocalSynthesisContext {
        endpoint_url,
        model_id: cfg.active_model_id,
        profiles,
    })
}

fn emit_install_progress(
    app: &AppHandle,
    model_id: &str,
    percent: u8,
    stage: &str,
    message: &str,
    done: bool,
    error: Option<String>,
) {
    let _ = app.emit(
        "local-tts-install-progress",
        LocalInstallProgressPayload {
            model_id: model_id.to_string(),
            percent,
            stage: stage.to_string(),
            message: message.to_string(),
            done,
            error,
        },
    );
}

#[cfg(desktop)]
pub async fn install_managed_model(
    app: &AppHandle,
    state: &LocalVoiceState,
    model_id: &str,
) -> Result<(), String> {
    let clean_id = model_id.trim().to_string();
    let pip_pkg = match clean_id.as_str() {
        "f5-tts-mlx" => "f5-tts-mlx",
        "f5-tts" => "f5-tts",
        _ => {
            return Err(format!(
                "Model '{clean_id}' does not support one-click managed install yet. Use Custom Local Service instead."
            ));
        }
    };

    {
        let mut guard = state.inner.lock().await;
        if guard.installing_model_id.is_some() {
            return Err("Another model installation is already in progress.".to_string());
        }
        guard.installing_model_id = Some(clean_id.clone());
        guard.install_progress = Some(5);
        guard.install_message = Some("Preparing isolated runtime environment...".to_string());
        guard.last_error = None;
    }

    let cfg = load_config(app);
    let base_dir = local_tts_dir(app)?;
    let env_dir = model_env_dir(&base_dir, &clean_id);
    std::fs::create_dir_all(&env_dir)
        .map_err(|e| format!("Failed to create model env dir: {e}"))?;

    emit_install_progress(
        app,
        &clean_id,
        10,
        "venv",
        "Creating isolated Python 3.11 runtime...",
        false,
        None,
    );

    let uv_bin = find_executable(&["uv", "uv.exe"]);
    let python_bin = find_executable(&["python3", "python", "python.exe"]);

    let install_result: Result<(), String> = async {
        // Step 1: create venv
        if let Some(ref uv) = uv_bin {
            let status = tokio::process::Command::new(uv)
                .args(["venv", "--python", "3.11", "--clear"])
                .arg(&env_dir)
                .output()
                .await
                .map_err(|e| format!("Failed to run uv venv: {e}"))?;
            if !status.status.success() {
                return Err(format!(
                    "uv venv failed: {}",
                    String::from_utf8_lossy(&status.stderr).trim()
                ));
            }
        } else if let Some(ref py) = python_bin {
            let status = tokio::process::Command::new(py)
                .args(["-m", "venv"])
                .arg(&env_dir)
                .output()
                .await
                .map_err(|e| format!("Failed to run python venv: {e}"))?;
            if !status.status.success() {
                return Err(format!(
                    "python -m venv failed: {}",
                    String::from_utf8_lossy(&status.stderr).trim()
                ));
            }
        } else {
            return Err("Neither `uv` nor `python3` was found on this machine. Please install `uv` (https://docs.astral.sh/uv/) or Python 3.11+.".to_string());
        }

        // Step 2: install package
        {
            let mut guard = state.inner.lock().await;
            guard.install_progress = Some(40);
            guard.install_message = Some(format!("Installing {pip_pkg} runtime dependencies..."));
        }
        emit_install_progress(
            app,
            &clean_id,
            40,
            "deps",
            &format!("Installing {pip_pkg} runtime dependencies..."),
            false,
            None,
        );

        let venv_py = venv_python_path(&env_dir);
        let mut pip_cmd = if let Some(ref uv) = uv_bin {
            let mut c = tokio::process::Command::new(uv);
            c.args(["pip", "install", "--python"])
                .arg(&venv_py)
                .arg(pip_pkg);
            c
        } else {
            let mut c = tokio::process::Command::new(&venv_py);
            c.args(["-m", "pip", "install", pip_pkg]);
            c
        };
        if cfg.mirror == "hf-mirror" {
            pip_cmd.env("PIP_INDEX_URL", "https://pypi.tuna.tsinghua.edu.cn/simple");
            pip_cmd.env("UV_INDEX_URL", "https://pypi.tuna.tsinghua.edu.cn/simple");
        }

        let pip_out = pip_cmd
            .output()
            .await
            .map_err(|e| format!("Failed to install {pip_pkg}: {e}"))?;
        if !pip_out.status.success() {
            return Err(format!(
                "Package install failed: {}",
                String::from_utf8_lossy(&pip_out.stderr).trim()
            ));
        }

        // Step 3: download model weights & verify import
        {
            let mut guard = state.inner.lock().await;
            guard.install_progress = Some(70);
            guard.install_message = Some("Downloading model weights (this may take a few minutes)...".to_string());
        }
        emit_install_progress(
            app,
            &clean_id,
            70,
            "weights",
            "Downloading model weights (this may take a few minutes)...",
            false,
            None,
        );

        let verify_script = if clean_id == "f5-tts-mlx" {
            "from f5_tts_mlx.cfm import F5TTS; F5TTS.from_pretrained('lucasnewman/f5-tts-mlx', quantization_bits=8); print('ok')"
        } else {
            "import f5_tts; print('ok')"
        };
        let mut verify_cmd = tokio::process::Command::new(&venv_py);
        verify_cmd
            .args(["-c", verify_script])
            .env("HF_HOME", base_dir.join("hf-cache"));
        if cfg.mirror == "hf-mirror" {
            verify_cmd.env("HF_ENDPOINT", "https://hf-mirror.com");
        }
        let verify_out = verify_cmd
            .output()
            .await
            .map_err(|e| format!("Model weight download / verification failed: {e}"))?;
        if !verify_out.status.success() {
            return Err(format!(
                "Model weight download failed: {}",
                String::from_utf8_lossy(&verify_out.stderr).trim()
            ));
        }

        let marker = serde_json::json!({
            "modelId": clean_id,
            "installedAtMs": SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_millis() as u64,
        });
        std::fs::write(
            model_installed_marker(&base_dir, &clean_id),
            serde_json::to_string_pretty(&marker).unwrap_or_default(),
        )
        .map_err(|e| format!("Failed to write install marker: {e}"))?;

        let mut updated_cfg = load_config(app);
        updated_cfg.enabled = true;
        updated_cfg.mode = "managed".to_string();
        updated_cfg.active_model_id = clean_id.clone();
        let _ = save_config(app, &updated_cfg);

        Ok(())
    }
    .await;

    {
        let mut guard = state.inner.lock().await;
        guard.installing_model_id = None;
        guard.install_progress = None;
        guard.install_message = None;
        if let Err(ref e) = install_result {
            guard.last_error = Some(e.clone());
        }
    }

    match install_result {
        Ok(()) => {
            emit_install_progress(app, &clean_id, 100, "done", "Installed and ready!", true, None);
            Ok(())
        }
        Err(err) => {
            emit_install_progress(app, &clean_id, 0, "error", &err, true, Some(err.clone()));
            Err(err)
        }
    }
}

#[cfg(not(desktop))]
pub async fn install_managed_model(
    _app: &AppHandle,
    _state: &LocalVoiceState,
    _model_id: &str,
) -> Result<(), String> {
    Err("Managed model installation is only supported on desktop.".to_string())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalModelStorageStats {
    pub models_dir: String,
    pub total_bytes: u64,
    pub weights_bytes: u64,
    pub envs_bytes: u64,
}

pub fn get_local_model_storage_stats(app: &AppHandle) -> LocalModelStorageStats {
    let Ok(base) = local_tts_dir(app) else {
        return LocalModelStorageStats {
            models_dir: String::new(),
            total_bytes: 0,
            weights_bytes: 0,
            envs_bytes: 0,
        };
    };
    let weights_bytes = dir_size_bytes(&base.join("hf-cache"));
    let envs_bytes = dir_size_bytes(&base.join("envs"));
    LocalModelStorageStats {
        models_dir: base.display().to_string(),
        total_bytes: weights_bytes.saturating_add(envs_bytes),
        weights_bytes,
        envs_bytes,
    }
}

pub async fn clear_local_model_cache(
    app: &AppHandle,
    state: &LocalVoiceState,
    include_envs: bool,
) -> Result<LocalModelStorageStats, String> {
    stop_managed_server(state).await;
    let base = local_tts_dir(app)?;
    let hf_cache = base.join("hf-cache");
    if hf_cache.exists() {
        std::fs::remove_dir_all(&hf_cache)
            .map_err(|e| format!("Failed to clear model weights cache: {e}"))?;
    }
    if include_envs {
        let envs_dir = base.join("envs");
        if envs_dir.exists() {
            std::fs::remove_dir_all(&envs_dir)
                .map_err(|e| format!("Failed to clear local model runtimes: {e}"))?;
        }
    }
    Ok(get_local_model_storage_stats(app))
}

pub async fn uninstall_managed_model(
    app: &AppHandle,
    state: &LocalVoiceState,
    model_id: &str,
) -> Result<(), String> {
    let clean = model_id.trim();
    if clean.is_empty() || clean.contains('/') || clean.contains('\\') || clean.contains("..") {
        return Err("Invalid model id".to_string());
    }
    stop_managed_server(state).await;
    let base_dir = local_tts_dir(app)?;
    let env_dir = model_env_dir(&base_dir, clean);
    if env_dir.exists() {
        std::fs::remove_dir_all(&env_dir)
            .map_err(|e| format!("Failed to uninstall model environment: {e}"))?;
    }

    // Also remove this model's downloaded weights in hf-cache so disk space is actually reclaimed.
    let hf_hub = base_dir.join("hf-cache").join("hub");
    if clean == "f5-tts-mlx" {
        for repo_dir in [
            "models--lucasnewman--f5-tts-mlx",
            "models--lucasnewman--vocos-mel-24khz",
        ] {
            let target = hf_hub.join(repo_dir);
            if target.exists() {
                let _ = std::fs::remove_dir_all(&target);
            }
        }
    }

    // If no managed model environments remain, clean up the entire hf-cache folder too.
    let envs_root = base_dir.join("envs");
    let any_remaining = std::fs::read_dir(&envs_root)
        .ok()
        .map(|mut rd| rd.any(|e| e.ok().is_some_and(|x| x.path().join(".installed.json").is_file())))
        .unwrap_or(false);
    if !any_remaining {
        let hf_cache = base_dir.join("hf-cache");
        if hf_cache.exists() {
            let _ = std::fs::remove_dir_all(&hf_cache);
        }
    }

    Ok(())
}

/// Open OS system microphone privacy settings directly.
pub fn open_microphone_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone")
            .spawn()
            .map_err(|e| format!("Failed to open macOS Microphone Settings: {e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "ms-settings:privacy-microphone"])
            .spawn()
            .map_err(|e| format!("Failed to open Windows Microphone Settings: {e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("gnome-control-center")
            .arg("sound")
            .spawn();
        return Ok(());
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        Err("Opening microphone settings is only supported on desktop.".to_string())
    }
}

#[cfg(desktop)]
pub async fn start_mic_recording(state: &LocalVoiceState) -> Result<(), String> {
    let ffmpeg = find_executable(&["ffmpeg", "ffmpeg.exe"]).ok_or_else(|| {
        "未检测到 ffmpeg，无法使用原生麦克风录音。你可以安装 ffmpeg（brew install ffmpeg）或直接导入本地 WAV/MP3 文件。".to_string()
    })?;

    // Cancel any leftover recording
    {
        let mut guard = state.inner.lock().await;
        if let Some(mut old) = guard.mic_recording.take() {
            let _ = old.child.kill().await;
            let _ = std::fs::remove_file(&old.wav_path);
        }
    }

    let wav_path = std::env::temp_dir().join(format!(
        "ttvs-mic-{}-{}.wav",
        std::process::id(),
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_millis()
    ));

    let mut cmd = tokio::process::Command::new(&ffmpeg);
    cmd.args(["-y", "-hide_banner", "-loglevel", "error"]);

    #[cfg(target_os = "macos")]
    {
        cmd.args(["-f", "avfoundation", "-i", ":default"]);
    }
    #[cfg(target_os = "linux")]
    {
        cmd.args(["-f", "pulse", "-i", "default"]);
    }
    #[cfg(target_os = "windows")]
    {
        cmd.args(["-f", "dshow", "-i", "audio=default"]);
    }

    cmd.args([
        "-t",
        "20",
        "-ar",
        "24000",
        "-ac",
        "1",
        "-c:a",
        "pcm_s16le",
    ])
    .arg(&wav_path)
    .stdin(std::process::Stdio::piped())
    .stdout(std::process::Stdio::null())
    .stderr(std::process::Stdio::piped());

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Failed to launch microphone recorder: {e}"))?;

    // Wait briefly to catch immediate permission denial or missing mic device
    tokio::time::sleep(Duration::from_millis(280)).await;
    if let Ok(Some(_)) = child.try_wait() {
        let mut err_buf = String::new();
        if let Some(mut stderr) = child.stderr.take() {
            use tokio::io::AsyncReadExt;
            let _ = stderr.read_to_string(&mut err_buf).await;
        }
        let _ = std::fs::remove_file(&wav_path);
        let detail = err_buf.trim();
        return Err(if detail.is_empty() {
            "麦克风权限未开启或未检测到输入设备。请点击下方「打开麦克风权限设置」授权后重试。".to_string()
        } else {
            format!("麦克风录制启动失败（可能需要授权麦克风权限）：{detail}")
        });
    }

    let mut guard = state.inner.lock().await;
    guard.mic_recording = Some(ActiveMicRecording {
        child,
        wav_path,
        started_at: Instant::now(),
    });
    Ok(())
}

#[cfg(not(desktop))]
pub async fn start_mic_recording(_state: &LocalVoiceState) -> Result<(), String> {
    Err("Native microphone recording is only supported on desktop.".to_string())
}

#[cfg(desktop)]
pub async fn stop_mic_recording(state: &LocalVoiceState) -> Result<MicRecordingResult, String> {
    let mut active = {
        let mut guard = state.inner.lock().await;
        guard
            .mic_recording
            .take()
            .ok_or_else(|| "No active microphone recording".to_string())?
    };

    // Ask ffmpeg to finalize WAV header cleanly via 'q\n'
    if let Some(mut stdin) = active.child.stdin.take() {
        use tokio::io::AsyncWriteExt;
        let _ = stdin.write_all(b"q\n").await;
        let _ = stdin.flush().await;
    }

    let wait_res = tokio::time::timeout(Duration::from_secs(3), active.child.wait()).await;
    if wait_res.is_err() {
        let _ = active.child.kill().await;
    }

    let wav_bytes = std::fs::read(&active.wav_path).map_err(|e| {
        format!("Failed to read recorded audio (microphone may be blocked by OS permissions): {e}")
    })?;
    let _ = std::fs::remove_file(&active.wav_path);

    if wav_bytes.len() < 2000 {
        return Err("录音过短或未采集到声音，请检查系统麦克风权限后重试。".to_string());
    }

    let duration_secs = estimate_wav_duration(&wav_bytes)
        .max((active.started_at.elapsed().as_secs_f64() * 10.0).round() / 10.0);

    Ok(MicRecordingResult {
        audio_base64: BASE64.encode(&wav_bytes),
        duration_secs,
    })
}

#[cfg(not(desktop))]
pub async fn stop_mic_recording(_state: &LocalVoiceState) -> Result<MicRecordingResult, String> {
    Err("Native microphone recording is only supported on desktop.".to_string())
}

/// Spawns a lightweight background loop that stops the managed local server after
/// `idle_unload_minutes` of inactivity to reclaim RAM/VRAM.
#[cfg(desktop)]
pub fn spawn_idle_reaper(app: AppHandle, state: LocalVoiceState) {
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_secs(30)).await;
            if state.active_requests.load(Ordering::Relaxed) > 0 {
                continue;
            }
            let cfg = load_config(&app);
            if cfg.idle_unload_minutes == 0 {
                continue;
            }
            let max_idle = Duration::from_secs(cfg.idle_unload_minutes * 60);
            let mut guard = state.inner.lock().await;
            if let Some(proc) = guard.process.as_mut() {
                if proc.last_used.elapsed() >= max_idle {
                    let _ = proc.child.kill().await;
                    guard.process = None;
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_config_roundtrips_json() {
        let cfg = LocalVoiceConfig::default();
        let raw = serde_json::to_string(&cfg).expect("serialize");
        let parsed: LocalVoiceConfig = serde_json::from_str(&raw).expect("deserialize");
        assert_eq!(parsed.mode, "managed");
        assert_eq!(parsed.mirror, "huggingface");
        assert_eq!(parsed.idle_unload_minutes, 5);
    }
}
