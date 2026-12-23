use std::path::PathBuf;
use std::sync::{
    atomic::{AtomicBool, AtomicI32, AtomicU64, Ordering},
    Arc, Mutex as StdMutex,
};
#[cfg(target_os = "macos")]
use std::time::{Duration, Instant};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
#[cfg(desktop)]
use tauri::{Emitter, LogicalPosition, LogicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
#[cfg(target_os = "macos")]
use tauri::PhysicalPosition;

#[cfg(desktop)]
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

pub const QUICK_READ_WINDOW_LABEL: &str = "quick-read";

fn default_playback_speed() -> f64 {
    1.0
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickReadSettings {
    pub enabled: bool,
    /// "direct" (click orb -> synthesize & play immediately) or "menu" (click orb -> open action menu)
    pub click_mode: String,
    pub shortcut_enabled: bool,
    pub shortcut: String,
    pub auto_detect_language: bool,
    pub zh_voice: String,
    pub en_voice: String,
    pub ja_voice: String,
    pub ko_voice: String,
    pub rate: String,
    #[serde(default = "default_playback_speed")]
    pub playback_speed: f64,
    pub auto_save_history: bool,
    pub close_to_tray: bool,
    pub theme: String,
}

impl Default for QuickReadSettings {
    fn default() -> Self {
        Self {
            enabled: true,
            click_mode: "direct".to_string(),
            shortcut_enabled: true,
            shortcut: "Alt+S".to_string(),
            auto_detect_language: true,
            zh_voice: "zh-CN-XiaoxiaoNeural".to_string(),
            en_voice: "en-US-AvaMultilingualNeural".to_string(),
            ja_voice: "ja-JP-NanamiNeural".to_string(),
            ko_voice: "ko-KR-SunHiNeural".to_string(),
            rate: "+0%".to_string(),
            playback_speed: 1.0,
            auto_save_history: true,
            close_to_tray: true,
            theme: "monochrome".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickReadPermissionStatus {
    pub platform: String,
    pub accessibility_granted: bool,
    pub monitor_running: bool,
    pub shortcut_registered: bool,
    pub shortcut_error: Option<String>,
    pub executable_path: String,
    pub is_dev_build: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickReadSelectionPayload {
    pub id: String,
    pub text: String,
    pub trigger: String,
    pub auto_play: bool,
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuickReadClipPayload {
    pub text: String,
    pub voice: String,
    pub detected_lang: String,
    pub focus_main: bool,
    pub auto_synthesize: bool,
}

#[derive(Clone)]
pub struct QuickReadState {
    pub settings: Arc<StdMutex<QuickReadSettings>>,
    pub monitor_running: Arc<AtomicBool>,
    pub orb_busy_playing: Arc<AtomicBool>,
    pub orb_opened_from_external: Arc<AtomicBool>,
    pub orb_visible: Arc<AtomicBool>,
    pub main_focused: Arc<AtomicBool>,
    pub allow_main_focus_once: Arc<AtomicBool>,
    pub last_orb_interaction_ms: Arc<AtomicU64>,
    pub previous_frontmost_pid: Arc<AtomicI32>,
    pub escape_shortcut_registered: Arc<AtomicBool>,
    pub shortcut_registered: Arc<AtomicBool>,
    pub shortcut_error: Arc<StdMutex<Option<String>>>,
    pub active_shortcut: Arc<StdMutex<Option<String>>>,
    pub latest_selection: Arc<StdMutex<Option<QuickReadSelectionPayload>>>,
}

fn now_epoch_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

impl QuickReadState {
    pub fn new(initial_settings: QuickReadSettings) -> Self {
        Self {
            settings: Arc::new(StdMutex::new(initial_settings)),
            monitor_running: Arc::new(AtomicBool::new(false)),
            orb_busy_playing: Arc::new(AtomicBool::new(false)),
            orb_opened_from_external: Arc::new(AtomicBool::new(false)),
            orb_visible: Arc::new(AtomicBool::new(false)),
            main_focused: Arc::new(AtomicBool::new(true)),
            allow_main_focus_once: Arc::new(AtomicBool::new(false)),
            last_orb_interaction_ms: Arc::new(AtomicU64::new(0)),
            previous_frontmost_pid: Arc::new(AtomicI32::new(0)),
            escape_shortcut_registered: Arc::new(AtomicBool::new(false)),
            shortcut_registered: Arc::new(AtomicBool::new(false)),
            shortcut_error: Arc::new(StdMutex::new(None)),
            active_shortcut: Arc::new(StdMutex::new(None)),
            latest_selection: Arc::new(StdMutex::new(None)),
        }
    }

    pub fn mark_orb_interaction(&self) {
        self.last_orb_interaction_ms
            .store(now_epoch_ms(), Ordering::Relaxed);
    }

    pub fn is_recent_orb_interaction(&self, within_ms: u64) -> bool {
        let last = self.last_orb_interaction_ms.load(Ordering::Relaxed);
        if last == 0 {
            return false;
        }
        now_epoch_ms().saturating_sub(last) <= within_ms
    }

    pub fn mark_allow_main_focus(&self) {
        self.allow_main_focus_once.store(true, Ordering::SeqCst);
        self.orb_opened_from_external
            .store(false, Ordering::Relaxed);
        self.previous_frontmost_pid.store(0, Ordering::Relaxed);
    }

    pub fn get_latest_selection(&self) -> Option<QuickReadSelectionPayload> {
        self.latest_selection
            .lock()
            .ok()
            .and_then(|g| g.clone())
    }

    pub fn set_latest_selection(&self, payload: Option<QuickReadSelectionPayload>) {
        if let Ok(mut guard) = self.latest_selection.lock() {
            *guard = payload;
        }
    }

    pub fn get_settings(&self) -> QuickReadSettings {
        self.settings
            .lock()
            .map(|s| s.clone())
            .unwrap_or_default()
    }

    pub fn set_settings(&self, next: QuickReadSettings) {
        if let Ok(mut guard) = self.settings.lock() {
            *guard = next;
        }
    }

    pub fn permission_status(&self) -> QuickReadPermissionStatus {
        let platform = if cfg!(target_os = "macos") {
            "macos"
        } else if cfg!(target_os = "windows") {
            "windows"
        } else {
            "linux"
        };

        let executable_path = std::env::current_exe()
            .map(|p| p.display().to_string())
            .unwrap_or_default();

        QuickReadPermissionStatus {
            platform: platform.to_string(),
            accessibility_granted: is_accessibility_trusted(),
            monitor_running: self.monitor_running.load(Ordering::Relaxed),
            shortcut_registered: self.shortcut_registered.load(Ordering::Relaxed),
            shortcut_error: self
                .shortcut_error
                .lock()
                .ok()
                .and_then(|e| e.clone()),
            executable_path,
            is_dev_build: cfg!(debug_assertions),
        }
    }
}

fn settings_file_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join("quick-read-settings.json"))
}

pub fn load_persisted_settings(app: &AppHandle) -> QuickReadSettings {
    if let Some(path) = settings_file_path(app) {
        if let Ok(raw) = std::fs::read_to_string(path) {
            if let Ok(parsed) = serde_json::from_str::<QuickReadSettings>(&raw) {
                return parsed;
            }
        }
    }
    QuickReadSettings::default()
}

pub fn save_persisted_settings(app: &AppHandle, settings: &QuickReadSettings) {
    if let Some(path) = settings_file_path(app) {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        if let Ok(json) = serde_json::to_string_pretty(settings) {
            let _ = std::fs::write(path, json);
        }
    }
}

#[cfg(desktop)]
pub fn ensure_quick_read_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    if let Some(win) = app.get_webview_window(QUICK_READ_WINDOW_LABEL) {
        return Ok(win);
    }

    let builder = WebviewWindowBuilder::new(
        app,
        QUICK_READ_WINDOW_LABEL,
        WebviewUrl::App("index.html?window=quick-read".into()),
    )
    .title("Quick Read")
    .inner_size(144.0, 52.0)
    .resizable(false)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .focused(false)
    .focusable(false)
    .accept_first_mouse(true)
    .visible(false);

    let win = builder
        .build()
        .map_err(|e| format!("Failed to create quick-read window: {e}"))?;

    let _ = win.set_visible_on_all_workspaces(true);
    #[cfg(target_os = "macos")]
    macos::configure_orb_as_nonactivating_panel(&win);
    Ok(win)
}

#[cfg(desktop)]
pub fn show_quick_read_orb(
    app: &AppHandle,
    text: String,
    trigger: &str,
    auto_play: bool,
    cursor_x: f64,
    cursor_y: f64,
) -> Result<(), String> {
    let trimmed = text.trim().to_string();
    if trimmed.is_empty() {
        return Ok(());
    }

    let (init_w, init_h) = if auto_play {
        (244.0, 54.0)
    } else if trigger == "shortcut" {
        (232.0, 248.0)
    } else {
        (144.0, 52.0)
    };

    let payload = QuickReadSelectionPayload {
        id: format!("qr-{}", uuid::Uuid::new_v4()),
        text: trimmed,
        trigger: trigger.to_string(),
        auto_play,
        x: cursor_x,
        y: cursor_y,
    };

    if let Some(qr_state) = app.try_state::<QuickReadState>() {
        let is_external = trigger != "demo";
        qr_state.orb_visible.store(true, Ordering::Relaxed);
        if is_external {
            #[cfg(target_os = "macos")]
            {
                let pid = macos::get_external_frontmost_pid();
                if pid > 0 {
                    qr_state.previous_frontmost_pid.store(pid, Ordering::Relaxed);
                    qr_state
                        .orb_opened_from_external
                        .store(true, Ordering::Relaxed);
                } else {
                    qr_state
                        .orb_opened_from_external
                        .store(false, Ordering::Relaxed);
                }
            }
            #[cfg(not(target_os = "macos"))]
            qr_state
                .orb_opened_from_external
                .store(true, Ordering::Relaxed);
        } else {
            qr_state
                .orb_opened_from_external
                .store(false, Ordering::Relaxed);
            qr_state.previous_frontmost_pid.store(0, Ordering::Relaxed);
        }
        qr_state.set_latest_selection(Some(payload.clone()));
    }

    let app_handle = app.clone();
    let payload_for_emit = payload.clone();
    let _ = app.run_on_main_thread(move || {
        if let Ok(win) = ensure_quick_read_window(&app_handle) {
            position_and_size_orb(&win, cursor_x, cursor_y, init_w, init_h);
            show_window_without_activating(&win);
        }
        if let Some(qr_state) = app_handle.try_state::<QuickReadState>() {
            register_escape_dismiss_shortcut(&app_handle, &qr_state);
        }
        let _ = app_handle.emit_to(QUICK_READ_WINDOW_LABEL, "quick-read:selection", payload_for_emit);
    });
    Ok(())
}

#[cfg(desktop)]
pub fn show_quick_read_notice(
    app: &AppHandle,
    message: String,
    cursor_x: f64,
    cursor_y: f64,
) -> Result<(), String> {
    if let Some(qr_state) = app.try_state::<QuickReadState>() {
        qr_state.orb_visible.store(true, Ordering::Relaxed);
        #[cfg(target_os = "macos")]
        {
            let pid = macos::get_external_frontmost_pid();
            if pid > 0 {
                qr_state.previous_frontmost_pid.store(pid, Ordering::Relaxed);
                qr_state
                    .orb_opened_from_external
                    .store(true, Ordering::Relaxed);
            }
        }
    }

    let app_handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Ok(win) = ensure_quick_read_window(&app_handle) {
            position_and_size_orb(&win, cursor_x, cursor_y, 320.0, 56.0);
            show_window_without_activating(&win);
        }
        if let Some(qr_state) = app_handle.try_state::<QuickReadState>() {
            register_escape_dismiss_shortcut(&app_handle, &qr_state);
        }
        let _ = app_handle.emit_to(QUICK_READ_WINDOW_LABEL, "quick-read:notice", message);
    });
    Ok(())
}

#[cfg(desktop)]
fn register_escape_dismiss_shortcut(app: &AppHandle, state: &QuickReadState) {
    if state
        .escape_shortcut_registered
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return;
    }

    let app_h = app.clone();
    let st = state.clone();
    let gs = app.global_shortcut();
    if gs
        .on_shortcut("Escape", move |_app, _shortcut, event| {
            if event.state != ShortcutState::Pressed {
                return;
            }
            let _ = app_h.emit_to(QUICK_READ_WINDOW_LABEL, "quick-read:dismiss", ());
            hide_orb_without_activating_main(&app_h, &st);
        })
        .is_err()
    {
        state
            .escape_shortcut_registered
            .store(false, Ordering::SeqCst);
    }
}

#[cfg(desktop)]
fn unregister_escape_dismiss_shortcut(app: &AppHandle, state: &QuickReadState) {
    if state
        .escape_shortcut_registered
        .swap(false, Ordering::SeqCst)
    {
        let _ = app.global_shortcut().unregister("Escape");
    }
}

/// Convert platform cursor coordinates into clamped logical coordinates on the monitor
/// that actually contains the cursor (not the monitor where the orb was previously dragged).
#[cfg(desktop)]
fn resolve_orb_logical_position(
    win: &WebviewWindow,
    raw_cursor_x: f64,
    raw_cursor_y: f64,
    win_w: f64,
    win_h: f64,
) -> (f64, f64) {
    let monitors = win.available_monitors().unwrap_or_default();

    // Find the monitor that actually contains the cursor.
    // On macOS, CGEventGetLocation is already in global logical points;
    // on Windows, GetCursorPos is in physical pixels matching monitor.position()/size().
    let target_mon = monitors.iter().find(|mon| {
        let m_scale = mon.scale_factor().max(0.5);
        let m_pos = mon.position();
        let m_size = mon.size();
        if cfg!(target_os = "windows") {
            let x = raw_cursor_x;
            let y = raw_cursor_y;
            let left = m_pos.x as f64;
            let top = m_pos.y as f64;
            let right = left + m_size.width as f64;
            let bottom = top + m_size.height as f64;
            x >= left && x < right && y >= top && y < bottom
        } else {
            let left = m_pos.x as f64 / m_scale;
            let top = m_pos.y as f64 / m_scale;
            let right = left + m_size.width as f64 / m_scale;
            let bottom = top + m_size.height as f64 / m_scale;
            raw_cursor_x >= left
                && raw_cursor_x < right
                && raw_cursor_y >= top
                && raw_cursor_y < bottom
        }
    });

    let scale = target_mon
        .map(|m| m.scale_factor().max(0.5))
        .unwrap_or_else(|| win.scale_factor().unwrap_or(1.0).max(0.5));

    let (cx, cy) = if cfg!(target_os = "windows") {
        (raw_cursor_x / scale, raw_cursor_y / scale)
    } else {
        (raw_cursor_x, raw_cursor_y)
    };

    let mut tx = cx + 12.0;
    let mut ty = cy - 54.0;

    if let Some(mon) = target_mon {
        let m_scale = mon.scale_factor().max(0.5);
        let m_pos = mon.position();
        let m_size = mon.size();
        let min_x = m_pos.x as f64 / m_scale + 12.0;
        let min_y = m_pos.y as f64 / m_scale + 28.0;
        let max_x = (m_pos.x as f64 + m_size.width as f64) / m_scale - win_w - 12.0;
        let max_y = (m_pos.y as f64 + m_size.height as f64) / m_scale - win_h - 12.0;
        if max_x >= min_x {
            tx = tx.clamp(min_x, max_x);
        }
        if max_y >= min_y {
            ty = ty.clamp(min_y, max_y);
        }
    } else {
        tx = tx.max(16.0);
        ty = ty.max(32.0);
    }

    (tx, ty)
}

#[cfg(desktop)]
fn position_and_size_orb(
    win: &WebviewWindow,
    raw_cursor_x: f64,
    raw_cursor_y: f64,
    win_w: f64,
    win_h: f64,
) {
    #[cfg(target_os = "macos")]
    {
        if macos::position_and_size_orb_near_cursor(win, raw_cursor_x, raw_cursor_y, win_w, win_h) {
            return;
        }
    }
    let (tx, ty) = resolve_orb_logical_position(win, raw_cursor_x, raw_cursor_y, win_w, win_h);
    let _ = win.set_size(LogicalSize::new(win_w, win_h));
    let _ = win.set_position(LogicalPosition::new(tx, ty));
}

#[cfg(desktop)]
pub fn resize_orb_window(win: &WebviewWindow, width: f64, height: f64) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        if macos::resize_orb_preserving_top_left(win, width, height) {
            return Ok(());
        }
    }
    win.set_size(LogicalSize::new(width, height))
        .map_err(|e| format!("Failed to resize quick-read window: {e}"))
}

#[cfg(desktop)]
fn show_window_without_activating(win: &WebviewWindow) {
    #[cfg(target_os = "macos")]
    {
        if macos::show_orb_window_without_activating(win) {
            return;
        }
    }
    #[cfg(target_os = "windows")]
    {
        if windows_impl::show_orb_window_without_activating(win) {
            return;
        }
    }
    let _ = win.show();
}

#[cfg(not(desktop))]
pub fn show_quick_read_orb(
    _app: &AppHandle,
    _text: String,
    _trigger: &str,
    _auto_play: bool,
    _cursor_x: f64,
    _cursor_y: f64,
) -> Result<(), String> {
    Ok(())
}

#[cfg(desktop)]
pub fn sync_global_shortcut(app: &AppHandle, state: &QuickReadState) {
    let settings = state.get_settings();
    let gs = app.global_shortcut();

    // Unregister previous shortcut if any
    if let Ok(mut prev_guard) = state.active_shortcut.lock() {
        if let Some(prev) = prev_guard.take() {
            let _ = gs.unregister(prev.as_str());
        }
    }
    state.shortcut_registered.store(false, Ordering::Relaxed);
    if let Ok(mut err) = state.shortcut_error.lock() {
        *err = None;
    }

    if !settings.shortcut_enabled || settings.shortcut.trim().is_empty() {
        return;
    }

    let shortcut_str = settings.shortcut.trim().to_string();
    let app_handle = app.clone();
    let state_for_cb = state.clone();

    match gs.on_shortcut(shortcut_str.as_str(), move |_app, _shortcut, event| {
        if event.state != ShortcutState::Pressed {
            return;
        }
        let app_h = app_handle.clone();
        let st = state_for_cb.clone();
        std::thread::spawn(move || {
            let (cx, cy) = get_cursor_position().unwrap_or((360.0, 220.0));
            if let Some(text) = capture_selected_text_for_shortcut() {
                let auto_play = st.get_settings().click_mode != "menu";
                let _ = show_quick_read_orb(&app_h, text, "shortcut", auto_play, cx, cy);
            } else {
                let msg = if !is_accessibility_trusted() {
                    "快捷键已触发：请先授权「辅助功能」，或先 ⌘C 复制文字后再按快捷键".to_string()
                } else {
                    "未检测到选中文字，请先划选或复制文本".to_string()
                };
                let _ = show_quick_read_notice(&app_h, msg, cx, cy);
            }
        });
    }) {
        Ok(()) => {
            state.shortcut_registered.store(true, Ordering::Relaxed);
            if let Ok(mut prev_guard) = state.active_shortcut.lock() {
                *prev_guard = Some(shortcut_str);
            }
        }
        Err(e) => {
            if let Ok(mut err) = state.shortcut_error.lock() {
                *err = Some(e.to_string());
            }
        }
    }
}

/// Start platform selection monitor if permitted.
/// Even when Trigger 1 (auto-popup on selection) is disabled, the monitor still handles Esc dismissal
/// while checking `settings.enabled` before popping up on mouse selection.
#[cfg(desktop)]
pub fn maybe_start_selection_monitor(app: &AppHandle, state: &QuickReadState) {
    if state.monitor_running.load(Ordering::Relaxed) {
        return;
    }
    if !is_accessibility_trusted() {
        return;
    }

    #[cfg(target_os = "macos")]
    {
        macos::spawn_selection_monitor(app.clone(), state.clone());
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
    }
}

pub fn is_accessibility_trusted() -> bool {
    #[cfg(target_os = "macos")]
    {
        macos::is_accessibility_trusted()
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

pub fn request_accessibility_permission() -> bool {
    #[cfg(target_os = "macos")]
    {
        macos::request_accessibility_permission()
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

pub fn hide_orb_without_activating_main(app: &AppHandle, state: &QuickReadState) {
    state.mark_orb_interaction();
    state.orb_busy_playing.store(false, Ordering::Relaxed);
    state.orb_visible.store(false, Ordering::Relaxed);
    let from_external = state.orb_opened_from_external.swap(false, Ordering::Relaxed);
    let prev_pid = state.previous_frontmost_pid.swap(0, Ordering::Relaxed);

    #[cfg(desktop)]
    {
        let app_handle = app.clone();
        let st = state.clone();
        let _ = app.run_on_main_thread(move || {
            unregister_escape_dismiss_shortcut(&app_handle, &st);
            if let Some(win) = app_handle.get_webview_window(QUICK_READ_WINDOW_LABEL) {
                let _ = win.hide();
            }
            #[cfg(target_os = "macos")]
            if from_external && prev_pid > 0 {
                if let Some(main_win) = app_handle.get_webview_window("main") {
                    if main_win.is_visible().unwrap_or(false) {
                        macos::order_window_back(&main_win);
                    }
                }
                macos::activate_app_by_pid(prev_pid);
            }
        });
    }
    #[cfg(not(desktop))]
    let _ = (app, from_external, prev_pid);
}

/// Keep the main studio window in the background while the user interacts with buttons
/// on the floating Quick Read orb (e.g. speed toggle, play/pause, menu) from an external app.
pub fn keep_main_background_for_orb(
    app: &AppHandle,
    state: &QuickReadState,
    restore_prev_app: bool,
) {
    if !state.orb_visible.load(Ordering::Relaxed)
        || !state.orb_opened_from_external.load(Ordering::Relaxed)
    {
        return;
    }

    #[cfg(target_os = "macos")]
    {
        let prev_pid = state.previous_frontmost_pid.load(Ordering::Relaxed);
        let app_handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            if let Some(main_win) = app_handle.get_webview_window("main") {
                if main_win.is_visible().unwrap_or(false) {
                    macos::order_window_back(&main_win);
                }
            }
            if restore_prev_app && prev_pid > 0 {
                macos::activate_app_by_pid(prev_pid);
            }
            if let Some(orb_win) = app_handle.get_webview_window(QUICK_READ_WINDOW_LABEL) {
                if orb_win.is_visible().unwrap_or(false) {
                    macos::show_orb_window_without_activating(&orb_win);
                }
            }
        });
    }
    #[cfg(not(target_os = "macos"))]
    let _ = (app, restore_prev_app);
}

/// Check if the mouse cursor is currently inside the visible floating orb window.
pub fn is_cursor_inside_orb(app: &AppHandle) -> bool {
    #[cfg(target_os = "macos")]
    {
        if let Some((cx, cy)) = macos::get_cursor_position() {
            if let Some(orb_win) = app.get_webview_window(QUICK_READ_WINDOW_LABEL) {
                return point_inside_window(&orb_win, cx, cy);
            }
        }
        false
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = app;
        false
    }
}

/// Reliably unhide, unminimize, show, and focus the main studio window
/// (used by macOS Dock click Reopen, tray icon/menu, and "Send to Main").
pub fn show_and_focus_main_window(app: &AppHandle) {
    if let Some(qr_state) = app.try_state::<QuickReadState>() {
        qr_state.mark_allow_main_focus();
    }

    #[cfg(desktop)]
    {
        let app_handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            if let Some(w) = app_handle.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
                #[cfg(target_os = "macos")]
                macos::activate_self_and_focus_window(&w);
            }
        });
    }
    #[cfg(not(desktop))]
    let _ = app;
}

/// Terminate any older background instance of this app bundle on macOS so reinstalling
/// or updating never leaves duplicate Dock or Menu Bar icons.
pub fn terminate_other_bundle_instances() {
    #[cfg(target_os = "macos")]
    macos::terminate_other_bundle_instances();
}

pub fn open_accessibility_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
            .spawn()
            .map_err(|e| format!("Failed to open macOS Accessibility settings: {e}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok(())
    }
}

pub fn reset_accessibility_permission() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("tccutil")
            .args(["reset", "Accessibility", "com.tidesparrow.edgettsstudio"])
            .status();
        let _ = macos::request_accessibility_permission();
        open_accessibility_settings()?;
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok(())
    }
}

pub fn get_cursor_position() -> Option<(f64, f64)> {
    #[cfg(target_os = "macos")]
    {
        macos::get_cursor_position()
    }
    #[cfg(target_os = "windows")]
    {
        windows_impl::get_cursor_position()
    }
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        Some((360.0, 220.0))
    }
}

#[allow(dead_code)]
pub fn capture_selected_text() -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        macos::capture_selected_text()
    }
    #[cfg(target_os = "windows")]
    {
        windows_impl::capture_selected_text_for_shortcut()
    }
    #[cfg(all(desktop, not(any(target_os = "macos", target_os = "windows"))))]
    {
        // Cross-platform fallback via clipboard read
        let mut cb = arboard::Clipboard::new().ok()?;
        let txt = cb.get_text().ok()?;
        let trimmed = txt.trim().to_string();
        if trimmed.len() >= 2 {
            Some(trimmed)
        } else {
            None
        }
    }
    #[cfg(not(desktop))]
    {
        None
    }
}

pub fn capture_selected_text_for_shortcut() -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        macos::capture_selected_text_for_shortcut()
    }
    #[cfg(target_os = "windows")]
    {
        windows_impl::capture_selected_text_for_shortcut()
    }
    #[cfg(all(desktop, not(any(target_os = "macos", target_os = "windows"))))]
    {
        capture_selected_text()
    }
    #[cfg(not(desktop))]
    {
        None
    }
}

#[cfg(target_os = "macos")]
fn point_inside_window(win: &WebviewWindow, x: f64, y: f64) -> bool {
    if !win.is_visible().unwrap_or(false) {
        return false;
    }
    let scale = win.scale_factor().unwrap_or(1.0);
    let pos: PhysicalPosition<i32> = match win.outer_position() {
        Ok(p) => p,
        Err(_) => return false,
    };
    let size = match win.outer_size() {
        Ok(s) => s,
        Err(_) => return false,
    };
    let lx = pos.x as f64 / scale;
    let ly = pos.y as f64 / scale;
    let lw = size.width as f64 / scale;
    let lh = size.height as f64 / scale;
    x >= lx - 4.0 && x <= lx + lw + 4.0 && y >= ly - 4.0 && y <= ly + lh + 4.0
}

// ---------------------------------------------------------------------------
// macOS Native Accessibility + CoreGraphics Selection Monitor
// ---------------------------------------------------------------------------
#[cfg(target_os = "macos")]
mod macos {
    use super::*;
    use std::ffi::{c_char, c_void, CStr};

    type CFTypeRef = *const c_void;
    type CFStringRef = *const c_void;
    type CFDictionaryRef = *const c_void;
    type CFAllocatorRef = *const c_void;
    type CFMachPortRef = *mut c_void;
    type CFRunLoopSourceRef = *mut c_void;
    type CFRunLoopRef = *mut c_void;
    type AXUIElementRef = *mut c_void;
    type CGEventTapProxy = *mut c_void;
    type CGEventRef = *mut c_void;

    #[repr(C)]
    #[derive(Clone, Copy, Debug)]
    struct CGPoint {
        x: f64,
        y: f64,
    }

    #[repr(C)]
    #[derive(Clone, Copy, Debug)]
    struct CGSize {
        width: f64,
        height: f64,
    }

    #[repr(C)]
    #[derive(Clone, Copy, Debug)]
    struct CGRect {
        origin: CGPoint,
        size: CGSize,
    }

    const K_CF_STRING_ENCODING_UTF8: u32 = 0x0800_0100;
    const K_CG_SESSION_EVENT_TAP: u32 = 1;
    const K_CG_HEAD_INSERT_EVENT_TAP: u32 = 0;
    const K_CG_EVENT_TAP_OPTION_DEFAULT: u32 = 0;
    const K_CG_EVENT_TAP_OPTION_LISTEN_ONLY: u32 = 1;
    const K_CG_EVENT_LEFT_MOUSE_DOWN: u32 = 1;
    const K_CG_EVENT_LEFT_MOUSE_UP: u32 = 2;
    const K_CG_EVENT_KEY_DOWN: u32 = 10;
    const K_CG_EVENT_TAP_DISABLED_BY_TIMEOUT: u32 = 0xFFFF_FFFE;
    const K_CG_MOUSE_EVENT_CLICK_STATE: u32 = 1;
    const K_CG_KEYBOARD_EVENT_KEYCODE: u32 = 9;
    const K_CG_EVENT_FLAG_MASK_SHIFT: u64 = 0x0002_0000;
    const K_CG_EVENT_FLAG_MASK_CONTROL: u64 = 0x0004_0000;
    const K_CG_EVENT_FLAG_MASK_ALTERNATE: u64 = 0x0008_0000;
    const K_CG_EVENT_FLAG_MASK_COMMAND: u64 = 0x0010_0000;
    const K_CG_EVENT_SOURCE_STATE_PRIVATE: i32 = -1;
    const K_CG_EVENT_SOURCE_STATE_COMBINED_SESSION_STATE: i32 = 0;
    const K_VK_ANSI_C: u16 = 8;
    const K_VK_ESCAPE: i64 = 53;

    #[link(name = "ApplicationServices", kind = "framework")]
    extern "C" {
        static kAXTrustedCheckOptionPrompt: CFStringRef;
        fn AXIsProcessTrusted() -> bool;
        fn AXIsProcessTrustedWithOptions(options: CFDictionaryRef) -> bool;
        fn AXUIElementCreateSystemWide() -> AXUIElementRef;
        fn AXUIElementCopyAttributeValue(
            element: AXUIElementRef,
            attribute: CFStringRef,
            value: *mut CFTypeRef,
        ) -> i32;
        fn AXUIElementSetAttributeValue(
            element: AXUIElementRef,
            attribute: CFStringRef,
            value: CFTypeRef,
        ) -> i32;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        static kCFBooleanTrue: CFTypeRef;
        static kCFTypeDictionaryKeyCallBacks: c_void;
        static kCFTypeDictionaryValueCallBacks: c_void;
        static kCFRunLoopCommonModes: CFStringRef;

        fn CFDictionaryCreate(
            allocator: CFAllocatorRef,
            keys: *const *const c_void,
            values: *const *const c_void,
            num_values: isize,
            key_callbacks: *const c_void,
            value_callbacks: *const c_void,
        ) -> CFDictionaryRef;

        fn CFStringCreateWithCString(
            alloc: CFAllocatorRef,
            c_str: *const c_char,
            encoding: u32,
        ) -> CFStringRef;
        fn CFStringGetLength(the_string: CFStringRef) -> isize;
        fn CFStringGetMaximumSizeForEncoding(length: isize, encoding: u32) -> isize;
        fn CFStringGetCString(
            the_string: CFStringRef,
            buffer: *mut c_char,
            buffer_size: isize,
            encoding: u32,
        ) -> bool;
        fn CFGetTypeID(cf: CFTypeRef) -> usize;
        fn CFStringGetTypeID() -> usize;
        fn CFRelease(cf: CFTypeRef);

        fn CFMachPortCreateRunLoopSource(
            allocator: CFAllocatorRef,
            port: CFMachPortRef,
            order: isize,
        ) -> CFRunLoopSourceRef;
        fn CFRunLoopGetCurrent() -> CFRunLoopRef;
        fn CFRunLoopAddSource(rl: CFRunLoopRef, source: CFRunLoopSourceRef, mode: CFStringRef);
        fn CFRunLoopRun();
    }

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventTapCreate(
            tap: u32,
            place: u32,
            options: u32,
            events_of_interest: u64,
            callback: extern "C" fn(CGEventTapProxy, u32, CGEventRef, *mut c_void) -> CGEventRef,
            user_info: *mut c_void,
        ) -> CFMachPortRef;
        fn CGEventTapEnable(tap: CFMachPortRef, enable: bool);
        fn CGEventGetLocation(event: CGEventRef) -> CGPoint;
        fn CGEventGetIntegerValueField(event: CGEventRef, field: u32) -> i64;
        fn CGEventCreate(source: *const c_void) -> CGEventRef;
        fn CGEventSourceCreate(state_id: i32) -> *mut c_void;
        fn CGEventSourceFlagsState(state_id: i32) -> u64;
        fn CGEventCreateKeyboardEvent(
            source: *const c_void,
            virtual_key: u16,
            key_down: bool,
        ) -> CGEventRef;
        fn CGEventSetFlags(event: CGEventRef, flags: u64);
        fn CGEventPost(tap: u32, event: CGEventRef);
    }

    #[link(name = "objc")]
    extern "C" {
        fn objc_getClass(name: *const c_char) -> *mut c_void;
        fn objc_allocateClassPair(
            superclass: *mut c_void,
            name: *const c_char,
            extra_bytes: usize,
        ) -> *mut c_void;
        fn objc_registerClassPair(cls: *mut c_void);
        fn class_addMethod(
            cls: *mut c_void,
            sel: *mut c_void,
            imp: *const c_void,
            types: *const c_char,
        ) -> bool;
        fn object_setClass(obj: *mut c_void, cls: *mut c_void) -> *mut c_void;
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend();
        #[cfg(target_arch = "x86_64")]
        fn objc_msgSend_stret();
    }

    unsafe fn msg_send_rect(obj: *mut c_void, sel: *mut c_void) -> CGRect {
        #[cfg(target_arch = "aarch64")]
        {
            let f: extern "C" fn(*mut c_void, *mut c_void) -> CGRect =
                std::mem::transmute(objc_msgSend as *const ());
            f(obj, sel)
        }
        #[cfg(target_arch = "x86_64")]
        {
            let mut out = CGRect {
                origin: CGPoint { x: 0.0, y: 0.0 },
                size: CGSize {
                    width: 0.0,
                    height: 0.0,
                },
            };
            let f: extern "C" fn(*mut CGRect, *mut c_void, *mut c_void) =
                std::mem::transmute(objc_msgSend_stret as *const ());
            f(&mut out, obj, sel);
            out
        }
    }

    unsafe fn set_window_frame(ns_win: *mut c_void, rect: CGRect) {
        let sel_set_frame = std::ffi::CString::new("setFrame:display:").unwrap();
        let f: extern "C" fn(*mut c_void, *mut c_void, CGRect, bool) =
            std::mem::transmute(objc_msgSend as *const ());
        f(ns_win, sel_registerName(sel_set_frame.as_ptr()), rect, true);
    }

    /// Position and size the orb directly in native Cocoa screen coordinates using NSScreen.visibleFrame.
    /// Avoids multi-monitor DPI scale mismatches and bottom-left anchor drift.
    pub fn position_and_size_orb_near_cursor(
        win: &WebviewWindow,
        raw_cursor_x: f64,
        raw_cursor_y: f64,
        win_w: f64,
        win_h: f64,
    ) -> bool {
        let Ok(ns_win) = win.ns_window() else {
            return false;
        };
        if ns_win.is_null() {
            return false;
        }
        unsafe {
            let cls_screen = objc_getClass(std::ffi::CString::new("NSScreen").unwrap().as_ptr());
            if cls_screen.is_null() {
                return false;
            }
            let get_obj: extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                std::mem::transmute(objc_msgSend as *const ());
            let get_count: extern "C" fn(*mut c_void, *mut c_void) -> usize =
                std::mem::transmute(objc_msgSend as *const ());
            let get_obj_at: extern "C" fn(*mut c_void, *mut c_void, usize) -> *mut c_void =
                std::mem::transmute(objc_msgSend as *const ());

            let sel_screens = std::ffi::CString::new("screens").unwrap();
            let sel_count = std::ffi::CString::new("count").unwrap();
            let sel_obj_at = std::ffi::CString::new("objectAtIndex:").unwrap();
            let sel_frame = std::ffi::CString::new("frame").unwrap();
            let sel_vis_frame = std::ffi::CString::new("visibleFrame").unwrap();

            let screens = get_obj(cls_screen, sel_registerName(sel_screens.as_ptr()));
            if screens.is_null() {
                return false;
            }
            let count = get_count(screens, sel_registerName(sel_count.as_ptr()));
            if count == 0 {
                return false;
            }

            let primary = get_obj_at(screens, sel_registerName(sel_obj_at.as_ptr()), 0);
            if primary.is_null() {
                return false;
            }
            let primary_frame = msg_send_rect(primary, sel_registerName(sel_frame.as_ptr()));
            let cocoa_x = raw_cursor_x;
            let cocoa_y = primary_frame.size.height - raw_cursor_y;

            // Find the NSScreen whose frame contains (cocoa_x, cocoa_y)
            let mut target_vis = msg_send_rect(primary, sel_registerName(sel_vis_frame.as_ptr()));
            for i in 0..count {
                let s = get_obj_at(screens, sel_registerName(sel_obj_at.as_ptr()), i);
                if s.is_null() {
                    continue;
                }
                let f = msg_send_rect(s, sel_registerName(sel_frame.as_ptr()));
                if cocoa_x >= f.origin.x
                    && cocoa_x < f.origin.x + f.size.width
                    && cocoa_y >= f.origin.y
                    && cocoa_y < f.origin.y + f.size.height
                {
                    target_vis = msg_send_rect(s, sel_registerName(sel_vis_frame.as_ptr()));
                    break;
                }
            }

            let margin = 12.0;
            let mut origin_x = cocoa_x + 12.0;
            // Place 12pt above cursor by default; if that would clip above visibleFrame, place below cursor.
            let mut origin_y = cocoa_y + 12.0;
            if origin_y + win_h > target_vis.origin.y + target_vis.size.height - margin {
                origin_y = cocoa_y - win_h - 16.0;
            }

            let min_x = target_vis.origin.x + margin;
            let max_x = target_vis.origin.x + target_vis.size.width - win_w - margin;
            let min_y = target_vis.origin.y + margin;
            let max_y = target_vis.origin.y + target_vis.size.height - win_h - margin;

            if max_x >= min_x {
                origin_x = origin_x.clamp(min_x, max_x);
            }
            if max_y >= min_y {
                origin_y = origin_y.clamp(min_y, max_y);
            }

            set_window_frame(
                ns_win,
                CGRect {
                    origin: CGPoint {
                        x: origin_x,
                        y: origin_y,
                    },
                    size: CGSize {
                        width: win_w,
                        height: win_h,
                    },
                },
            );
            true
        }
    }

    /// Resize the orb while anchoring its TOP-LEFT corner (Cocoa's default setContentSize
    /// anchors bottom-left, causing upward drift whenever height changes) and clamping inside screen.
    pub fn resize_orb_preserving_top_left(win: &WebviewWindow, new_w: f64, new_h: f64) -> bool {
        let Ok(ns_win) = win.ns_window() else {
            return false;
        };
        if ns_win.is_null() {
            return false;
        }
        unsafe {
            let sel_frame = std::ffi::CString::new("frame").unwrap();
            let sel_screen = std::ffi::CString::new("screen").unwrap();
            let sel_vis_frame = std::ffi::CString::new("visibleFrame").unwrap();

            let old_frame = msg_send_rect(ns_win, sel_registerName(sel_frame.as_ptr()));
            let top_y = old_frame.origin.y + old_frame.size.height;
            let mut origin_x = old_frame.origin.x;
            let mut origin_y = top_y - new_h;

            let get_obj: extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                std::mem::transmute(objc_msgSend as *const ());
            let screen = get_obj(ns_win, sel_registerName(sel_screen.as_ptr()));
            if !screen.is_null() {
                let vis = msg_send_rect(screen, sel_registerName(sel_vis_frame.as_ptr()));
                let margin = 12.0;
                let min_x = vis.origin.x + margin;
                let max_x = vis.origin.x + vis.size.width - new_w - margin;
                let min_y = vis.origin.y + margin;
                let max_y = vis.origin.y + vis.size.height - new_h - margin;
                if max_x >= min_x {
                    origin_x = origin_x.clamp(min_x, max_x);
                }
                if max_y >= min_y {
                    origin_y = origin_y.clamp(min_y, max_y);
                }
            }

            set_window_frame(
                ns_win,
                CGRect {
                    origin: CGPoint {
                        x: origin_x,
                        y: origin_y,
                    },
                    size: CGSize {
                        width: new_w,
                        height: new_h,
                    },
                },
            );
            true
        }
    }

    extern "C" fn panel_return_no(_this: *mut c_void, _cmd: *mut c_void) -> bool {
        false
    }

    extern "C" fn panel_return_yes(_this: *mut c_void, _cmd: *mut c_void) -> bool {
        true
    }

    fn quick_read_panel_class() -> *mut c_void {
        static PANEL_CLASS: std::sync::OnceLock<usize> = std::sync::OnceLock::new();
        *PANEL_CLASS.get_or_init(|| unsafe {
            let cls_name = std::ffi::CString::new("ETSQuickReadOrbPanel").unwrap();
            let existing = objc_getClass(cls_name.as_ptr());
            if !existing.is_null() {
                return existing as usize;
            }
            let super_name = std::ffi::CString::new("NSPanel").unwrap();
            let super_cls = objc_getClass(super_name.as_ptr());
            if super_cls.is_null() {
                return 0;
            }
            let cls = objc_allocateClassPair(super_cls, cls_name.as_ptr(), 0);
            if cls.is_null() {
                return 0;
            }
            let bool_sig = std::ffi::CString::new("B@:").unwrap();
            let sel_key = std::ffi::CString::new("canBecomeKeyWindow").unwrap();
            let sel_main = std::ffi::CString::new("canBecomeMainWindow").unwrap();
            let sel_only_if_needed = std::ffi::CString::new("becomesKeyOnlyIfNeeded").unwrap();
            let _ = class_addMethod(
                cls,
                sel_registerName(sel_key.as_ptr()),
                panel_return_no as *const c_void,
                bool_sig.as_ptr(),
            );
            let _ = class_addMethod(
                cls,
                sel_registerName(sel_main.as_ptr()),
                panel_return_no as *const c_void,
                bool_sig.as_ptr(),
            );
            let _ = class_addMethod(
                cls,
                sel_registerName(sel_only_if_needed.as_ptr()),
                panel_return_yes as *const c_void,
                bool_sig.as_ptr(),
            );
            objc_registerClassPair(cls);
            cls as usize
        }) as *mut c_void
    }

    unsafe fn set_prevents_activation(ns_win: *mut c_void) {
        let sel_responds = std::ffi::CString::new("respondsToSelector:").unwrap();
        let sel_prevents = std::ffi::CString::new("_setPreventsActivation:").unwrap();
        let prevents_sel = sel_registerName(sel_prevents.as_ptr());
        let responds_fn: extern "C" fn(*mut c_void, *mut c_void, *mut c_void) -> bool =
            std::mem::transmute(objc_msgSend as *const ());
        if responds_fn(ns_win, sel_registerName(sel_responds.as_ptr()), prevents_sel) {
            let set_bool: extern "C" fn(*mut c_void, *mut c_void, bool) =
                std::mem::transmute(objc_msgSend as *const ());
            set_bool(ns_win, prevents_sel, true);
        }
    }

    /// Convert the orb's NSWindow into a true non-activating NSPanel so clicking any button
    /// (speed, play/pause, menu, drag, close) NEVER activates NSApplication or surfaces the main window.
    pub fn configure_orb_as_nonactivating_panel(win: &WebviewWindow) {
        let Ok(ns_win) = win.ns_window() else {
            return;
        };
        if ns_win.is_null() {
            return;
        }
        unsafe {
            let panel_cls = quick_read_panel_class();
            if !panel_cls.is_null() {
                object_setClass(ns_win, panel_cls);
            }

            let set_usize: extern "C" fn(*mut c_void, *mut c_void, usize) =
                std::mem::transmute(objc_msgSend as *const ());
            let set_bool: extern "C" fn(*mut c_void, *mut c_void, bool) =
                std::mem::transmute(objc_msgSend as *const ());
            let set_level: extern "C" fn(*mut c_void, *mut c_void, isize) =
                std::mem::transmute(objc_msgSend as *const ());

            let sel_style = std::ffi::CString::new("setStyleMask:").unwrap();
            let sel_floating = std::ffi::CString::new("setFloatingPanel:").unwrap();
            let sel_hides = std::ffi::CString::new("setHidesOnDeactivate:").unwrap();
            let sel_modal = std::ffi::CString::new("setWorksWhenModal:").unwrap();
            let sel_only_if_needed = std::ffi::CString::new("setBecomesKeyOnlyIfNeeded:").unwrap();
            let sel_opaque = std::ffi::CString::new("setOpaque:").unwrap();
            let sel_shadow = std::ffi::CString::new("setHasShadow:").unwrap();
            let sel_behavior = std::ffi::CString::new("setCollectionBehavior:").unwrap();
            let sel_level = std::ffi::CString::new("setLevel:").unwrap();

            // NSWindowStyleMaskBorderless (0) | NSWindowStyleMaskNonactivatingPanel (1 << 7 = 128)
            set_usize(ns_win, sel_registerName(sel_style.as_ptr()), 1 << 7);
            // Critical on macOS: mutating styleMask after initWithContentRect: does NOT flip
            // NSWindow's internal _preventsActivation flag, so WindowServer would still activate
            // NSApplication on click unless _setPreventsActivation:YES is called explicitly.
            set_prevents_activation(ns_win);
            set_bool(ns_win, sel_registerName(sel_floating.as_ptr()), true);
            set_bool(ns_win, sel_registerName(sel_hides.as_ptr()), false);
            set_bool(ns_win, sel_registerName(sel_modal.as_ptr()), true);
            set_bool(ns_win, sel_registerName(sel_only_if_needed.as_ptr()), true);
            set_bool(ns_win, sel_registerName(sel_opaque.as_ptr()), false);
            set_bool(ns_win, sel_registerName(sel_shadow.as_ptr()), false);
            // CanJoinAllSpaces (1<<0) | Stationary (1<<4) | IgnoresCycle (1<<6) | FullScreenAuxiliary (1<<8)
            set_usize(
                ns_win,
                sel_registerName(sel_behavior.as_ptr()),
                (1 << 0) | (1 << 4) | (1 << 6) | (1 << 8),
            );
            // NSStatusWindowLevel = 25
            set_level(ns_win, sel_registerName(sel_level.as_ptr()), 25);
        }
    }

    pub fn show_orb_window_without_activating(win: &WebviewWindow) -> bool {
        let Ok(ns_win) = win.ns_window() else {
            return false;
        };
        if ns_win.is_null() {
            return false;
        }
        unsafe {
            let sel_get_style = std::ffi::CString::new("styleMask").unwrap();
            let sel_style = std::ffi::CString::new("setStyleMask:").unwrap();
            let sel_floating = std::ffi::CString::new("setFloatingPanel:").unwrap();
            let sel_hides = std::ffi::CString::new("setHidesOnDeactivate:").unwrap();
            let sel_level = std::ffi::CString::new("setLevel:").unwrap();
            let sel_behavior = std::ffi::CString::new("setCollectionBehavior:").unwrap();
            let sel_order = std::ffi::CString::new("orderFrontRegardless").unwrap();

            let get_usize: extern "C" fn(*mut c_void, *mut c_void) -> usize =
                std::mem::transmute(objc_msgSend as *const ());
            let set_usize: extern "C" fn(*mut c_void, *mut c_void, usize) =
                std::mem::transmute(objc_msgSend as *const ());
            let set_bool: extern "C" fn(*mut c_void, *mut c_void, bool) =
                std::mem::transmute(objc_msgSend as *const ());
            let set_level: extern "C" fn(*mut c_void, *mut c_void, isize) =
                std::mem::transmute(objc_msgSend as *const ());
            let order_front: extern "C" fn(*mut c_void, *mut c_void) =
                std::mem::transmute(objc_msgSend as *const ());

            // Only mutate styleMask if the NonactivatingPanel bit is missing; mutating styleMask
            // on an already-visible NSPanel causes AppKit to re-configure/flicker the window.
            let current_mask = get_usize(ns_win, sel_registerName(sel_get_style.as_ptr()));
            if (current_mask & (1 << 7)) == 0 {
                set_usize(ns_win, sel_registerName(sel_style.as_ptr()), 1 << 7);
            }
            set_prevents_activation(ns_win);
            set_bool(ns_win, sel_registerName(sel_floating.as_ptr()), true);
            set_bool(ns_win, sel_registerName(sel_hides.as_ptr()), false);
            set_usize(
                ns_win,
                sel_registerName(sel_behavior.as_ptr()),
                (1 << 0) | (1 << 4) | (1 << 6) | (1 << 8),
            );
            set_level(ns_win, sel_registerName(sel_level.as_ptr()), 25);
            order_front(ns_win, sel_registerName(sel_order.as_ptr()));
        }
        true
    }

    pub fn get_external_frontmost_pid() -> i32 {
        unsafe {
            let cls_name = std::ffi::CString::new("NSWorkspace").unwrap();
            let sel_shared = std::ffi::CString::new("sharedWorkspace").unwrap();
            let sel_front = std::ffi::CString::new("frontmostApplication").unwrap();
            let sel_pid = std::ffi::CString::new("processIdentifier").unwrap();

            let cls = objc_getClass(cls_name.as_ptr());
            if cls.is_null() {
                return 0;
            }
            let get_obj: extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                std::mem::transmute(objc_msgSend as *const ());
            let ws = get_obj(cls, sel_registerName(sel_shared.as_ptr()));
            if ws.is_null() {
                return 0;
            }
            let front = get_obj(ws, sel_registerName(sel_front.as_ptr()));
            if front.is_null() {
                return 0;
            }
            let get_pid: extern "C" fn(*mut c_void, *mut c_void) -> i32 =
                std::mem::transmute(objc_msgSend as *const ());
            let pid = get_pid(front, sel_registerName(sel_pid.as_ptr()));
            if pid > 0 && pid != std::process::id() as i32 {
                pid
            } else {
                0
            }
        }
    }

    pub fn activate_app_by_pid(pid: i32) {
        if pid <= 0 || pid == std::process::id() as i32 {
            return;
        }
        unsafe {
            let cls_name = std::ffi::CString::new("NSRunningApplication").unwrap();
            let sel_by_pid =
                std::ffi::CString::new("runningApplicationWithProcessIdentifier:").unwrap();
            let sel_activate = std::ffi::CString::new("activateWithOptions:").unwrap();

            let cls = objc_getClass(cls_name.as_ptr());
            if cls.is_null() {
                return;
            }
            let get_app: extern "C" fn(*mut c_void, *mut c_void, i32) -> *mut c_void =
                std::mem::transmute(objc_msgSend as *const ());
            let app = get_app(cls, sel_registerName(sel_by_pid.as_ptr()), pid);
            if app.is_null() {
                return;
            }
            // NSApplicationActivateIgnoringOtherApps = 1 << 1 = 2
            let activate: extern "C" fn(*mut c_void, *mut c_void, usize) -> bool =
                std::mem::transmute(objc_msgSend as *const ());
            let _ = activate(app, sel_registerName(sel_activate.as_ptr()), 2);
        }
    }

    pub fn order_window_back(win: &WebviewWindow) {
        let Ok(ns_win) = win.ns_window() else {
            return;
        };
        if ns_win.is_null() {
            return;
        }
        unsafe {
            let sel_order_back = std::ffi::CString::new("orderBack:").unwrap();
            let send_ptr: extern "C" fn(*mut c_void, *mut c_void, *mut c_void) =
                std::mem::transmute(objc_msgSend as *const ());
            send_ptr(
                ns_win,
                sel_registerName(sel_order_back.as_ptr()),
                std::ptr::null_mut(),
            );
        }
    }

    pub fn terminate_other_bundle_instances() {
        unsafe {
            let cls_name = std::ffi::CString::new("NSRunningApplication").unwrap();
            let sel_by_bundle =
                std::ffi::CString::new("runningApplicationsWithBundleIdentifier:").unwrap();
            let sel_count = std::ffi::CString::new("count").unwrap();
            let sel_obj_at = std::ffi::CString::new("objectAtIndex:").unwrap();
            let sel_pid = std::ffi::CString::new("processIdentifier").unwrap();
            let sel_terminate = std::ffi::CString::new("terminate").unwrap();

            let cls = objc_getClass(cls_name.as_ptr());
            if cls.is_null() {
                return;
            }
            let bundle_id = cf_string_from_str("com.tidesparrow.edgettsstudio");
            if bundle_id.is_null() {
                return;
            }

            let get_arr: extern "C" fn(*mut c_void, *mut c_void, CFTypeRef) -> *mut c_void =
                std::mem::transmute(objc_msgSend as *const ());
            let arr = get_arr(cls, sel_registerName(sel_by_bundle.as_ptr()), bundle_id);
            CFRelease(bundle_id);
            if arr.is_null() {
                return;
            }

            let get_count: extern "C" fn(*mut c_void, *mut c_void) -> usize =
                std::mem::transmute(objc_msgSend as *const ());
            let get_obj_at: extern "C" fn(*mut c_void, *mut c_void, usize) -> *mut c_void =
                std::mem::transmute(objc_msgSend as *const ());
            let get_pid: extern "C" fn(*mut c_void, *mut c_void) -> i32 =
                std::mem::transmute(objc_msgSend as *const ());
            let call_term: extern "C" fn(*mut c_void, *mut c_void) -> bool =
                std::mem::transmute(objc_msgSend as *const ());

            let my_pid = std::process::id() as i32;
            let count = get_count(arr, sel_registerName(sel_count.as_ptr()));
            let mut terminated_any = false;
            for i in 0..count {
                let app = get_obj_at(arr, sel_registerName(sel_obj_at.as_ptr()), i);
                if app.is_null() {
                    continue;
                }
                let pid = get_pid(app, sel_registerName(sel_pid.as_ptr()));
                if pid > 0 && pid != my_pid {
                    let _ = call_term(app, sel_registerName(sel_terminate.as_ptr()));
                    terminated_any = true;
                }
            }
            if terminated_any {
                std::thread::sleep(Duration::from_millis(350));
            }
        }
    }

    pub fn activate_self_and_focus_window(win: &WebviewWindow) {
        let Ok(ns_win) = win.ns_window() else {
            return;
        };
        if ns_win.is_null() {
            return;
        }
        unsafe {
            let cls_app = std::ffi::CString::new("NSApplication").unwrap();
            let sel_shared = std::ffi::CString::new("sharedApplication").unwrap();
            let sel_unhide = std::ffi::CString::new("unhide:").unwrap();
            let sel_activate = std::ffi::CString::new("activateIgnoringOtherApps:").unwrap();
            let sel_make_key = std::ffi::CString::new("makeKeyAndOrderFront:").unwrap();

            let cls = objc_getClass(cls_app.as_ptr());
            if !cls.is_null() {
                let get_obj: extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                    std::mem::transmute(objc_msgSend as *const ());
                let ns_app = get_obj(cls, sel_registerName(sel_shared.as_ptr()));
                if !ns_app.is_null() {
                    let send_ptr: extern "C" fn(*mut c_void, *mut c_void, *mut c_void) =
                        std::mem::transmute(objc_msgSend as *const ());
                    let send_bool: extern "C" fn(*mut c_void, *mut c_void, bool) =
                        std::mem::transmute(objc_msgSend as *const ());
                    send_ptr(
                        ns_app,
                        sel_registerName(sel_unhide.as_ptr()),
                        std::ptr::null_mut(),
                    );
                    send_bool(ns_app, sel_registerName(sel_activate.as_ptr()), true);
                }
            }

            let send_ptr: extern "C" fn(*mut c_void, *mut c_void, *mut c_void) =
                std::mem::transmute(objc_msgSend as *const ());
            send_ptr(
                ns_win,
                sel_registerName(sel_make_key.as_ptr()),
                std::ptr::null_mut(),
            );
        }
    }

    pub fn is_accessibility_trusted() -> bool {
        unsafe { AXIsProcessTrusted() }
    }

    pub fn request_accessibility_permission() -> bool {
        unsafe {
            let keys = [kAXTrustedCheckOptionPrompt as *const c_void];
            let values = [kCFBooleanTrue];
            let dict = CFDictionaryCreate(
                std::ptr::null(),
                keys.as_ptr(),
                values.as_ptr(),
                1,
                &kCFTypeDictionaryKeyCallBacks,
                &kCFTypeDictionaryValueCallBacks,
            );
            let trusted = AXIsProcessTrustedWithOptions(dict);
            if !dict.is_null() {
                CFRelease(dict);
            }
            trusted
        }
    }

    pub fn get_cursor_position() -> Option<(f64, f64)> {
        unsafe {
            let ev = CGEventCreate(std::ptr::null());
            if ev.is_null() {
                return None;
            }
            let pt = CGEventGetLocation(ev);
            CFRelease(ev as CFTypeRef);
            Some((pt.x, pt.y))
        }
    }

    unsafe fn cf_string_from_str(s: &str) -> CFStringRef {
        let cstr = std::ffi::CString::new(s).unwrap_or_default();
        CFStringCreateWithCString(std::ptr::null(), cstr.as_ptr(), K_CF_STRING_ENCODING_UTF8)
    }

    unsafe fn cf_string_to_rust(cf_str: CFStringRef) -> Option<String> {
        if cf_str.is_null() || CFGetTypeID(cf_str) != CFStringGetTypeID() {
            return None;
        }
        let len = CFStringGetLength(cf_str);
        if len <= 0 {
            return None;
        }
        let max_size = CFStringGetMaximumSizeForEncoding(len, K_CF_STRING_ENCODING_UTF8) + 1;
        let mut buf = vec![0u8; max_size as usize];
        if CFStringGetCString(
            cf_str,
            buf.as_mut_ptr() as *mut c_char,
            max_size,
            K_CF_STRING_ENCODING_UTF8,
        ) {
            let cstr = CStr::from_ptr(buf.as_ptr() as *const c_char);
            cstr.to_str().ok().map(|s| s.to_string())
        } else {
            None
        }
    }

    fn enable_manual_accessibility_for_focused_app(system: AXUIElementRef) {
        unsafe {
            let attr_app = cf_string_from_str("AXFocusedApplication");
            let mut focused_app: CFTypeRef = std::ptr::null();
            let err = AXUIElementCopyAttributeValue(system, attr_app, &mut focused_app);
            CFRelease(attr_app);
            if err != 0 || focused_app.is_null() {
                return;
            }
            // Wakes up Chromium / Electron (Chrome, Arc, Edge, VS Code, Notion, etc.) accessibility trees
            let attr_manual = cf_string_from_str("AXManualAccessibility");
            let _ = AXUIElementSetAttributeValue(
                focused_app as AXUIElementRef,
                attr_manual,
                kCFBooleanTrue,
            );
            CFRelease(attr_manual);
            CFRelease(focused_app);
        }
    }

    fn read_ax_selected_text() -> Option<String> {
        if !is_accessibility_trusted() {
            return None;
        }
        unsafe {
            let system = AXUIElementCreateSystemWide();
            if system.is_null() {
                return None;
            }
            enable_manual_accessibility_for_focused_app(system);

            let attr_focused = cf_string_from_str("AXFocusedUIElement");
            let mut focused_elem: CFTypeRef = std::ptr::null();
            let err1 = AXUIElementCopyAttributeValue(system, attr_focused, &mut focused_elem);
            CFRelease(attr_focused);
            CFRelease(system as CFTypeRef);

            if err1 != 0 || focused_elem.is_null() {
                return None;
            }

            let attr_selected = cf_string_from_str("AXSelectedText");
            let mut selected_val: CFTypeRef = std::ptr::null();
            let err2 = AXUIElementCopyAttributeValue(
                focused_elem as AXUIElementRef,
                attr_selected,
                &mut selected_val,
            );
            CFRelease(attr_selected);
            CFRelease(focused_elem);

            if err2 != 0 || selected_val.is_null() {
                return None;
            }

            let result = cf_string_to_rust(selected_val);
            CFRelease(selected_val);
            result.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
        }
    }

    fn wait_for_modifiers_release(max_wait_ms: u64) {
        let mod_mask = K_CG_EVENT_FLAG_MASK_SHIFT
            | K_CG_EVENT_FLAG_MASK_CONTROL
            | K_CG_EVENT_FLAG_MASK_ALTERNATE
            | K_CG_EVENT_FLAG_MASK_COMMAND;
        let deadline = Instant::now() + Duration::from_millis(max_wait_ms);
        while Instant::now() < deadline {
            let flags = unsafe { CGEventSourceFlagsState(K_CG_EVENT_SOURCE_STATE_COMBINED_SESSION_STATE) };
            if (flags & mod_mask) == 0 {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    fn simulate_cmd_c() {
        unsafe {
            let source = CGEventSourceCreate(K_CG_EVENT_SOURCE_STATE_PRIVATE);
            let src_ptr = if source.is_null() {
                std::ptr::null()
            } else {
                source as *const c_void
            };
            let down = CGEventCreateKeyboardEvent(src_ptr, K_VK_ANSI_C, true);
            let up = CGEventCreateKeyboardEvent(src_ptr, K_VK_ANSI_C, false);
            if !down.is_null() {
                CGEventSetFlags(down, K_CG_EVENT_FLAG_MASK_COMMAND);
                CGEventPost(K_CG_SESSION_EVENT_TAP, down);
                CFRelease(down as CFTypeRef);
            }
            if !up.is_null() {
                CGEventSetFlags(up, K_CG_EVENT_FLAG_MASK_COMMAND);
                CGEventPost(K_CG_SESSION_EVENT_TAP, up);
                CFRelease(up as CFTypeRef);
            }
            if !source.is_null() {
                CFRelease(source as CFTypeRef);
            }
        }
    }

    fn read_existing_clipboard_text() -> Option<String> {
        let mut cb = arboard::Clipboard::new().ok()?;
        cb.get_text()
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| s.chars().count() >= 1 && s.chars().count() <= 10_000)
    }

    fn capture_via_clipboard_fallback(allow_existing_clipboard: bool) -> Option<String> {
        let mut cb = arboard::Clipboard::new().ok()?;
        let prev = cb.get_text().ok();
        let sentinel = format!("__ets_qr_{}__", std::process::id());
        let _ = cb.set_text(sentinel.clone());

        simulate_cmd_c();

        // Poll clipboard briefly so fast apps return immediately and slower Electron/Chrome apps have enough time
        let mut copied: Option<String> = None;
        for _ in 0..12 {
            std::thread::sleep(Duration::from_millis(25));
            if let Ok(cur) = cb.get_text() {
                if cur != sentinel {
                    copied = Some(cur);
                    break;
                }
            }
        }

        // Restore original clipboard so we don't pollute user's clipboard
        if let Some(old) = &prev {
            let _ = cb.set_text(old.clone());
        }

        if let Some(fresh) = copied
            .filter(|s| s != &sentinel)
            .map(|s| s.trim().to_string())
            .filter(|s| s.chars().count() >= 1 && s.chars().count() <= 10_000)
        {
            return Some(fresh);
        }

        if allow_existing_clipboard {
            return prev
                .filter(|s| s != &sentinel)
                .map(|s| s.trim().to_string())
                .filter(|s| s.chars().count() >= 1 && s.chars().count() <= 10_000);
        }

        None
    }

    #[allow(dead_code)]
pub fn capture_selected_text() -> Option<String> {
        if let Some(ax_text) = read_ax_selected_text() {
            if ax_text.chars().count() >= 2 && ax_text.chars().count() <= 10_000 {
                return Some(ax_text);
            }
        }
        capture_via_clipboard_fallback(false)
    }

    pub fn capture_selected_text_for_shortcut() -> Option<String> {
        if is_accessibility_trusted() {
            if let Some(ax_text) = read_ax_selected_text() {
                if ax_text.chars().count() >= 1 && ax_text.chars().count() <= 10_000 {
                    return Some(ax_text);
                }
            }
            // Wait briefly for the user to release Alt/Shift/Cmd from the shortcut combo
            // so simulated Cmd+C isn't turned into Cmd+Alt+C / Cmd+Shift+C.
            wait_for_modifiers_release(300);
            std::thread::sleep(Duration::from_millis(25));
            // Do NOT fall back to stale previous clipboard text when Accessibility is granted;
            // if nothing was selected, return None so we show a clear notice instead of reading old text.
            return capture_via_clipboard_fallback(false);
        }
        // Without Accessibility permission, AX and synthetic Cmd+C are blocked by macOS.
        // Fall back to whatever text the user already copied to the clipboard.
        read_existing_clipboard_text()
    }

    struct TapContext {
        app: AppHandle,
        state: QuickReadState,
        tap_port: StdMutex<usize>,
        mouse_down_pos: StdMutex<Option<(f64, f64, Instant)>>,
    }

    extern "C" fn event_tap_callback(
        _proxy: CGEventTapProxy,
        event_type: u32,
        event: CGEventRef,
        user_info: *mut c_void,
    ) -> CGEventRef {
        if user_info.is_null() {
            return event;
        }
        let ctx = unsafe { &*(user_info as *const TapContext) };

        if event_type == K_CG_EVENT_TAP_DISABLED_BY_TIMEOUT {
            if let Ok(port) = ctx.tap_port.lock() {
                if *port != 0 {
                    unsafe { CGEventTapEnable(*port as CFMachPortRef, true) };
                }
            }
            return event;
        }

        if event_type == K_CG_EVENT_KEY_DOWN {
            let keycode =
                unsafe { CGEventGetIntegerValueField(event, K_CG_KEYBOARD_EVENT_KEYCODE) };
            if keycode == K_VK_ESCAPE && ctx.state.orb_visible.load(Ordering::Relaxed) {
                let app_h = ctx.app.clone();
                let st = ctx.state.clone();
                std::thread::spawn(move || {
                    let _ = app_h.emit_to(QUICK_READ_WINDOW_LABEL, "quick-read:dismiss", ());
                    hide_orb_without_activating_main(&app_h, &st);
                });
            }
            return event;
        }

        let pt = unsafe { CGEventGetLocation(event) };

        if event_type == K_CG_EVENT_LEFT_MOUSE_DOWN {
            if let Ok(mut guard) = ctx.mouse_down_pos.lock() {
                *guard = Some((pt.x, pt.y, Instant::now()));
            }
            return event;
        }

        if event_type == K_CG_EVENT_LEFT_MOUSE_UP {
            // IMPORTANT: Never call Tauri window geometry/focus getters (which dispatch_sync
            // to the macOS main thread) inside an active CGEventTap callback — doing so stalls
            // every mouse-up event system-wide and causes missed/double clicks.
            let click_count =
                unsafe { CGEventGetIntegerValueField(event, K_CG_MOUSE_EVENT_CLICK_STATE) };
            let down_info = ctx
                .mouse_down_pos
                .lock()
                .ok()
                .and_then(|mut g| g.take());

            let dragged = down_info
                .map(|(dx, dy, _)| {
                    let dist = ((pt.x - dx).powi(2) + (pt.y - dy).powi(2)).sqrt();
                    dist >= 14.0
                })
                .unwrap_or(false);

            if dragged || click_count >= 2 {
                let app_h = ctx.app.clone();
                let st = ctx.state.clone();
                let x = pt.x;
                let y = pt.y;
                std::thread::spawn(move || {
                    if !st.get_settings().enabled {
                        return;
                    }
                    // Fast lock-free exit when our own main studio window is focused —
                    // avoids 6 synchronous main-thread geometry dispatches on every double-click/drag.
                    if st.main_focused.load(Ordering::Relaxed) {
                        return;
                    }
                    // Ignore selections/double-clicks inside our own floating orb
                    if st.orb_visible.load(Ordering::Relaxed) {
                        if let Some(orb_win) = app_h.get_webview_window(QUICK_READ_WINDOW_LABEL) {
                            if point_inside_window(&orb_win, x, y) {
                                return;
                            }
                        }
                    }

                    // Let target app finalize selection range
                    std::thread::sleep(Duration::from_millis(80));
                    if !st.get_settings().enabled {
                        return;
                    }
                    // Try native AX first (now with AXManualAccessibility wakeup for Chrome/Electron),
                    // then fall back to clipboard-safe copy for apps that don't expose AXSelectedText.
                    if let Some(text) = capture_selected_text() {
                        let _ = show_quick_read_orb(&app_h, text, "selection", false, x, y);
                    }
                });
            }
        }

        event
    }

    pub fn spawn_selection_monitor(app: AppHandle, state: QuickReadState) {
        if state
            .monitor_running
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_err()
        {
            return;
        }

        std::thread::spawn(move || {
            let ctx = Box::new(TapContext {
                app,
                state: state.clone(),
                tap_port: StdMutex::new(0),
                mouse_down_pos: StdMutex::new(None),
            });
            let ctx_ptr = Box::into_raw(ctx) as *mut c_void;

            // Use Default tap option (covered by Accessibility permission, unlike ListenOnly+KeyDown
            // which requires separate Input Monitoring permission on macOS Sonoma/Sequoia).
            // Fall back to mouse-only tap if key-down monitoring is ever denied.
            let full_mask = (1u64 << K_CG_EVENT_LEFT_MOUSE_DOWN)
                | (1u64 << K_CG_EVENT_LEFT_MOUSE_UP)
                | (1u64 << K_CG_EVENT_KEY_DOWN);
            let mouse_only_mask =
                (1u64 << K_CG_EVENT_LEFT_MOUSE_DOWN) | (1u64 << K_CG_EVENT_LEFT_MOUSE_UP);

            let tap = unsafe {
                let primary = CGEventTapCreate(
                    K_CG_SESSION_EVENT_TAP,
                    K_CG_HEAD_INSERT_EVENT_TAP,
                    K_CG_EVENT_TAP_OPTION_DEFAULT,
                    full_mask,
                    event_tap_callback,
                    ctx_ptr,
                );
                if !primary.is_null() {
                    primary
                } else {
                    CGEventTapCreate(
                        K_CG_SESSION_EVENT_TAP,
                        K_CG_HEAD_INSERT_EVENT_TAP,
                        K_CG_EVENT_TAP_OPTION_LISTEN_ONLY,
                        mouse_only_mask,
                        event_tap_callback,
                        ctx_ptr,
                    )
                }
            };

            if tap.is_null() {
                state.monitor_running.store(false, Ordering::SeqCst);
                unsafe {
                    drop(Box::from_raw(ctx_ptr as *mut TapContext));
                }
                return;
            }

            unsafe {
                let ctx_ref = &*(ctx_ptr as *const TapContext);
                if let Ok(mut p) = ctx_ref.tap_port.lock() {
                    *p = tap as usize;
                }
                let source = CFMachPortCreateRunLoopSource(std::ptr::null(), tap, 0);
                let rl = CFRunLoopGetCurrent();
                CFRunLoopAddSource(rl, source, kCFRunLoopCommonModes);
                CGEventTapEnable(tap, true);
                CFRunLoopRun();
            }
        });
    }
}

// ---------------------------------------------------------------------------
// Windows Native Non-Activating Show + Selection Capture (Ctrl+C)
// ---------------------------------------------------------------------------
#[cfg(target_os = "windows")]
mod windows_impl {
    use super::*;
    use std::ffi::c_void;
    use std::time::{Duration, Instant};

    const SW_SHOWNOACTIVATE: i32 = 4;
    const VK_SHIFT: i32 = 0x10;
    const VK_CONTROL: i32 = 0x11;
    const VK_MENU: i32 = 0x12; // Alt
    const VK_LWIN: i32 = 0x5B;
    const VK_RWIN: i32 = 0x5C;
    const VK_C: u8 = 0x43;
    const KEYEVENTF_KEYUP: u32 = 0x0002;

    #[repr(C)]
    struct POINT {
        x: i32,
        y: i32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn ShowWindow(hwnd: *mut c_void, n_cmd_show: i32) -> i32;
        fn GetCursorPos(lp_point: *mut POINT) -> i32;
        fn GetAsyncKeyState(v_key: i32) -> i16;
        fn keybd_event(b_vk: u8, b_scan: u8, dw_flags: u32, dw_extra_info: usize);
    }

    pub fn show_orb_window_without_activating(win: &WebviewWindow) -> bool {
        let Ok(hwnd) = win.hwnd() else {
            return false;
        };
        unsafe {
            ShowWindow(hwnd.0 as *mut c_void, SW_SHOWNOACTIVATE);
        }
        true
    }

    pub fn get_cursor_position() -> Option<(f64, f64)> {
        let mut pt = POINT { x: 0, y: 0 };
        let ok = unsafe { GetCursorPos(&mut pt) };
        if ok != 0 {
            Some((pt.x as f64, pt.y as f64))
        } else {
            None
        }
    }

    fn is_key_down(vk: i32) -> bool {
        unsafe { (GetAsyncKeyState(vk) as u16 & 0x8000) != 0 }
    }

    fn wait_for_modifiers_release(max_wait_ms: u64) {
        let deadline = Instant::now() + Duration::from_millis(max_wait_ms);
        while Instant::now() < deadline {
            if !is_key_down(VK_MENU)
                && !is_key_down(VK_SHIFT)
                && !is_key_down(VK_CONTROL)
                && !is_key_down(VK_LWIN)
                && !is_key_down(VK_RWIN)
            {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    fn simulate_ctrl_c() {
        unsafe {
            keybd_event(VK_CONTROL as u8, 0, 0, 0);
            keybd_event(VK_C, 0, 0, 0);
            keybd_event(VK_C, 0, KEYEVENTF_KEYUP, 0);
            keybd_event(VK_CONTROL as u8, 0, KEYEVENTF_KEYUP, 0);
        }
    }

    pub fn capture_selected_text_for_shortcut() -> Option<String> {
        wait_for_modifiers_release(300);
        std::thread::sleep(Duration::from_millis(25));

        let mut cb = arboard::Clipboard::new().ok()?;
        let prev = cb.get_text().ok();
        let sentinel = format!("__ets_qr_{}__", std::process::id());
        let _ = cb.set_text(sentinel.clone());

        simulate_ctrl_c();

        let mut copied: Option<String> = None;
        for _ in 0..12 {
            std::thread::sleep(Duration::from_millis(25));
            if let Ok(cur) = cb.get_text() {
                if cur != sentinel {
                    copied = Some(cur);
                    break;
                }
            }
        }

        if let Some(old) = &prev {
            let _ = cb.set_text(old.clone());
        }

        copied
            .filter(|s| s != &sentinel)
            .map(|s| s.trim().to_string())
            .filter(|s| s.chars().count() >= 1 && s.chars().count() <= 10_000)
    }
}
