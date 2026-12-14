use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum BlockKind {
    Heading { level: u8 },
    Paragraph,
    Quote,
    ListItem,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DocumentBlock {
    pub id: String,
    pub index: usize,
    pub kind: BlockKind,
    pub raw_markdown: String,
    pub plain_text: String,
    pub voice: String,
    pub rate: String,
    pub pitch: String,
    pub content_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ParseOptions {
    pub default_voice: String,
    pub default_rate: String,
    pub default_pitch: String,
}

impl Default for ParseOptions {
    fn default() -> Self {
        Self {
            default_voice: "en-US-AndrewMultilingualNeural".to_string(),
            default_rate: "+0%".to_string(),
            default_pitch: "+0Hz".to_string(),
        }
    }
}

/// Computes a deterministic SHA-256 hash of a block's synthesis inputs so unchanged blocks
/// can be skipped during incremental batch synthesis.
pub fn compute_block_hash(plain_text: &str, voice: &str, rate: &str, pitch: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(plain_text.as_bytes());
    hasher.update(b"\x1f");
    hasher.update(voice.as_bytes());
    hasher.update(b"\x1f");
    hasher.update(rate.as_bytes());
    hasher.update(b"\x1f");
    hasher.update(pitch.as_bytes());
    hex::encode(hasher.finalize())
}

/// Parses Markdown or plain text into structured speech blocks.
/// Supports inline voice directives such as `<!-- voice: zh-CN-YunxiNeural -->`
/// or `[voice: en-US-AvaMultilingualNeural]` placed on the line before a block.
pub fn parse_markdown_blocks(input: &str, options: &ParseOptions) -> Vec<DocumentBlock> {
    let mut blocks = Vec::new();
    let mut current_lines: Vec<&str> = Vec::new();
    let mut pending_voice: Option<String> = None;
    let mut in_code_fence = false;

    let flush = |lines: &mut Vec<&str>,
                 pending_voice: &mut Option<String>,
                 blocks: &mut Vec<DocumentBlock>| {
        if lines.is_empty() {
            return;
        }
        let raw = lines.join("\n").trim().to_string();
        lines.clear();
        if raw.is_empty() {
            return;
        }

        let (kind, cleaned_body) = classify_block(&raw);
        let plain_text = strip_inline_markdown(&cleaned_body);
        if !has_speakable_content(&plain_text) {
            return;
        }

        let voice = pending_voice
            .take()
            .unwrap_or_else(|| options.default_voice.clone());
        let index = blocks.len();
        let hash = compute_block_hash(
            &plain_text,
            &voice,
            &options.default_rate,
            &options.default_pitch,
        );

        blocks.push(DocumentBlock {
            id: format!("blk-{:03}", index + 1),
            index,
            kind,
            raw_markdown: raw,
            plain_text,
            voice,
            rate: options.default_rate.clone(),
            pitch: options.default_pitch.clone(),
            content_hash: hash,
        });
    };

    for line in input.lines() {
        let trimmed = line.trim();

        if trimmed.starts_with("```") {
            in_code_fence = !in_code_fence;
            flush(&mut current_lines, &mut pending_voice, &mut blocks);
            continue;
        }
        if in_code_fence {
            continue;
        }

        if let Some(voice) = extract_voice_directive(trimmed) {
            flush(&mut current_lines, &mut pending_voice, &mut blocks);
            pending_voice = Some(voice);
            continue;
        }

        if trimmed.is_empty() || is_non_speakable_md_line(trimmed) {
            flush(&mut current_lines, &mut pending_voice, &mut blocks);
            continue;
        }

        if trimmed.starts_with('#')
            || trimmed.starts_with("- ")
            || trimmed.starts_with("* ")
            || trimmed.starts_with("> ")
        {
            flush(&mut current_lines, &mut pending_voice, &mut blocks);
            current_lines.push(line);
            flush(&mut current_lines, &mut pending_voice, &mut blocks);
            continue;
        }

        current_lines.push(line);
    }

    flush(&mut current_lines, &mut pending_voice, &mut blocks);
    blocks
}

fn is_non_speakable_md_line(trimmed: &str) -> bool {
    // Horizontal rules: ---, ***, ___
    if trimmed.len() >= 3
        && (trimmed.chars().all(|c| c == '-' || c.is_whitespace())
            || trimmed.chars().all(|c| c == '*' || c.is_whitespace())
            || trimmed.chars().all(|c| c == '_' || c.is_whitespace()))
    {
        return true;
    }
    // Markdown table divider rows: | --- | :---: |
    if trimmed.contains('|')
        && trimmed
            .chars()
            .all(|c| matches!(c, '|' | '-' | ':' | ' ' | '\t'))
    {
        return true;
    }
    false
}

/// Returns true only if the cleaned text has at least one speakable letter or digit.
/// Prevents punctuation-only blocks (e.g. `---`, `...`, `|`) from causing Edge TTS
/// to return zero audio frames.
pub fn has_speakable_content(text: &str) -> bool {
    text.chars().any(|c| c.is_alphanumeric())
}

fn extract_voice_directive(line: &str) -> Option<String> {
    if let Some(inner) = line.strip_prefix("<!--").and_then(|s| s.strip_suffix("-->")) {
        let inner = inner.trim();
        if let Some(rest) = inner.strip_prefix("voice:") {
            let v = rest.trim();
            if !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    if let Some(inner) = line.strip_prefix("[voice:").and_then(|s| s.strip_suffix(']')) {
        let v = inner.trim();
        if !v.is_empty() {
            return Some(v.to_string());
        }
    }
    None
}

fn classify_block(raw: &str) -> (BlockKind, String) {
    let trimmed = raw.trim();
    if trimmed.starts_with('#') {
        let level = trimmed.chars().take_while(|&c| c == '#').count().min(6) as u8;
        let body = trimmed[level as usize..].trim().to_string();
        return (BlockKind::Heading { level }, body);
    }
    if let Some(body) = trimmed.strip_prefix("> ") {
        return (BlockKind::Quote, body.trim().to_string());
    }
    if let Some(body) = trimmed
        .strip_prefix("- ")
        .or_else(|| trimmed.strip_prefix("* "))
    {
        return (BlockKind::ListItem, body.trim().to_string());
    }
    (BlockKind::Paragraph, trimmed.to_string())
}

/// Strips Markdown formatting, badge links, images, HTML tags, and bare URLs
/// so only clean, natural speakable prose is sent to TTS.
pub fn strip_inline_markdown(input: &str) -> String {
    // 1. Remove nested image-badge links: [![alt](img)](href)
    let mut s = remove_nested_badges(input);
    // 2. Remove standalone images: ![alt](url)
    s = remove_md_images(&s);
    // 3. Replace standard links [label](url) -> label
    s = unwrap_md_links(&s);
    // 4. Strip inline HTML tags <...>
    s = strip_html_tags(&s);
    // 5. Strip bare http(s):// URLs
    s = strip_bare_urls(&s);
    // 6. Remove inline markdown formatting markers
    let cleaned: String = s
        .chars()
        .filter(|&c| !matches!(c, '*' | '_' | '`' | '~' | '|'))
        .collect();

    cleaned
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .trim()
        .to_string()
}

fn remove_nested_badges(input: &str) -> String {
    let chars: Vec<char> = input.chars().collect();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '[' && i + 2 < chars.len() && chars[i + 1] == '!' && chars[i + 2] == '[' {
            // Skip [![...](...)](...)
            if let Some(after_img) = skip_bracket_paren(&chars, i + 2) {
                if after_img < chars.len() && chars[after_img] == ']' {
                    if after_img + 1 < chars.len() && chars[after_img + 1] == '(' {
                        if let Some(end) = skip_paren(&chars, after_img + 1) {
                            i = end;
                            continue;
                        }
                    }
                    i = after_img + 1;
                    continue;
                }
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn remove_md_images(input: &str) -> String {
    let chars: Vec<char> = input.chars().collect();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '!' && i + 1 < chars.len() && chars[i + 1] == '[' {
            if let Some(end) = skip_bracket_paren(&chars, i + 1) {
                i = end;
                continue;
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn unwrap_md_links(input: &str) -> String {
    let chars: Vec<char> = input.chars().collect();
    let mut out = String::with_capacity(input.len());
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '[' {
            if let Some((label, next_i)) = parse_md_link(&chars, i) {
                out.push_str(&label);
                i = next_i;
                continue;
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn strip_html_tags(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => in_tag = true,
            '>' if in_tag => in_tag = false,
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    out
}

fn strip_bare_urls(input: &str) -> String {
    input
        .split_whitespace()
        .filter(|tok| !tok.starts_with("http://") && !tok.starts_with("https://"))
        .collect::<Vec<_>>()
        .join(" ")
}

fn skip_paren(chars: &[char], open_paren: usize) -> Option<usize> {
    let mut depth = 0usize;
    let mut k = open_paren;
    while k < chars.len() {
        match chars[k] {
            '(' => depth += 1,
            ')' => {
                depth -= 1;
                if depth == 0 {
                    return Some(k + 1);
                }
            }
            _ => {}
        }
        k += 1;
    }
    None
}

fn skip_bracket_paren(chars: &[char], open_bracket: usize) -> Option<usize> {
    let mut j = open_bracket + 1;
    while j < chars.len() && chars[j] != ']' {
        j += 1;
    }
    if j + 1 >= chars.len() || chars[j + 1] != '(' {
        return None;
    }
    skip_paren(chars, j + 1)
}

fn parse_md_link(chars: &[char], open_bracket: usize) -> Option<(String, usize)> {
    let mut j = open_bracket + 1;
    while j < chars.len() && chars[j] != ']' {
        j += 1;
    }
    if j + 1 >= chars.len() || chars[j + 1] != '(' {
        return None;
    }
    let label: String = chars[open_bracket + 1..j].iter().collect();
    let end = skip_paren(chars, j + 1)?;
    Some((label, end))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IncrementalPlan {
    pub cache_hits: Vec<String>,
    pub to_synthesize: Vec<String>,
}

/// Compares parsed blocks against a map of `block_id -> previous_content_hash` (or hash set)
/// to determine which blocks can reuse cached audio and which need synthesis.
pub fn plan_incremental_synthesis(
    blocks: &[DocumentBlock],
    cached_hashes: &HashMap<String, String>,
) -> IncrementalPlan {
    let mut cache_hits = Vec::new();
    let mut to_synthesize = Vec::new();

    for block in blocks {
        let is_hit = cached_hashes
            .values()
            .any(|h| h == &block.content_hash);
        if is_hit {
            cache_hits.push(block.id.clone());
        } else {
            to_synthesize.push(block.id.clone());
        }
    }

    IncrementalPlan {
        cache_hits,
        to_synthesize,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_headings_directives_and_paragraphs() {
        let md = r#"
# Welcome to Edge TTS Studio

<!-- voice: zh-CN-YunxiNeural -->
你好世界，这是一个 **零配置** 的语音合成工具。

Read more at [Edge TTS Studio](https://github.com/TideSparrow/edge-tts-studio).
"#;
        let blocks = parse_markdown_blocks(md, &ParseOptions::default());
        assert_eq!(blocks.len(), 3);
        assert_eq!(blocks[0].kind, BlockKind::Heading { level: 1 });
        assert_eq!(blocks[0].plain_text, "Welcome to Edge TTS Studio");
        assert_eq!(blocks[1].voice, "zh-CN-YunxiNeural");
        assert_eq!(blocks[1].plain_text, "你好世界，这是一个 零配置 的语音合成工具。");
        assert_eq!(blocks[2].plain_text, "Read more at Edge TTS Studio.");
    }

    #[test]
    fn strips_nested_badges_html_and_urls() {
        let md = r#"
# Title

[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Stars](https://img.shields.io/github/stars/TideSparrow/TextToVoiceStudio?style=flat)](https://github.com/TideSparrow/TextToVoiceStudio)

Visit https://example.com and <b>read</b> [Docs](https://example.com/docs).
"#;
        let blocks = parse_markdown_blocks(md, &ParseOptions::default());
        assert_eq!(blocks.len(), 2);
        assert_eq!(blocks[0].plain_text, "Title");
        assert_eq!(blocks[1].plain_text, "Visit and read Docs.");
    }

    #[test]
    fn skips_horizontal_rules_and_punctuation_only_blocks() {
        let md = "# Title\n\n---\n\n| Col1 | Col2 |\n| --- | --- |\n\n...\n\nReal paragraph.";
        let blocks = parse_markdown_blocks(md, &ParseOptions::default());
        assert_eq!(blocks.len(), 3);
        assert_eq!(blocks[0].plain_text, "Title");
        assert_eq!(blocks[1].plain_text, "Col1 Col2");
        assert_eq!(blocks[2].plain_text, "Real paragraph.");
    }

    #[test]
    fn detects_incremental_cache_hits() {
        let md = "# Title\n\nFirst paragraph.\n\nSecond paragraph.";
        let blocks = parse_markdown_blocks(md, &ParseOptions::default());
        let mut cache = HashMap::new();
        cache.insert(blocks[0].id.clone(), blocks[0].content_hash.clone());
        cache.insert(blocks[1].id.clone(), blocks[1].content_hash.clone());

        let plan = plan_incremental_synthesis(&blocks, &cache);
        assert_eq!(plan.cache_hits.len(), 2);
        assert_eq!(plan.to_synthesize, vec![blocks[2].id.clone()]);
    }
}
