import { invoke } from "@tauri-apps/api/core";
import type {
  CloudProviderId,
  CloudProviderTestResult,
  CloudTtsConfig,
  VoiceInfo,
} from "./types";

const CLOUD_PREFIXES = ["openai:", "minimax:", "azure:"];

export function isCloudVoice(shortName: string): boolean {
  const s = shortName.trim();
  return CLOUD_PREFIXES.some((p) => s.startsWith(p));
}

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
