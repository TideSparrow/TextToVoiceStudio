import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "./ttsBridge";
import type {
  QuickReadClipPayload,
  QuickReadPermissionStatus,
  QuickReadSelectionPayload,
  QuickReadSettings,
  QuickReadSynthResponse,
} from "./types";

export const DEFAULT_QUICK_READ_SETTINGS: QuickReadSettings = {
  enabled: true,
  clickMode: "direct",
  shortcutEnabled: true,
  shortcut: "Alt+S",
  autoDetectLanguage: true,
  zhVoice: "zh-CN-XiaoxiaoNeural",
  enVoice: "en-US-AvaMultilingualNeural",
  jaVoice: "ja-JP-NanamiNeural",
  koVoice: "ko-KR-SunHiNeural",
  rate: "+0%",
  playbackSpeed: 1,
  autoSaveHistory: true,
  closeToTray: true,
  theme: "monochrome",
};

export function detectTextLanguage(text: string): "zh" | "ja" | "ko" | "en" {
  const jaKana = (text.match(/[\u3040-\u30ff]/g) || []).length;
  if (jaKana >= 2) return "ja";
  const koHangul = (text.match(/[\uac00-\ud7af]/g) || []).length;
  if (koHangul >= 2) return "ko";
  const zhHan = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  if (zhHan >= 2) return "zh";
  return "en";
}

export function resolveVoiceForText(
  text: string,
  settings: QuickReadSettings
): { voice: string; lang: "zh" | "ja" | "ko" | "en"; label: string } {
  const lang = detectTextLanguage(text);
  if (!settings.autoDetectLanguage) {
    return {
      voice: settings.zhVoice,
      lang,
      label: shortVoiceLabel(settings.zhVoice),
    };
  }
  const map: Record<"zh" | "ja" | "ko" | "en", string> = {
    zh: settings.zhVoice,
    en: settings.enVoice,
    ja: settings.jaVoice,
    ko: settings.koVoice,
  };
  const voice = map[lang] || settings.enVoice;
  return { voice, lang, label: shortVoiceLabel(voice) };
}

export function shortVoiceLabel(
  voiceShortName: string,
  localVoiceNames?: Record<string, string>
): string {
  if (voiceShortName.startsWith("local:")) {
    const id = voiceShortName.slice("local:".length);
    return localVoiceNames?.[voiceShortName] || localVoiceNames?.[id] || "我的声音";
  }
  const parts = voiceShortName.split("-");
  const raw = parts[parts.length - 1] || voiceShortName;
  return raw.replace(/MultilingualNeural$/i, "").replace(/Neural$/i, "");
}

export function detectIsMacPlatform(platform?: string | null): boolean {
  if (platform) {
    return platform.toLowerCase() === "macos" || platform.toLowerCase() === "darwin";
  }
  if (typeof navigator !== "undefined") {
    const p = `${navigator.platform || ""} ${navigator.userAgent || ""}`.toLowerCase();
    return p.includes("mac");
  }
  return false;
}

export function formatShortcutForDisplay(
  shortcut: string,
  platform?: string | null
): string {
  const trimmed = (shortcut || "").trim();
  if (!trimmed) return "";
  const isMac = detectIsMacPlatform(platform);
  const isWin =
    platform?.toLowerCase() === "windows" ||
    (!platform &&
      typeof navigator !== "undefined" &&
      `${navigator.platform || ""} ${navigator.userAgent || ""}`
        .toLowerCase()
        .includes("win"));

  const parts = trimmed.split("+").map((p) => p.trim()).filter(Boolean);
  const mapped = parts.map((part) => {
    const lower = part.toLowerCase();
    if (lower === "commandorcontrol" || lower === "cmdorctrl") {
      return isMac ? "⌘" : "Ctrl";
    }
    if (lower === "command" || lower === "cmd") {
      return isMac ? "⌘" : isWin ? "Win" : "Super";
    }
    if (lower === "super" || lower === "meta") {
      return isMac ? "⌘" : isWin ? "Win" : "Super";
    }
    if (lower === "control" || lower === "ctrl") {
      return isMac ? "⌃" : "Ctrl";
    }
    if (lower === "alt" || lower === "option") {
      return isMac ? "⌥ Option" : "Alt";
    }
    if (lower === "shift") {
      return isMac ? "⇧" : "Shift";
    }
    if (lower === "space") {
      return "Space";
    }
    return part.length === 1 ? part.toUpperCase() : part;
  });

  return mapped.join(isMac ? " + " : "+");
}

export async function getQuickReadLatestSelectionBridge(): Promise<QuickReadSelectionPayload | null> {
  if (!isTauriRuntime()) return null;
  return invoke<QuickReadSelectionPayload | null>(
    "get_quick_read_latest_selection"
  );
}

export async function getQuickReadSettingsBridge(): Promise<QuickReadSettings> {
  if (!isTauriRuntime()) {
    return { ...DEFAULT_QUICK_READ_SETTINGS };
  }
  return invoke<QuickReadSettings>("get_quick_read_settings");
}

export async function updateQuickReadSettingsBridge(
  settings: QuickReadSettings
): Promise<QuickReadPermissionStatus> {
  if (!isTauriRuntime()) {
    return {
      platform: "macos",
      accessibilityGranted: true,
      monitorRunning: settings.enabled,
      shortcutRegistered: settings.shortcutEnabled,
      shortcutError: null,
      executablePath: "",
      isDevBuild: true,
    };
  }
  return invoke<QuickReadPermissionStatus>("update_quick_read_settings", {
    settings,
  });
}

export async function getQuickReadPermissionsBridge(): Promise<QuickReadPermissionStatus> {
  if (!isTauriRuntime()) {
    return {
      platform: "macos",
      accessibilityGranted: true,
      monitorRunning: true,
      shortcutRegistered: true,
      shortcutError: null,
      executablePath: "",
      isDevBuild: true,
    };
  }
  return invoke<QuickReadPermissionStatus>("get_quick_read_permissions");
}

export async function requestQuickReadPermissionBridge(): Promise<QuickReadPermissionStatus> {
  if (!isTauriRuntime()) {
    return {
      platform: "macos",
      accessibilityGranted: true,
      monitorRunning: true,
      shortcutRegistered: true,
      shortcutError: null,
      executablePath: "",
      isDevBuild: true,
    };
  }
  return invoke<QuickReadPermissionStatus>("request_quick_read_permission");
}

export async function openAccessibilitySettingsBridge(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("open_accessibility_settings");
}

export async function resetQuickReadPermissionBridge(): Promise<QuickReadPermissionStatus | null> {
  if (!isTauriRuntime()) return null;
  return invoke<QuickReadPermissionStatus>("reset_quick_read_permission");
}

export async function triggerQuickReadDemoBridge(
  text: string,
  autoPlay = false
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("trigger_quick_read_demo", { text, autoPlay });
}

export async function quickReadResizeWindowBridge(
  width: number,
  height: number
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("quick_read_resize_window", { width, height });
}

export async function quickReadHideWindowBridge(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("quick_read_hide_window");
}

export async function quickReadSetPlayingStateBridge(
  playing: boolean
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("quick_read_set_playing_state", { playing });
}

export async function quickReadOrbInteractedBridge(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("quick_read_orb_interacted");
}

export async function quickReadSendToMainBridge(
  payload: QuickReadClipPayload
): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("quick_read_send_to_main", { payload });
}

export async function quickReadSynthesizeBridge(
  text: string,
  voice: string,
  rate: string
): Promise<QuickReadSynthResponse> {
  return invoke<QuickReadSynthResponse>("quick_read_synthesize", {
    text,
    voice,
    rate,
  });
}
