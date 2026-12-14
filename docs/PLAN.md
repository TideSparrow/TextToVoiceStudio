# Text to Voice Studio — Implementation Plan

## Goal
Build **Text to Voice Studio** (`TideSparrow/TextToVoiceStudio`): a lightweight (~10MB) cross-platform Tauri 2.0 desktop app + embeddable web audio reader player (`<edge-tts-player>`) + Live Demo site.
- **Core differentiator**: Free Edge Neural TTS (zero API key) + exact `SentenceBoundary` timestamp alignment (`cues.json`) + click-any-sentence jump + Markdown batch/incremental synthesis (SHA-256) + MP3/SRT/VTT export.
- **Built-in auto-updater**: `tauri-plugin-updater` backed by GitHub Releases `latest.json`.
- **Full i18n (App UI + Docs)**:
  - Multi-language READMEs (`en`, `zh-CN`, `ja`, `ko`, `es`, `fr`) with per-locale UTM links.
  - In-app i18n (`i18next` / typed JSON locale bundles for `en`, `zh-CN`, `ja`, `ko`, `es`, `fr`), auto-detecting OS locale with an instant in-app language switcher, and pinning recommended neural voices for the active language at the top of the voice picker.
- **Monetization & Traffic**:
  - Buy Me a Coffee: `https://buymeacoffee.com/marklongpcm` (sidebar pill, export-complete toast, `.github/FUNDING.yml`, Live Demo).
  - Cross-promotion: `Browser Game Hub` (`https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme`) & `Shadowing English` (`https://github.com/TideSparrow/shadowing-english`).

## Phase 1 (MVP)
1. **`crates/tts-core`** (Rust):
   - Pure Rust Edge Neural TTS WebSocket client (voice list + SSML + `SentenceBoundary` capture, no Python dependency).
   - Text/Markdown block parser + SHA-256 content hash for incremental synthesis.
   - Cue aligner (`blockId`, `startChar`, `endChar`, `start`, `end`) + SRT / VTT / `cues.json` exporters.
2. **`apps/desktop`** (Tauri 2.0 + React + Vite + Tailwind):
   - Clean light-editorial macOS/Windows UI: left sidebar (Markdown Docs, Batch Queue, Voice Packs, Export & R2, Buy Me a Coffee pill, version & update status badge), center Markdown/Script editor with voice chips, right live interactive reader preview (sentence highlight + click-to-jump), bottom waveform player bar (play/pause, scrubber, speed 1x–2x, MP3/SRT/Copy Embed).
   - `tauri-plugin-updater` wired to `https://github.com/TideSparrow/edge-tts-studio/releases/latest/download/latest.json` with top-right update toast.
3. **`packages/player`**:
   - Zero-dependency `<edge-tts-player>` Web Component replicating sentence highlight + click-to-jump.
4. **`apps/web-demo` & CI/CD**:
   - Interactive Live Demo site (Cloudflare Pages) with 1-line embed snippet, Buy Me a Coffee, and TideSparrow projects footer.
   - GitHub Actions: daily Edge TTS health check + tagged release builds for macOS (Apple Silicon / Intel) & Windows with auto-updater artifacts.

## Phase 2 (Post-MVP)
- Pluggable offline local TTS engine (`Sherpa-ONNX` / `Kokoro` voice packs).
- BYOK cloud providers (`OpenAI`, `MiniMax`, `Azure`) + direct Cloudflare R2 / S3 upload.
