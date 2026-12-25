import { invoke } from "@tauri-apps/api/core";
import type {
  S3StorageConfig,
  S3TestResult,
  S3UploadBundleResult,
} from "./types";

export function defaultS3StorageConfig(): S3StorageConfig {
  return {
    enabled: false,
    providerPreset: "r2",
    endpoint: "",
    region: "auto",
    bucket: "",
    accessKeyId: "",
    secretAccessKey: "",
    keyPrefix: "audio",
    publicBaseUrl: "",
    forcePathStyle: true,
    uploadPlayerJs: true,
  };
}

export function isS3StorageReady(config: S3StorageConfig | null): boolean {
  if (!config || !config.enabled) return false;
  return Boolean(
    config.endpoint.trim() &&
      config.bucket.trim() &&
      config.accessKeyId.trim() &&
      config.secretAccessKey.trim()
  );
}

export async function getS3StorageConfigBridge(): Promise<S3StorageConfig> {
  try {
    return await invoke<S3StorageConfig>("get_s3_storage_config");
  } catch {
    return defaultS3StorageConfig();
  }
}

export async function saveS3StorageConfigBridge(
  config: S3StorageConfig
): Promise<S3StorageConfig> {
  return await invoke<S3StorageConfig>("save_s3_storage_config", { config });
}

export async function testS3StorageConnectionBridge(
  config: S3StorageConfig
): Promise<S3TestResult> {
  return await invoke<S3TestResult>("test_s3_storage_connection", { config });
}

export async function uploadWebBundleToS3Bridge(input: {
  baseName: string;
  audioBase64: string;
  cuesJson: string;
  playerJs: string;
}): Promise<S3UploadBundleResult> {
  return await invoke<S3UploadBundleResult>("upload_web_bundle_to_s3", {
    input,
  });
}
