use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};
use tts_core::parser::{compute_block_hash, parse_markdown_blocks, BlockKind, DocumentBlock, ParseOptions};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScenarioVoiceCast {
    pub id: String,
    pub name: String,
    pub voice: String,
    #[serde(default)]
    pub rate: Option<String>,
    #[serde(default)]
    pub pitch: Option<String>,
    #[serde(default)]
    pub color: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScenarioItem {
    pub id: String,
    #[serde(default)]
    pub role_id: Option<String>,
    #[serde(default)]
    pub label: Option<String>,
    pub text: String,
    #[serde(default)]
    pub pause_before_ms: u32,
    #[serde(default)]
    pub voice: Option<String>,
    #[serde(default)]
    pub rate: Option<String>,
    #[serde(default)]
    pub pitch: Option<String>,
    #[serde(default)]
    pub metadata: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScenarioRules {
    #[serde(default)]
    pub silence_trim_ms: Option<u32>,
    #[serde(default)]
    pub shadowing_gap_multiplier: Option<f32>,
    #[serde(default)]
    pub target_lufs: Option<f32>,
    #[serde(default)]
    pub auto_dialogue_voices: bool,
    #[serde(default)]
    pub pronunciation_pack: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ScenarioProject {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub created_at_ms: u64,
    pub updated_at_ms: u64,
    #[serde(default)]
    pub voice_cast: Vec<ScenarioVoiceCast>,
    #[serde(default)]
    pub items: Vec<ScenarioItem>,
    #[serde(default)]
    pub rules: ScenarioRules,
    #[serde(default)]
    pub export_profile: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScenarioProjectSummary {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub created_at_ms: u64,
    pub updated_at_ms: u64,
    pub item_count: usize,
    pub voice_count: usize,
    pub export_profile: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CompiledScenarioResult {
    pub markdown: String,
    pub blocks: Vec<DocumentBlock>,
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Sanitizes a path segment (`kind` or `id`) to prevent directory traversal.
pub fn sanitize_segment(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches('-');
    if trimmed.is_empty() {
        "default".to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn scenarios_root_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let base = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    Ok(base.join("scenarios"))
}

fn project_path(root: &Path, kind: &str, id: &str) -> PathBuf {
    let safe_kind = sanitize_segment(kind);
    let safe_id = sanitize_segment(id);
    root.join(safe_kind).join(format!("{safe_id}.json"))
}

fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create scenario directory: {e}"))?;
    }
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, bytes).map_err(|e| format!("Failed to write temp scenario file: {e}"))?;
    std::fs::rename(&tmp, path).map_err(|e| format!("Failed to finalize scenario file: {e}"))
}

pub fn save_project_in_dir(
    root: &Path,
    mut project: ScenarioProject,
) -> Result<ScenarioProject, String> {
    let now = now_ms();
    project.kind = sanitize_segment(&project.kind);
    if project.id.trim().is_empty() {
        project.id = format!("scn-{now}");
    } else {
        project.id = sanitize_segment(&project.id);
    }
    if project.created_at_ms == 0 {
        project.created_at_ms = now;
    }
    project.updated_at_ms = now;

    let path = project_path(root, &project.kind, &project.id);
    let json = serde_json::to_vec_pretty(&project)
        .map_err(|e| format!("Failed to serialize scenario project: {e}"))?;
    write_atomic(&path, &json)?;
    Ok(project)
}

pub fn get_project_in_dir(
    root: &Path,
    kind: &str,
    id: &str,
) -> Result<Option<ScenarioProject>, String> {
    let path = project_path(root, kind, id);
    if !path.is_file() {
        return Ok(None);
    }
    let raw = std::fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read scenario project: {e}"))?;
    let project: ScenarioProject = serde_json::from_str(&raw)
        .map_err(|e| format!("Failed to parse scenario project: {e}"))?;
    Ok(Some(project))
}

pub fn delete_project_in_dir(root: &Path, kind: &str, id: &str) -> Result<bool, String> {
    let path = project_path(root, kind, id);
    if !path.is_file() {
        return Ok(false);
    }
    std::fs::remove_file(&path).map_err(|e| format!("Failed to delete scenario project: {e}"))?;
    Ok(true)
}

pub fn list_projects_in_dir(
    root: &Path,
    kind_filter: Option<&str>,
) -> Result<Vec<ScenarioProjectSummary>, String> {
    if !root.is_dir() {
        return Ok(Vec::new());
    }

    let mut kind_dirs: Vec<PathBuf> = Vec::new();
    if let Some(kind) = kind_filter.map(str::trim).filter(|s| !s.is_empty()) {
        let dir = root.join(sanitize_segment(kind));
        if dir.is_dir() {
            kind_dirs.push(dir);
        }
    } else if let Ok(entries) = std::fs::read_dir(root) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                kind_dirs.push(p);
            }
        }
    }

    let mut summaries = Vec::new();
    for dir in kind_dirs {
        let Ok(files) = std::fs::read_dir(&dir) else {
            continue;
        };
        for file in files.flatten() {
            let path = file.path();
            if path.extension().and_then(|e| e.to_str()) != Some("json") {
                continue;
            }
            let Ok(raw) = std::fs::read_to_string(&path) else {
                continue;
            };
            let Ok(project) = serde_json::from_str::<ScenarioProject>(&raw) else {
                continue;
            };
            summaries.push(ScenarioProjectSummary {
                id: project.id,
                kind: project.kind,
                title: project.title,
                created_at_ms: project.created_at_ms,
                updated_at_ms: project.updated_at_ms,
                item_count: project.items.len(),
                voice_count: project.voice_cast.len(),
                export_profile: project.export_profile,
            });
        }
    }

    summaries.sort_by(|a, b| b.updated_at_ms.cmp(&a.updated_at_ms));
    Ok(summaries)
}

/// Losslessly compiles any `ScenarioProject` into standard Markdown with inline
/// `<!-- voice: ... -->` and `<!-- pause: ...ms -->` directives so it can be synthesized
/// via `tts-core` or saved as a standard Markdown document on demand.
pub fn compile_project_to_markdown(
    project: &ScenarioProject,
    default_voice: &str,
    _default_rate: &str,
    _default_pitch: &str,
) -> String {
    let cast_map: HashMap<&str, &ScenarioVoiceCast> = project
        .voice_cast
        .iter()
        .map(|c| (c.id.as_str(), c))
        .collect();

    let mut out = String::new();
    let mut current_voice = default_voice.to_string();

    for item in &project.items {
        let trimmed = item.text.trim();
        if trimmed.is_empty() {
            continue;
        }

        let role = item.role_id.as_deref().and_then(|id| cast_map.get(id).copied());
        let item_voice = item
            .voice
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| role.map(|r| r.voice.as_str()))
            .unwrap_or(default_voice);

        if item_voice != current_voice {
            out.push_str(&format!("<!-- voice: {} -->\n", item_voice.trim()));
            current_voice = item_voice.to_string();
        }
        if item.pause_before_ms > 0 {
            out.push_str(&format!("<!-- pause: {}ms -->\n", item.pause_before_ms));
        }

        out.push_str(trimmed);
        out.push_str("\n\n");
    }

    out.trim_end().to_string()
}

/// Compiles a `ScenarioProject` directly into `tts-core` `DocumentBlock[]` (preserving
/// per-item / per-role voice, rate, pitch, and pause overrides with SHA-256 content hashes)
/// plus the equivalent standard Markdown script.
pub fn compile_project(
    project: &ScenarioProject,
    default_voice: &str,
    default_rate: &str,
    default_pitch: &str,
) -> CompiledScenarioResult {
    let markdown = compile_project_to_markdown(project, default_voice, default_rate, default_pitch);
    let cast_map: HashMap<&str, &ScenarioVoiceCast> = project
        .voice_cast
        .iter()
        .map(|c| (c.id.as_str(), c))
        .collect();

    let mut blocks = Vec::new();
    for item in &project.items {
        let trimmed = item.text.trim();
        if trimmed.is_empty() {
            continue;
        }
        let role = item.role_id.as_deref().and_then(|id| cast_map.get(id).copied());
        let voice = item
            .voice
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| role.map(|r| r.voice.as_str()))
            .unwrap_or(default_voice)
            .trim()
            .to_string();
        let rate = item
            .rate
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| role.and_then(|r| r.rate.as_deref()))
            .unwrap_or(default_rate)
            .trim()
            .to_string();
        let pitch = item
            .pitch
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .or_else(|| role.and_then(|r| r.pitch.as_deref()))
            .unwrap_or(default_pitch)
            .trim()
            .to_string();

        // Parse each item through `parse_markdown_blocks` so Markdown cleanup stays 100% consistent.
        let parsed = parse_markdown_blocks(
            trimmed,
            &ParseOptions {
                default_voice: voice.clone(),
                default_rate: rate.clone(),
                default_pitch: pitch.clone(),
            },
        );
        for (sub_idx, mut blk) in parsed.into_iter().enumerate() {
            let idx = blocks.len();
            blk.id = format!("blk-{:03}", idx + 1);
            blk.index = idx;
            blk.kind = BlockKind::Paragraph;
            blk.pause_before_ms = if sub_idx == 0 { item.pause_before_ms } else { 0 };
            blk.content_hash = compute_block_hash(&blk.plain_text, &blk.voice, &blk.rate, &blk.pitch);
            blocks.push(blk);
        }
    }

    CompiledScenarioResult { markdown, blocks }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_scenarios_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "voxfoundry-scenarios-test-{label}-{}",
            uuid::Uuid::new_v4().simple()
        ));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn sample_project(kind: &str, id: &str, title: &str) -> ScenarioProject {
        ScenarioProject {
            id: id.to_string(),
            kind: kind.to_string(),
            title: title.to_string(),
            created_at_ms: 0,
            updated_at_ms: 0,
            voice_cast: vec![
                ScenarioVoiceCast {
                    id: "host".into(),
                    name: "Host".into(),
                    voice: "zh-CN-YunxiNeural".into(),
                    rate: Some("+5%".into()),
                    pitch: None,
                    color: Some("#3b82f6".into()),
                },
                ScenarioVoiceCast {
                    id: "guest".into(),
                    name: "Guest".into(),
                    voice: "zh-CN-XiaoxiaoNeural".into(),
                    rate: None,
                    pitch: None,
                    color: Some("#10b981".into()),
                },
            ],
            items: vec![
                ScenarioItem {
                    id: "item-1".into(),
                    role_id: Some("host".into()),
                    label: Some("Opening".into()),
                    text: "欢迎来到本期播客！".into(),
                    pause_before_ms: 0,
                    voice: None,
                    rate: None,
                    pitch: None,
                    metadata: serde_json::json!({}),
                },
                ScenarioItem {
                    id: "item-2".into(),
                    role_id: Some("guest".into()),
                    label: Some("Reply".into()),
                    text: "大家好，很高兴来做客。".into(),
                    pause_before_ms: 350,
                    voice: None,
                    rate: None,
                    pitch: None,
                    metadata: serde_json::json!({}),
                },
            ],
            rules: ScenarioRules {
                target_lufs: Some(-16.0),
                ..Default::default()
            },
            export_profile: "podcast-multitrack".into(),
        }
    }

    #[test]
    fn sanitizes_path_traversal_segments() {
        assert_eq!(sanitize_segment("../etc/passwd"), "etc-passwd");
        assert_eq!(sanitize_segment("  wechat-dialogue  "), "wechat-dialogue");
        assert_eq!(sanitize_segment("///"), "default");
    }

    #[test]
    fn save_list_get_delete_roundtrip() {
        let root = temp_scenarios_dir("crud");
        let p1 = save_project_in_dir(&root, sample_project("podcast", "ep-1", "Episode 1")).unwrap();
        let p2 = save_project_in_dir(&root, sample_project("short-video", "sv-1", "Hook 1")).unwrap();

        let all = list_projects_in_dir(&root, None).unwrap();
        assert_eq!(all.len(), 2);

        let podcasts = list_projects_in_dir(&root, Some("podcast")).unwrap();
        assert_eq!(podcasts.len(), 1);
        assert_eq!(podcasts[0].id, p1.id);
        assert_eq!(podcasts[0].item_count, 2);

        let loaded = get_project_in_dir(&root, "short-video", &p2.id)
            .unwrap()
            .expect("should load saved project");
        assert_eq!(loaded.title, "Hook 1");

        assert!(delete_project_in_dir(&root, "podcast", &p1.id).unwrap());
        assert!(get_project_in_dir(&root, "podcast", &p1.id).unwrap().is_none());

        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn compiles_scenario_project_into_synthesis_blocks_with_voices_and_pauses() {
        let proj = sample_project("podcast", "ep-1", "Episode 1");
        let compiled = compile_project(&proj, "en-US-AndrewMultilingualNeural", "+0%", "+0Hz");

        assert_eq!(compiled.blocks.len(), 2);
        assert_eq!(compiled.blocks[0].voice, "zh-CN-YunxiNeural");
        assert_eq!(compiled.blocks[0].rate, "+5%");
        assert_eq!(compiled.blocks[0].pause_before_ms, 0);

        assert_eq!(compiled.blocks[1].voice, "zh-CN-XiaoxiaoNeural");
        assert_eq!(compiled.blocks[1].rate, "+0%");
        assert_eq!(compiled.blocks[1].pause_before_ms, 350);
        assert!(!compiled.blocks[0].content_hash.is_empty());
        assert_ne!(compiled.blocks[0].content_hash, compiled.blocks[1].content_hash);
    }
}
