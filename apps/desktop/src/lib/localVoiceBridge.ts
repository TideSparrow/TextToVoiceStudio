import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime } from "./ttsBridge";
import type {
  LocalEngineStatus,
  LocalHardwareInfo,
  LocalModelInfo,
  LocalModelStorageStats,
  LocalVoiceConfig,
  LocalVoiceProfile,
  PronunciationRule,
  SaveLocalVoiceInput,
  VoiceInfo,
} from "./types";

export const LOCAL_VOICE_PREFIX = "local:";

export function isLocalVoiceId(shortName: string): boolean {
  return shortName.startsWith(LOCAL_VOICE_PREFIX);
}

export function localVoiceToVoiceInfo(profile: LocalVoiceProfile): VoiceInfo {
  return {
    name: `${LOCAL_VOICE_PREFIX}${profile.id}`,
    shortName: `${LOCAL_VOICE_PREFIX}${profile.id}`,
    gender: "Custom",
    locale: profile.locale || "zh-CN",
    friendlyName: `${profile.name} (Local)`,
    suggestedCodec: "audio-24khz-48kbitrate-mono-mp3",
    status: "Local",
  };
}

export async function detectLocalHardwareBridge(): Promise<LocalHardwareInfo | null> {
  if (!isTauriRuntime()) return null;
  return invoke<LocalHardwareInfo>("detect_local_hardware");
}

export async function getLocalVoiceConfigBridge(): Promise<LocalVoiceConfig | null> {
  if (!isTauriRuntime()) return null;
  return invoke<LocalVoiceConfig>("get_local_voice_config");
}

export async function updateLocalVoiceConfigBridge(
  config: LocalVoiceConfig
): Promise<LocalVoiceConfig> {
  return invoke<LocalVoiceConfig>("update_local_voice_config", { config });
}

export async function listLocalModelsBridge(): Promise<LocalModelInfo[]> {
  if (!isTauriRuntime()) return [];
  return invoke<LocalModelInfo[]>("list_local_models");
}

export async function getLocalTtsStatusBridge(): Promise<LocalEngineStatus | null> {
  if (!isTauriRuntime()) return null;
  return invoke<LocalEngineStatus>("get_local_tts_status");
}

export async function installLocalModelBridge(modelId: string): Promise<void> {
  await invoke("install_local_model", { modelId });
}

export async function uninstallLocalModelBridge(modelId: string): Promise<void> {
  await invoke("uninstall_local_model", { modelId });
}

export async function getLocalModelStorageStatsBridge(): Promise<LocalModelStorageStats | null> {
  if (!isTauriRuntime()) return null;
  return invoke<LocalModelStorageStats>("get_local_model_storage_stats");
}

export async function clearLocalModelCacheBridge(
  includeEnvs = false
): Promise<LocalModelStorageStats> {
  return invoke<LocalModelStorageStats>("clear_local_model_cache", {
    includeEnvs,
  });
}

export async function stopLocalTtsServerBridge(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("stop_local_tts_server");
}

export async function testLocalTtsEndpointBridge(
  endpointUrl: string
): Promise<string> {
  return invoke<string>("test_local_tts_endpoint", { endpointUrl });
}

export async function listLocalVoicesBridge(): Promise<LocalVoiceProfile[]> {
  if (!isTauriRuntime()) return [];
  return invoke<LocalVoiceProfile[]>("list_local_voices");
}

export async function saveLocalVoiceBridge(
  input: SaveLocalVoiceInput
): Promise<LocalVoiceProfile> {
  return invoke<LocalVoiceProfile>("save_local_voice", { input });
}

export async function deleteLocalVoiceBridge(voiceId: string): Promise<void> {
  await invoke("delete_local_voice", { voiceId });
}

export async function readLocalVoiceRefAudioBridge(
  voiceId: string
): Promise<string> {
  return invoke<string>("read_local_voice_ref_audio", { voiceId });
}

export async function openMicrophoneSettingsBridge(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("open_microphone_settings");
}

export async function startNativeMicRecordingBridge(): Promise<void> {
  await invoke("start_mic_recording");
}

export async function stopNativeMicRecordingBridge(): Promise<{
  audioBase64: string;
  durationSecs: number;
}> {
  return invoke<{ audioBase64: string; durationSecs: number }>(
    "stop_mic_recording"
  );
}

export async function getPronunciationRulesBridge(): Promise<
  PronunciationRule[]
> {
  if (!isTauriRuntime()) return [];
  return invoke<PronunciationRule[]>("get_pronunciation_rules");
}

export async function savePronunciationRulesBridge(
  rules: PronunciationRule[]
): Promise<PronunciationRule[]> {
  if (!isTauriRuntime()) return rules;
  return invoke<PronunciationRule[]>("save_pronunciation_rules", { rules });
}

/**
 * Downsample + trim leading/trailing silence + normalize loudness + encode Float32 PCM
 * into a standard 24kHz 16-bit mono WAV and return { base64, durationSecs, wavBlob }.
 */
export function processAndEncodeWav(
  chunks: Float32Array[],
  inputSampleRate: number,
  targetSampleRate = 24000
): { base64: string; durationSecs: number; wavBlob: Blob } {
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  // Linear resample to 24kHz
  const ratio = inputSampleRate / targetSampleRate;
  const outLen = Math.max(1, Math.floor(merged.length / ratio));
  const resampled = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio;
    const idx0 = Math.floor(srcIdx);
    const idx1 = Math.min(merged.length - 1, idx0 + 1);
    const frac = srcIdx - idx0;
    resampled[i] = merged[idx0] * (1 - frac) + merged[idx1] * frac;
  }

  // Trim leading/trailing silence (keep 120ms padding)
  const threshold = 0.012;
  const pad = Math.floor(targetSampleRate * 0.12);
  let start = 0;
  while (start < resampled.length && Math.abs(resampled[start]) < threshold) {
    start++;
  }
  let end = resampled.length - 1;
  while (end > start && Math.abs(resampled[end]) < threshold) {
    end--;
  }
  const trimmed =
    end > start + targetSampleRate * 0.4
      ? resampled.slice(
          Math.max(0, start - pad),
          Math.min(resampled.length, end + pad)
        )
      : resampled;

  // Peak normalize to ~0.9 (-1 dBFS)
  let peak = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const a = Math.abs(trimmed[i]);
    if (a > peak) peak = a;
  }
  const gain = peak > 0.001 ? Math.min(4.0, 0.9 / peak) : 1.0;

  const numSamples = trimmed.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (pos: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(pos + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetSampleRate, true);
  view.setUint32(28, targetSampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  let dataOffset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, trimmed[i] * gain));
    view.setInt16(dataOffset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    dataOffset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64 = btoa(binary);
  const durationSecs = Math.round((numSamples / targetSampleRate) * 10) / 10;
  const wavBlob = new Blob([buffer], { type: "audio/wav" });

  return { base64, durationSecs, wavBlob };
}
