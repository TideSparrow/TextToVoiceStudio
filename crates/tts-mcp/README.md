# `edge-tts-mcp` — Edge TTS Studio MCP Server

A pure-Rust, zero-dependency [Model Context Protocol (MCP)](https://modelcontextprotocol.io) stdio server for **Edge TTS Studio** (`tts-core`).

It lets AI agents (Antigravity, Claude Desktop, Claude Code, Cursor, Codex, etc.) directly generate free Microsoft Edge Neural TTS MP3 audio, SRT/VTT subtitles, and sentence-aligned `cues.json` files—no API key, no Python, and no Node runtime required.

## Build

```bash
cargo build --release -p tts-mcp
```

The compiled binary is at:

```text
target/release/edge-tts-mcp
```

## MCP Client Configuration

Add `edge-tts-studio` to your MCP client config (replace `/ABSOLUTE/PATH/TO/edge-tts-studio` with your local clone path):

```json
{
  "mcpServers": {
    "edge-tts-studio": {
      "command": "/ABSOLUTE/PATH/TO/edge-tts-studio/target/release/edge-tts-mcp",
      "args": []
    }
  }
}
```

## Available Tools

### 1. `list_voices`
List available Microsoft Edge Neural voices (300+ free voices), cached in memory per session.
- `locale` *(optional)*: Case-insensitive locale prefix filter (e.g. `"zh-CN"`, `"en-US"`, `"ja"`).
- `gender` *(optional)*: `"Male"` or `"Female"`.
- `search` *(optional)*: Substring search across `shortName`, `friendlyName`, and `locale`.
- `limit` *(optional, default `50`, max `500`)*: Maximum voices returned.
- `refresh` *(optional, default `false`)*: Re-fetch voice catalog from Microsoft Edge.

### 2. `synthesize_speech`
Synthesize plain text to an MP3 file on disk, with optional sentence-aligned subtitles.
- `text` *(required)*: Text to speak.
- `output_path` *(required)*: Destination `.mp3` path (parent directories are created automatically).
- `voice` *(optional, default `"en-US-AndrewMultilingualNeural"`)*: Voice `shortName` (e.g. `"zh-CN-XiaoxiaoNeural"`, `"zh-CN-YunxiNeural"`).
- `rate` *(optional, default `"+0%"`)*: Speaking rate (e.g. `"+15%"`, `"-10%"`).
- `pitch` *(optional, default `"+0Hz"`)*: Voice pitch (e.g. `"+5Hz"`, `"-5Hz"`).
- `volume` *(optional, default `"+0%"`)*: Volume adjustment.
- `subtitle_formats` *(optional)*: Array of `"srt"`, `"vtt"`, `"cues_json"` written alongside the MP3.
- `title` *(optional)*: Title stored in `cues.json`.

### 3. `synthesize_markdown`
Batch-synthesize a Markdown document or multi-speaker script into a combined MP3 plus `SRT`, `VTT`, and `cues.json`. Supports per-block voice directives (`<!-- voice: zh-CN-YunxiNeural -->` or `[voice: en-US-AvaMultilingualNeural]`) and incremental SHA-256 block caching across calls.
- `markdown` or `input_path` *(one required)*: Inline Markdown string or local file path.
- `output_dir` *(required)*: Output directory (created automatically).
- `base_name` *(optional)*: Output filename stem without extension.
- `title` *(optional)*: Document title stored in `cues.json`.
- `default_voice`, `default_rate`, `default_pitch` *(optional)*: Defaults for blocks without directives.
- `subtitle_formats` *(optional, default `["srt", "vtt", "cues_json"]`)*: Subtitle formats to write alongside the MP3.

### 4. `parse_markdown_script`
Dry-run parser that splits Markdown (inline or file) into speech blocks with resolved voices and SHA-256 hashes without calling the network.
