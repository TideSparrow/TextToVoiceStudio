import { invoke } from "@tauri-apps/api/core";
import type {
  CloudProviderId,
  CloudProviderTestResult,
  CloudTtsConfig,
  VoiceInfo,
} from "./types";

const CLOUD_PREFIXES = ["openai:", "minimax:", "azure:", "fish:"];

export function isCloudVoice(shortName: string): boolean {
  const s = shortName.trim();
  return CLOUD_PREFIXES.some((p) => s.startsWith(p));
}

export function isFishAudioVoice(shortName: string): boolean {
  return shortName.trim().startsWith("fish:");
}

export function isAzureCloudVoice(shortName: string): boolean {
  return shortName.trim().startsWith("azure:");
}

/**
 * Strip inline Fish Audio emotion tags like `[sigh]`, `[whispering]`, `[温柔缓慢]`
 * for clean display in preview/subtitles.
 */
export function stripEmotionTags(input: string): string {
  return input.replace(/\[[^\]\n[]{1,28}\]\s?/g, "").trim();
}

export const AZURE_STYLE_OPTIONS: Array<{
  value: string;
  labelZh: string;
  labelEn: string;
}> = [
  { value: "", labelZh: "默认（自然）", labelEn: "Default (Natural)" },
  { value: "gentle", labelZh: "温柔 (gentle)", labelEn: "Gentle" },
  { value: "calm", labelZh: "沉稳 (calm)", labelEn: "Calm" },
  { value: "cheerful", labelZh: "欢快 (cheerful)", labelEn: "Cheerful" },
  { value: "sad", labelZh: "悲伤 (sad)", labelEn: "Sad" },
  { value: "angry", labelZh: "愤怒 (angry)", labelEn: "Angry" },
  { value: "affectionate", labelZh: "亲切 (affectionate)", labelEn: "Affectionate" },
  { value: "narration-relaxed", labelZh: "轻松旁白 (narration)", labelEn: "Narration Relaxed" },
  { value: "serious", labelZh: "严肃 (serious)", labelEn: "Serious" },
  { value: "depressed", labelZh: "低落 (depressed)", labelEn: "Depressed" },
];

export const FISH_EMOTION_PRESETS: Array<{
  tag: string;
  labelZh: string;
  labelEn: string;
}> = [
  { tag: "[温柔缓慢]", labelZh: "温柔缓慢", labelEn: "Gentle & Slow" },
  { tag: "[sigh]", labelZh: "叹气", labelEn: "Sigh" },
  { tag: "[whispering]", labelZh: "耳语", labelEn: "Whisper" },
  { tag: "[laughs]", labelZh: "轻笑", labelEn: "Laugh" },
  { tag: "[excited]", labelZh: "激动", labelEn: "Excited" },
  { tag: "[sad]", labelZh: "悲伤", labelEn: "Sad" },
];

export function defaultCloudTtsConfig(): CloudTtsConfig {
  return {
    openai: {
      enabled: false,
      apiKey: "",
      baseUrl: "https://api.openai.com/v1",
      model: "gpt-4o-mini-tts",
    },
    minimax: {
      enabled: false,
      apiKey: "",
      groupId: "",
      baseUrl: "https://api.minimaxi.com/v1",
      model: "speech-02-hd",
    },
    azure: {
      enabled: false,
      apiKey: "",
      region: "eastus",
      customEndpoint: "",
      defaultStyle: "",
      styleDegree: 1.0,
    },
    fish: {
      enabled: false,
      apiKey: "",
      baseUrl: "https://api.fish.audio",
      model: "s1",
      customVoices: [],
    },
  };
}

export async function getCloudTtsConfigBridge(): Promise<CloudTtsConfig> {
  try {
    return await invoke<CloudTtsConfig>("get_cloud_tts_config");
  } catch {
    return defaultCloudTtsConfig();
  }
}

export async function saveCloudTtsConfigBridge(
  config: CloudTtsConfig
): Promise<CloudTtsConfig> {
  return await invoke<CloudTtsConfig>("save_cloud_tts_config", { config });
}

export async function listCloudVoicesBridge(): Promise<VoiceInfo[]> {
  try {
    return await invoke<VoiceInfo[]>("list_cloud_voices");
  } catch {
    return [];
  }
}

export async function testCloudTtsProviderBridge(
  provider: CloudProviderId,
  config: CloudTtsConfig
): Promise<CloudProviderTestResult> {
  return await invoke<CloudProviderTestResult>("test_cloud_tts_provider", {
    provider,
    config,
  });
}
