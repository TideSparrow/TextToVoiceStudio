use std::path::PathBuf;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use base64::{engine::general_purpose::STANDARD as BASE64, Engine};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::Manager;
use url::Url;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct S3StorageConfig {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default = "default_provider_preset")]
    pub provider_preset: String,
    #[serde(default)]
    pub endpoint: String,
    #[serde(default = "default_region")]
    pub region: String,
    #[serde(default)]
    pub bucket: String,
    #[serde(default)]
    pub access_key_id: String,
    #[serde(default)]
    pub secret_access_key: String,
    #[serde(default = "default_key_prefix")]
    pub key_prefix: String,
    #[serde(default)]
    pub public_base_url: String,
    #[serde(default = "default_true")]
    pub force_path_style: bool,
    #[serde(default = "default_true")]
    pub upload_player_js: bool,
}

fn default_provider_preset() -> String {
    "r2".to_string()
}

fn default_region() -> String {
    "auto".to_string()
}

fn default_key_prefix() -> String {
    "audio".to_string()
}

fn default_true() -> bool {
    true
}

impl Default for S3StorageConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            provider_preset: default_provider_preset(),
            endpoint: String::new(),
            region: default_region(),
            bucket: String::new(),
            access_key_id: String::new(),
            secret_access_key: String::new(),
            key_prefix: default_key_prefix(),
            public_base_url: String::new(),
            force_path_style: true,
            upload_player_js: true,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct S3TestResult {
    pub ok: bool,
    pub status_code: u16,
    pub latency_ms: u64,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct S3UploadBundleInput {
    pub base_name: String,
    pub audio_base64: String,
    pub cues_json: String,
    pub player_js: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct S3UploadedFile {
    pub key: String,
    pub url: String,
    pub size_bytes: usize,
    pub content_type: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct S3UploadBundleResult {
    pub public_dir_url: String,
    pub mp3_url: String,
    pub cues_url: String,
    pub player_js_url: Option<String>,
    pub uploaded_files: Vec<S3UploadedFile>,
    pub latency_ms: u64,
}

fn config_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir.join("s3-storage-config.json"))
}

pub fn load_config(app: &tauri::AppHandle) -> S3StorageConfig {
    let Ok(path) = config_path(app) else {
        return S3StorageConfig::default();
    };
    let Ok(raw) = std::fs::read_to_string(path) else {
        return S3StorageConfig::default();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn save_config(app: &tauri::AppHandle, config: &S3StorageConfig) -> Result<(), String> {
    let path = config_path(app)?;
    let raw = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Failed to serialize S3 storage config: {e}"))?;
    std::fs::write(path, raw).map_err(|e| format!("Failed to save S3 storage config: {e}"))
}

fn sha256_bytes(data: &[u8]) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(data);
    hasher.finalize().into()
}

fn sha256_hex(data: &[u8]) -> String {
    hex::encode(sha256_bytes(data))
}

fn hmac_sha256(key: &[u8], data: &[u8]) -> [u8; 32] {
    let mut key_block = [0u8; 64];
    if key.len() > 64 {
        let hashed = sha256_bytes(key);
        key_block[..32].copy_from_slice(&hashed);
    } else {
        key_block[..key.len()].copy_from_slice(key);
    }

    let mut ipad = [0x36u8; 64];
    let mut opad = [0x5cu8; 64];
    for i in 0..64 {
        ipad[i] ^= key_block[i];
        opad[i] ^= key_block[i];
    }

    let mut inner = Sha256::new();
    inner.update(ipad);
    inner.update(data);
    let inner_hash = inner.finalize();

    let mut outer = Sha256::new();
    outer.update(opad);
    outer.update(inner_hash);
    outer.finalize().into()
}

fn utc_timestamps_from_unix_secs(secs: u64) -> (String, String) {
    let days = secs / 86_400;
    let rem = secs % 86_400;
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    // Civil date from days since 1970-01-01 (Howard Hinnant's algorithm)
    let z = (days as i64) + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if month <= 2 { y + 1 } else { y };

    let date_stamp = format!("{year:04}{month:02}{day:02}");
    let amz_date = format!("{date_stamp}T{hour:02}{minute:02}{second:02}Z");
    (amz_date, date_stamp)
}

fn aws_uri_encode(input: &str, encode_slash: bool) -> String {
    let mut out = String::with_capacity(input.len());
    for &b in input.as_bytes() {
        let unreserved = b.is_ascii_alphanumeric()
            || matches!(b, b'-' | b'_' | b'.' | b'~')
            || (!encode_slash && b == b'/');
        if unreserved {
            out.push(b as char);
        } else {
            out.push_str(&format!("%{b:02X}"));
        }
    }
    out
}

fn normalize_key_prefix(prefix: &str) -> String {
    prefix
        .trim()
        .trim_matches('/')
        .split('/')
        .filter(|seg| !seg.is_empty() && *seg != "." && *seg != "..")
        .collect::<Vec<_>>()
        .join("/")
}

fn join_object_key(prefix: &str, file_name: &str) -> String {
    let clean_prefix = normalize_key_prefix(prefix);
    let clean_file = file_name.trim().trim_start_matches('/');
    if clean_prefix.is_empty() {
        clean_file.to_string()
    } else {
        format!("{clean_prefix}/{clean_file}")
    }
}

fn sanitize_base_name(raw: &str) -> String {
    let trimmed = raw.trim();
    let cleaned: String = trimmed
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.') {
                c
            } else {
                '-'
            }
        })
        .collect();
    let collapsed = cleaned.trim_matches(|c| c == '-' || c == '.');
    if collapsed.is_empty() {
        "voxfoundry-audio".to_string()
    } else {
        collapsed.to_string()
    }
}

fn validate_config(config: &S3StorageConfig) -> Result<(), String> {
    if config.endpoint.trim().is_empty() {
        return Err("S3 / R2 endpoint URL is required.".to_string());
    }
    if config.bucket.trim().is_empty() {
        return Err("Bucket name is required.".to_string());
    }
    if config.access_key_id.trim().is_empty() || config.secret_access_key.trim().is_empty() {
        return Err("Access Key ID and Secret Access Key are required.".to_string());
    }
    Ok(())
}

fn build_request_url_and_host(
    config: &S3StorageConfig,
    object_key: Option<&str>,
) -> Result<(String, String, String), String> {
    let raw_endpoint = config.endpoint.trim().trim_end_matches('/');
    let endpoint_with_scheme = if raw_endpoint.starts_with("http://")
        || raw_endpoint.starts_with("https://")
    {
        raw_endpoint.to_string()
    } else {
        format!("https://{raw_endpoint}")
    };

    let parsed = Url::parse(&endpoint_with_scheme)
        .map_err(|e| format!("Invalid S3 endpoint URL '{raw_endpoint}': {e}"))?;
    let scheme = parsed.scheme();
    let base_host = parsed
        .host_str()
        .ok_or_else(|| format!("S3 endpoint URL has no host: '{raw_endpoint}'"))?;
    let port_suffix = parsed.port().map(|p| format!(":{p}")).unwrap_or_default();
    let bucket = config.bucket.trim().trim_matches('/');

    let (host_header, raw_path) = if config.force_path_style {
        let base_path = parsed.path().trim_end_matches('/');
        let path = match object_key {
            Some(key) if !key.is_empty() => format!("{base_path}/{bucket}/{key}"),
            _ => format!("{base_path}/{bucket}"),
        };
        (format!("{base_host}{port_suffix}"), path)
    } else {
        let path = match object_key {
            Some(key) if !key.is_empty() => format!("/{key}"),
            _ => "/".to_string(),
        };
        (format!("{bucket}.{base_host}{port_suffix}"), path)
    };

    let canonical_uri = aws_uri_encode(&raw_path, false);
    let request_url = format!("{scheme}://{host_header}{canonical_uri}");
    Ok((request_url, host_header, canonical_uri))
}

fn compute_sigv4_authorization(
    method: &str,
    canonical_uri: &str,
    host_header: &str,
    region: &str,
    access_key_id: &str,
    secret_access_key: &str,
    amz_date: &str,
    date_stamp: &str,
    payload_hash: &str,
) -> String {
    let signed_headers = "host;x-amz-content-sha256;x-amz-date";
    let canonical_headers = format!(
        "host:{host_header}\nx-amz-content-sha256:{payload_hash}\nx-amz-date:{amz_date}\n"
    );
    let canonical_request = format!(
        "{method}\n{canonical_uri}\n\n{canonical_headers}\n{signed_headers}\n{payload_hash}"
    );
    let canonical_request_hash = sha256_hex(canonical_request.as_bytes());
    let credential_scope = format!("{date_stamp}/{region}/s3/aws4_request");
    let string_to_sign =
        format!("AWS4-HMAC-SHA256\n{amz_date}\n{credential_scope}\n{canonical_request_hash}");

    let k_date = hmac_sha256(
        format!("AWS4{secret_access_key}").as_bytes(),
        date_stamp.as_bytes(),
    );
    let k_region = hmac_sha256(&k_date, region.as_bytes());
    let k_service = hmac_sha256(&k_region, b"s3");
    let k_signing = hmac_sha256(&k_service, b"aws4_request");
    let signature = hex::encode(hmac_sha256(&k_signing, string_to_sign.as_bytes()));

    format!(
        "AWS4-HMAC-SHA256 Credential={access_key_id}/{credential_scope}, SignedHeaders={signed_headers}, Signature={signature}"
    )
}

fn build_http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))
}

async fn put_object(
    client: &reqwest::Client,
    config: &S3StorageConfig,
    object_key: &str,
    body: Vec<u8>,
    content_type: &str,
    cache_control: &str,
) -> Result<(), String> {
    let (url, host_header, canonical_uri) = build_request_url_and_host(config, Some(object_key))?;
    let region = if config.region.trim().is_empty() {
        "auto"
    } else {
        config.region.trim()
    };
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let (amz_date, date_stamp) = utc_timestamps_from_unix_secs(secs);
    let payload_hash = sha256_hex(&body);
    let authorization = compute_sigv4_authorization(
        "PUT",
        &canonical_uri,
        &host_header,
        region,
        config.access_key_id.trim(),
        config.secret_access_key.trim(),
        &amz_date,
        &date_stamp,
        &payload_hash,
    );

    let resp = client
        .put(&url)
        .header("Host", &host_header)
        .header("x-amz-date", &amz_date)
        .header("x-amz-content-sha256", &payload_hash)
        .header("Authorization", authorization)
        .header("Content-Type", content_type)
        .header("Cache-Control", cache_control)
        .body(body)
        .send()
        .await
        .map_err(|e| format!("Failed to upload '{object_key}': {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        let body_text = resp.text().await.unwrap_or_default();
        let snippet = body_text.trim().chars().take(240).collect::<String>();
        return Err(format!(
            "S3 upload failed for '{object_key}' (HTTP {}): {}",
            status.as_u16(),
            if snippet.is_empty() {
                status.canonical_reason().unwrap_or("Unknown error").to_string()
            } else {
                snippet
            }
        ));
    }

    Ok(())
}

pub async fn test_connection(config: &S3StorageConfig) -> S3TestResult {
    let started = Instant::now();
    if let Err(err) = validate_config(config) {
        return S3TestResult {
            ok: false,
            status_code: 0,
            latency_ms: started.elapsed().as_millis() as u64,
            error: Some(err),
        };
    }

    let client = match build_http_client() {
        Ok(c) => c,
        Err(err) => {
            return S3TestResult {
                ok: false,
                status_code: 0,
                latency_ms: started.elapsed().as_millis() as u64,
                error: Some(err),
            }
        }
    };

    let (url, host_header, canonical_uri) = match build_request_url_and_host(config, None) {
        Ok(v) => v,
        Err(err) => {
            return S3TestResult {
                ok: false,
                status_code: 0,
                latency_ms: started.elapsed().as_millis() as u64,
                error: Some(err),
            }
        }
    };

    let region = if config.region.trim().is_empty() {
        "auto"
    } else {
        config.region.trim()
    };
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();
    let (amz_date, date_stamp) = utc_timestamps_from_unix_secs(secs);
    let payload_hash = sha256_hex(&[]);
    let authorization = compute_sigv4_authorization(
        "HEAD",
        &canonical_uri,
        &host_header,
        region,
        config.access_key_id.trim(),
        config.secret_access_key.trim(),
        &amz_date,
        &date_stamp,
        &payload_hash,
    );

    let resp = match client
        .head(&url)
        .header("Host", &host_header)
        .header("x-amz-date", &amz_date)
        .header("x-amz-content-sha256", &payload_hash)
        .header("Authorization", authorization)
        .send()
        .await
    {
        Ok(r) => r,
        Err(err) => {
            return S3TestResult {
                ok: false,
                status_code: 0,
                latency_ms: started.elapsed().as_millis() as u64,
                error: Some(format!("Network error: {err}")),
            }
        }
    };

    let status = resp.status();
    let latency_ms = started.elapsed().as_millis() as u64;
    if status.is_success() {
        S3TestResult {
            ok: true,
            status_code: status.as_u16(),
            latency_ms,
            error: None,
        }
    } else {
        S3TestResult {
            ok: false,
            status_code: status.as_u16(),
            latency_ms,
            error: Some(format!(
                "HTTP {} {}",
                status.as_u16(),
                status.canonical_reason().unwrap_or("Error")
            )),
        }
    }
}

fn resolve_public_base(config: &S3StorageConfig) -> Result<String, String> {
    let trimmed = config.public_base_url.trim().trim_end_matches('/');
    if !trimmed.is_empty() {
        if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
            return Ok(trimmed.to_string());
        }
        return Ok(format!("https://{trimmed}"));
    }

    let (bucket_url, _, _) = build_request_url_and_host(config, None)?;
    Ok(bucket_url.trim_end_matches('/').to_string())
}

fn patch_cues_audio_url(cues_json: &str, mp3_url: &str) -> String {
    match serde_json::from_str::<serde_json::Value>(cues_json) {
        Ok(mut val) => {
            if let Some(obj) = val.as_object_mut() {
                obj.insert(
                    "audioUrl".to_string(),
                    serde_json::Value::String(mp3_url.to_string()),
                );
            }
            serde_json::to_string_pretty(&val).unwrap_or_else(|_| cues_json.to_string())
        }
        Err(_) => cues_json.to_string(),
    }
}

pub async fn upload_web_bundle(
    config: &S3StorageConfig,
    input: &S3UploadBundleInput,
) -> Result<S3UploadBundleResult, String> {
    let started = Instant::now();
    validate_config(config)?;

    let audio_bytes = BASE64
        .decode(input.audio_base64.trim())
        .map_err(|e| format!("Invalid MP3 base64 payload: {e}"))?;
    if audio_bytes.is_empty() {
        return Err("No synthesized MP3 audio available to upload.".to_string());
    }

    let base_name = sanitize_base_name(&input.base_name);
    let prefix = normalize_key_prefix(&config.key_prefix);
    let public_root = resolve_public_base(config)?;
    let public_dir_url = if prefix.is_empty() {
        public_root.clone()
    } else {
        format!("{public_root}/{prefix}")
    };

    let mp3_file = format!("{base_name}.mp3");
    let cues_file = format!("{base_name}.cues.json");
    let player_file = "voxfoundry-player.js";

    let mp3_key = join_object_key(&prefix, &mp3_file);
    let cues_key = join_object_key(&prefix, &cues_file);
    let player_key = join_object_key(&prefix, player_file);

    let mp3_url = format!("{public_dir_url}/{mp3_file}");
    let cues_url = format!("{public_dir_url}/{cues_file}");

    let patched_cues = patch_cues_audio_url(&input.cues_json, &mp3_url);
    let cues_bytes = patched_cues.into_bytes();

    let client = build_http_client()?;
    let mut uploaded_files = Vec::new();

    let mp3_len = audio_bytes.len();
    put_object(
        &client,
        config,
        &mp3_key,
        audio_bytes,
        "audio/mpeg",
        "public, max-age=31536000, immutable",
    )
    .await?;
    uploaded_files.push(S3UploadedFile {
        key: mp3_key,
        url: mp3_url.clone(),
        size_bytes: mp3_len,
        content_type: "audio/mpeg".to_string(),
    });

    let cues_len = cues_bytes.len();
    put_object(
        &client,
        config,
        &cues_key,
        cues_bytes,
        "application/json; charset=utf-8",
        "public, max-age=3600",
    )
    .await?;
    uploaded_files.push(S3UploadedFile {
        key: cues_key,
        url: cues_url.clone(),
        size_bytes: cues_len,
        content_type: "application/json; charset=utf-8".to_string(),
    });

    let player_js_url = if config.upload_player_js && !input.player_js.trim().is_empty() {
        let player_bytes = input.player_js.as_bytes().to_vec();
        let player_len = player_bytes.len();
        put_object(
            &client,
            config,
            &player_key,
            player_bytes,
            "application/javascript; charset=utf-8",
            "public, max-age=86400",
        )
        .await?;
        let url = format!("{public_dir_url}/{player_file}");
        uploaded_files.push(S3UploadedFile {
            key: player_key,
            url: url.clone(),
            size_bytes: player_len,
            content_type: "application/javascript; charset=utf-8".to_string(),
        });
        Some(url)
    } else {
        None
    };

    Ok(S3UploadBundleResult {
        public_dir_url,
        mp3_url,
        cues_url,
        player_js_url,
        uploaded_files,
        latency_ms: started.elapsed().as_millis() as u64,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utc_timestamp_formatting_matches_known_dates() {
        // 1970-01-01 00:00:00 UTC
        assert_eq!(
            utc_timestamps_from_unix_secs(0),
            ("19700101T000000Z".to_string(), "19700101".to_string())
        );
        // 2026-12-25 09:30:21 UTC -> 1798191021
        assert_eq!(
            utc_timestamps_from_unix_secs(1798191021),
            ("20261225T093021Z".to_string(), "20261225".to_string())
        );
    }

    #[test]
    fn hmac_sha256_matches_rfc4231_test_case_2() {
        let mac = hmac_sha256(b"Jefe", b"what do ya want for nothing?");
        assert_eq!(
            hex::encode(mac),
            "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843"
        );
    }

    #[test]
    fn sigv4_path_and_virtual_hosted_urls_build_correctly() {
        let mut cfg = S3StorageConfig::default();
        cfg.endpoint = "https://abc123.r2.cloudflarestorage.com".to_string();
        cfg.bucket = "vox-audio".to_string();
        cfg.force_path_style = true;

        let (url, host, uri) =
            build_request_url_and_host(&cfg, Some("audio/my post.mp3")).unwrap();
        assert_eq!(host, "abc123.r2.cloudflarestorage.com");
        assert_eq!(uri, "/vox-audio/audio/my%20post.mp3");
        assert_eq!(
            url,
            "https://abc123.r2.cloudflarestorage.com/vox-audio/audio/my%20post.mp3"
        );

        cfg.force_path_style = false;
        cfg.endpoint = "https://s3.us-east-1.amazonaws.com".to_string();
        let (vurl, vhost, vuri) =
            build_request_url_and_host(&cfg, Some("audio/demo.mp3")).unwrap();
        assert_eq!(vhost, "vox-audio.s3.us-east-1.amazonaws.com");
        assert_eq!(vuri, "/audio/demo.mp3");
        assert_eq!(
            vurl,
            "https://vox-audio.s3.us-east-1.amazonaws.com/audio/demo.mp3"
        );
    }

    #[test]
    fn key_prefix_and_cues_audio_url_patching_work() {
        assert_eq!(
            join_object_key("/blog//audio/../clips/", "intro.mp3"),
            "blog/audio/clips/intro.mp3"
        );
        assert_eq!(join_object_key("", "intro.mp3"), "intro.mp3");

        let patched = patch_cues_audio_url(
            r#"{"title":"Demo","audioUrl":"demo.mp3","cues":[]}"#,
            "https://cdn.example.com/audio/demo.mp3",
        );
        assert!(patched.contains("https://cdn.example.com/audio/demo.mp3"));
    }
}
