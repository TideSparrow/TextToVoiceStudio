# Edge TTS Studio

**Free, lightweight desktop app & web player for Edge Neural TTS and offline voices — batch Markdown to MP3, SRT/VTT subtitles, and real-time sentence-level highlight sync. No API key required.**

[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Release platforms](https://img.shields.io/badge/Release-macOS%20%7C%20Windows%20%7C%20Linux-475569)](https://github.com/TideSparrow/edge-tts-studio/releases/latest)
[![GitHub stars](https://img.shields.io/github/stars/TideSparrow/edge-tts-studio?style=flat)](https://github.com/TideSparrow/edge-tts-studio/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

English | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md)

---

## Why Edge TTS Studio?

Most `edge-tts` GUIs only paste text and save a single MP3. **Edge TTS Studio** turns `edge-tts` (and optional offline local neural voices) into a complete audio-content studio:

- **100% Free & Zero Setup**: Native ~10MB Tauri desktop app (no Python/Node required). Built-in Microsoft Edge Neural TTS (`zh-CN-YunxiNeural`, `en-US-AndrewMultilingualNeural`, 300+ voices) with zero API keys.
- **Exact Sentence-Level Highlight Sync**: Automatically captures `SentenceBoundary` timestamps, aligns them back to your source text (`cues.json`), and lets readers click any sentence to jump playback.
- **Markdown Batch & Incremental Synthesis**: Import Markdown docs or scripts, assign different voices per block, and re-synthesize only changed paragraphs via SHA-256 content hashing.
- **One-Click Multi-Format Export**: Export `MP3` + `SRT` / `VTT` subtitles + `cues.json` + 1-line `<edge-tts-player>` web embed code (optional Cloudflare R2 / S3 upload).
- **Built-in Auto-Updater**: Seamless one-click in-app updates via GitHub Releases — if upstream TTS endpoints ever change, updates roll out automatically.
- **Extensible Engine Layer**: Defaults to Edge Neural TTS, with pluggable support for offline local TTS (`Kokoro` / `Sherpa-ONNX`) and BYOK cloud APIs (`OpenAI`, `MiniMax`, `Azure`).

## Planned Architecture

```text
edge-tts-studio/
├── apps/
│   ├── desktop/          # Tauri 2.0 desktop app (React + Rust + Auto-Updater)
│   └── web-demo/         # Interactive Live Demo & embed docs (Cloudflare Pages)
├── packages/
│   ├── player/           # Zero-dependency <edge-tts-player> Web Component
│   └── cli/              # CLI for CI/CD static site audio generation
└── crates/
    └── tts-core/         # Pure Rust Edge TTS WebSocket client, cue aligner & SRT/VTT exporter
```

## Roadmap

- [x] Product & SEO keyword planning + UI mockups
- [ ] `crates/tts-core`: Pure Rust Edge Neural TTS + `SentenceBoundary` aligner + SRT/VTT/JSON export
- [ ] `apps/desktop`: Tauri 2.0 UI (Markdown editor, live sentence highlight preview, waveform bar, built-in updater, Buy Me a Coffee)
- [ ] `packages/player`: 1-line embeddable web audio reader component
- [ ] `apps/web-demo`: Live Demo site + GitHub Actions auto-release (`macOS` / `Windows` / `Linux`)
- [ ] Offline local TTS engine (`Kokoro` / `Sherpa-ONNX`) & BYOK providers

## Support

If Edge TTS Studio saves you time, consider [buying me a coffee](https://buymeacoffee.com/marklongpcm) to support ongoing maintenance and new features.

## More Projects by TideSparrow

- [Browser Game Hub](https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=en) — Play free browser games instantly with no downloads.
- [Shadowing English](https://github.com/TideSparrow/shadowing-english) — Cross-platform English shadowing & subtitle practice app.
