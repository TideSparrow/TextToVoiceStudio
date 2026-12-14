# Text to Voice Studio — 15-Day Roadmap to v1.0.0

> Target: Ship daily incremental updates over **15 days**, evolving from `v0.1.0` to a rock-solid, cross-platform, Agent-ready **`v1.0.0`** release across macOS, Windows, Linux, Android, and MCP.

## Daily Maintenance Routine (Every Day Before Feature Work)

1. **Check GitHub Issues & PRs**: Inspect new bug reports, feature requests, and community PRs (`gh issue list --repo TideSparrow/TextToVoiceStudio --state open`, `gh pr list --repo TideSparrow/TextToVoiceStudio --state open`). Prioritize reproducible bugs (P0/P1) before new features.
2. **Check Edge TTS Health & Release CI**: Verify `.github/workflows/tts-health.yml` and the latest release workflow are green (catch upstream Microsoft Edge endpoint/DRM changes early).
3. **Execute the Day's Milestone**: Build, test (`cargo test`, `pnpm typecheck`, `pnpm build`), update docs/i18n, commit, push, and tag the daily release.

## 15-Day Milestone Schedule

| Day | Target Version | Focus Area | Deliverables |
| --- | --- | --- | --- |
| **Day 1** | `v0.1.0` | **Foundation + MCP + 4-Platform CI** | Pure Rust `tts-core` + `tts-mcp` stdio server (`list_voices`, `synthesize_speech`, `synthesize_markdown`, `parse_markdown_script`), Settings modal with one-click MCP client connect & path settings, GitHub Actions release pipeline for macOS / Windows / Linux / Android + MCP binaries. |
| **Day 2** | `v0.2.0` | **Tauri Sidecar Bundling** | Bundle `edge-tts-mcp` directly inside macOS / Windows / Linux installers as a Tauri external sidecar so users never need Rust installed; auto-detect bundled sidecar in Settings. |
| **Day 3** | `v0.2.1` | **MCP Long-Text Chunking & Pause Directives** | Automatic sentence-boundary chunking in `tts-core` / `synthesize_speech` for 5,000+ character articles; add `<!-- pause: 600ms -->` silence insertion between paragraphs and speakers. |
| **Day 4** | `v0.3.0` | **Direct Export to Default Folder** | Desktop MP3 / SRT / VTT / `cues.json` exports write directly to the configured Default Export Directory with an instant "Reveal in Finder / Explorer" action. |
| **Day 5** | `v0.3.1` | **Persistent Disk Cache & Cache Manager** | Persist SHA-256 block audio cache on disk so restarts keep cache hits; show cache size and a "Clear Cache" button in Settings. |
| **Day 6** | `v0.4.0` | **Voice Favorites & Persistent Speech Defaults** | Persist default rate & pitch across restarts; star/pin favorite voices at the top of the Voice Picker & Voice Packs view. |
| **Day 7** | `v0.5.0` | **MCP Generation History & In-App Audition** | Log MCP-generated audio tasks (path, voice, duration, timestamp) to a shared local history file and add a "Recent MCP Outputs" drawer in the desktop app to play or reveal files. |
| **Day 8** | `v0.6.0` | **True Multi-Document Batch Queue** | Upgrade Batch Queue to process multiple Markdown documents in one click with per-doc progress bars, cancellation, and batch export. |
| **Day 9** | `v0.6.1` | **Mobile / Android Responsive Polish** | Optimize touch targets, collapsible bottom sheets, and compact player bar for Android portrait & tablet viewports. |
| **Day 10** | `v0.7.0` | **Pronunciation Dictionary & SSML Presets** | Add custom pronunciation/alias rules (e.g. acronyms, brand names, polyphonic Chinese characters) shared between Desktop and MCP. |
| **Day 11** | `v0.8.0` | **Pluggable TTS Engine Abstraction + BYOK Cloud** | Introduce `TtsEngine` trait in `tts-core` and add optional BYOK providers (OpenAI TTS / MiniMax / Azure) configurable in Settings. |
| **Day 12** | `v0.8.1` | **Cloudflare R2 / S3 One-Click Upload** | Add optional S3-compatible storage config in Settings; one-click upload MP3 + `cues.json` + `player.js` and auto-copy ready-to-embed `<edge-tts-player>` snippet. |
| **Day 13** | `v0.9.0` | **Signed Releases & Auto-Updater Activation** | Configure Tauri updater signing keys in CI, enable `latest.json` updater artifacts, and verify end-to-end in-app update flow. |
| **Day 14** | `v0.9.5` | **QA, Performance & Accessibility Pass** | End-to-end tests across `tts-core`, `tts-mcp`, `<edge-tts-player>`, keyboard navigation, error recovery, and 6-language i18n proofreading. |
| **Day 15** | **`v1.0.0`** | **Official v1.0.0 Launch** | Finalize documentation, demo site (`apps/web-demo`), release notes, and publish stable `v1.0.0` across macOS, Windows, Linux, Android, and MCP. |
