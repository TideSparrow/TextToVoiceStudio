use std::path::PathBuf;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex as StdMutex,
};
#[cfg(target_os = "macos")]
use std::time::{Duration, Instant};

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
    pub shortcut_registered: Arc<AtomicBool>,
    pub shortcut_error: Arc<StdMutex<Option<String>>>,
    pub active_shortcut: Arc<StdMutex<Option<String>>>,
    pub latest_selection: Arc<StdMutex<Option<QuickReadSelectionPayload>>>,
}

impl QuickReadState {
    pub fn new(initial_settings: QuickReadSettings) -> Self {
        Self {
            settings: Arc::new(StdMutex::new(initial_settings)),
            monitor_running: Arc::new(AtomicBool::new(false)),
            orb_busy_playing: Arc::new(AtomicBool::new(false)),
            orb_opened_from_external: Arc::new(AtomicBool::new(false)),
            shortcut_registered: Arc::new(AtomicBool::new(false)),
            shortcut_error: Arc::new(StdMutex::new(None)),
            active_shortcut: Arc::new(StdMutex::new(None)),
            latest_selection: Arc::new(StdMutex::new(None)),
        }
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
    .accept_first_mouse(true)
    .visible(false);

    let win = builder
        .build()
        .map_err(|e| format!("Failed to create quick-read window: {e}"))?;

    let _ = win.set_visible_on_all_workspaces(true);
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

    // Position slightly offset from cursor so we don't cover the selected text
    let target_x = (cursor_x + 12.0).max(16.0);
    let target_y = (cursor_y - 54.0).max(32.0);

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
        x: target_x,
        y: target_y,
    };

    if let Some(qr_state) = app.try_state::<QuickReadState>() {
        qr_state
            .orb_opened_from_external
            .store(trigger != "demo", Ordering::Relaxed);
        qr_state.set_latest_selection(Some(payload.clone()));
    }

    let app_handle = app.clone();
    let payload_for_emit = payload.clone();
    let _ = app.run_on_main_thread(move || {
        if let Ok(win) = ensure_quick_read_window(&app_handle) {
            let _ = win.set_size(LogicalSize::new(init_w, init_h));
            let _ = win.set_position(LogicalPosition::new(target_x, target_y));
            let _ = win.set_always_on_top(true);
            let _ = win.show();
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
    let target_x = (cursor_x + 12.0).max(16.0);
    let target_y = (cursor_y - 54.0).max(32.0);

    if let Some(qr_state) = app.try_state::<QuickReadState>() {
        qr_state
            .orb_opened_from_external
            .store(true, Ordering::Relaxed);
    }

    let app_handle = app.clone();
    let _ = app.run_on_main_thread(move || {
        if let Ok(win) = ensure_quick_read_window(&app_handle) {
            let _ = win.set_size(LogicalSize::new(320.0, 56.0));
            let _ = win.set_position(LogicalPosition::new(target_x, target_y));
            let _ = win.set_always_on_top(true);
            let _ = win.show();
        }
        let _ = app_handle.emit_to(QUICK_READ_WINDOW_LABEL, "quick-read:notice", message);
    });
    Ok(())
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

/// Start platform selection monitor if enabled and permitted.
#[cfg(desktop)]
pub fn maybe_start_selection_monitor(app: &AppHandle, state: &QuickReadState) {
    if state.monitor_running.load(Ordering::Relaxed) {
        return;
    }
    let settings = state.get_settings();
    if !settings.enabled {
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
    state.orb_busy_playing.store(false, Ordering::Relaxed);
    let from_external = state.orb_opened_from_external.swap(false, Ordering::Relaxed);

    #[cfg(desktop)]
    {
        let app_handle = app.clone();
        let _ = app.run_on_main_thread(move || {
            if let Some(win) = app_handle.get_webview_window(QUICK_READ_WINDOW_LABEL) {
                let _ = win.hide();
            }
            #[cfg(target_os = "macos")]
            if from_external {
                macos::hide_app();
            }
        });
    }
    #[cfg(not(desktop))]
    let _ = (app, from_external);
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
    #[cfg(not(target_os = "macos"))]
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
    #[cfg(all(desktop, not(target_os = "macos")))]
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
    #[cfg(all(desktop, not(target_os = "macos")))]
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
        fn sel_registerName(name: *const c_char) -> *mut c_void;
        fn objc_msgSend();
    }

    pub fn hide_app() {
        unsafe {
            let cls_name = std::ffi::CString::new("NSApplication").unwrap();
            let sel_shared = std::ffi::CString::new("sharedApplication").unwrap();
            let sel_hide = std::ffi::CString::new("hide:").unwrap();

            let cls = objc_getClass(cls_name.as_ptr());
            if cls.is_null() {
                return;
            }
            let get_shared: extern "C" fn(*mut c_void, *mut c_void) -> *mut c_void =
                std::mem::transmute(objc_msgSend as *const ());
            let app = get_shared(cls, sel_registerName(sel_shared.as_ptr()));
            if app.is_null() {
                return;
            }
            let call_hide: extern "C" fn(*mut c_void, *mut c_void, *mut c_void) =
                std::mem::transmute(objc_msgSend as *const ());
            call_hide(app, sel_registerName(sel_hide.as_ptr()), std::ptr::null_mut());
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
        for _ in 0..10 {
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
            wait_for_modifiers_release(280);
            return capture_via_clipboard_fallback(true);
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
            if keycode == K_VK_ESCAPE {
                if let Some(win) = ctx.app.get_webview_window(QUICK_READ_WINDOW_LABEL) {
                    if win.is_visible().unwrap_or(false) {
                        let _ = ctx.app.emit_to(QUICK_READ_WINDOW_LABEL, "quick-read:dismiss", ());
                        hide_orb_without_activating_main(&ctx.app, &ctx.state);
                    }
                }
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
            let settings = ctx.state.get_settings();
            if !settings.enabled {
                return event;
            }

            // Ignore clicks inside our own floating orb or focused main window
            if let Some(orb_win) = ctx.app.get_webview_window(QUICK_READ_WINDOW_LABEL) {
                if point_inside_window(&orb_win, pt.x, pt.y) {
                    return event;
                }
            }
            if let Some(main_win) = ctx.app.get_webview_window("main") {
                if main_win.is_focused().unwrap_or(false)
                    && point_inside_window(&main_win, pt.x, pt.y)
                {
                    return event;
                }
            }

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
