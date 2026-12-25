# Text to Voice Studio — 15-Day Roadmap to v1.0.0

> Target: Ship steady, focused daily updates over **15 days** (2026-12-14 → 2026-12-28), evolving into a rock-solid, cross-platform, Agent-ready **`v1.0.0`** release across macOS, Windows, Linux, Android, and MCP.

## Daily Maintenance Routine (Every Day Before Feature Work)

1. **Check GitHub Issues & PRs**: Inspect new bug reports, feature requests, and community PRs (`gh issue list --repo TideSparrow/TextToVoiceStudio --state open`, `gh pr list --repo TideSparrow/TextToVoiceStudio --state open`). Prioritize reproducible bugs (P0/P1) before new features.
2. **Check Edge TTS Health & Release CI**: Verify `.github/workflows/tts-health.yml` and the latest release workflow are green (catch upstream Microsoft Edge endpoint/DRM changes early).
3. **Execute the Day's Milestone**: Build, test (`cargo test`, `pnpm typecheck`, `pnpm build`), update docs/i18n and `CHANGELOG.md` (with bilingual `### What's Changed` + `### 更新说明` under `## vX.Y.Z` so GitHub Release notes are populated automatically), commit, push, and tag the daily release.

## Completed Milestones (Days 1–12 · `v0.1.0` → `v0.8.5`)

| Day | Date | Shipped Version | Completed Deliverables |
| --- | --- | --- | --- |
| **Day 1** | 2026-12-14 | `v0.1.0` – `v0.1.5` | Pure Rust `tts-core` + `tts-mcp` stdio server, 4-platform CI, Tauri sidecar bundling (`edge-tts-mcp`), signed releases & `latest.json` auto-updater, long-text chunking & `<!-- pause: ... -->` directives. |
| **Day 2** | 2026-12-15 | `v0.1.6` – `v0.1.11` | Direct export to default folder with Finder/Explorer reveal, Global Quick-Read Floating Orb, separated Quick Reads library, draggable orb, macOS permission reset, localized READMEs & walkthrough videos. |
| **Day 3** | 2026-12-16 | `v0.1.12` – `v0.2.0` | Shared SHA-256 disk audio cache (documents + Quick Read clippings) with Settings cache manager (toggle, LRU limit, clear/open folder), OS-aware shortcut key labels, reliable cursor-monitor orb positioning, global Esc dismiss, and non-activating orb close. |
| **Day 4** | 2026-12-17 | `v0.3.0` – `v0.3.1` | Persistent default speech rate & pitch across restarts; star/pin favorite voices with tabbed Voice Picker dropdown (Favorites / Recent / Featured / All) and Voice Packs Favorites filter & quick bar across all 6 UI locales; true macOS non-activating `NSPanel` floating orb, reliable Dock reopen, and single-instance handoff (no duplicate icons on update/reinstall). |
| **Day 5** | 2026-12-18 | `v0.3.2` – `v0.3.3` | Draft-until-ready release pipeline with `latest.json` verification and manual update error reporting; automatic Gitee repo & release sync workflows; scrollable/collapsible block chips bar, click-to-jump paragraph, and inline block voice switcher popover. |
| **Day 6** | 2026-12-19 | `v0.4.0` | Shared local MCP generation history (`mcp-history.json`) logged automatically by `edge-tts-mcp` (`synthesize_speech` & `synthesize_markdown`); desktop "Recent MCP Outputs" slide-over drawer with search, inline audio audition player, Finder/Explorer reveal, copy path, clear/remove actions across all 6 UI locales; hardened Gitee Release sync workflow (`--http1.1`, retries, 45m timeout). |
| **Day 7** | 2026-12-20 | `v0.5.0` | True Multi-Document Batch Queue: cooperative cancellation & per-block progress streaming in `tts-core` and Tauri (`start_batch_synthesis`, `cancel_batch_synthesis`, `synthesize_batch_document`); dedicated Batch Queue UI with multi-doc selection, `.md`/`.txt` import, overall + per-doc progress bars, cancellation, retry, one-click batch export (MP3, MP3+SRT+VTT, Web Bundles), collapsible SHA-256 block inspector across all 6 UI locales; auto-generated GitHub Release notes & Gitee tag sync fix. |
| **Day 8** | 2026-12-21 | `v0.5.1` | Editor & Player Ergonomics: unified keyboard shortcuts (`⌘/Ctrl+Enter` synthesize, `Space`/`K` play/pause, `←`/`→`/`J`/`L` prev/next sentence, `Shift+←`/`→` seek ±5s, `-`/`+`/`0` speed, `?`/`⌘/` shortcuts help) in Desktop & `<edge-tts-player>`, Prev/Next sentence transport buttons & active-sentence auto-scroll; 60fps audio playhead sync & pointer-capture drag waveform scrubbing with hover/scrub timestamp & cue preview tooltip; subtitle export polish (`SubtitleOptions` in `tts-core` & Desktop Export UI with CJK-aware line wrapping, overlap clamping, `-->` sanitization, trailing punctuation strip, UTF-8 BOM, live SRT/VTT preview & one-click copy) across all 6 UI locales. |
| **Day 9** | 2026-12-22 – 2026-12-23 | `v0.6.0` – `v0.6.4` | Offline Local Voice Cloning (`F5-TTS MLX` / `PyTorch` / Custom HTTP endpoint), Record My Voice 3-step studio, multi-engine mixing & Smart Block Splitting, Chinese number/date normalization & Custom Pronunciation Rules dictionary, Quick Read local voice routing & Header voice sync, and app-wide macOS click responsiveness & main-thread offloading. |
| **Day 10** | 2026-12-23 | `v0.7.0` – `v0.7.1` | Mobile / Android Responsive Polish: edge-to-edge `viewport-fit=cover` + `100dvh` safe-area layout, slide-over mobile Navigation & Document Drawer, portrait Editor/Preview segmented toggle, compact mobile player bar with collapsible Player & Quick Export Bottom Sheet, bottom-sheet modals/popovers (`Settings`, `VoicePicker`, `BlockVoice`, `RecordMyVoice`, `Help`) with 44px touch targets across all 6 UI locales; plus macOS Quick Read floating orb non-activating focus guard fix (`v0.7.1`). |
| **Day 11** | 2026-12-24 | `v0.8.0` | Pluggable `TtsEngine` trait abstraction in `tts-core` + BYOK Cloud TTS providers (OpenAI TTS, MiniMax Speech `t2a_v2`, Azure Speech SSML) with local-only key storage, live connection testing, `Settings → Cloud TTS (BYOK)` across 6 UI locales, Cloud voice tab in Voice Picker / Block Voice Popover / Quick Read; plus Quick Read orb Rust export & multi-monitor fixes and removal of flaky `sync-gitee-release.yml`. |
| **Day 12** | 2026-12-25 | `v0.8.5` | Cloudflare R2 / S3 One-Click Upload (zero-dependency Rust AWS SigV4 uploader, `Settings → Cloud Storage (R2 / S3)` across 6 UI locales, one-click upload of `MP3 + cues.json + voxfoundry-player.js` with auto-copied `<voxfoundry-player>` snippet); plus **Fish Audio BYOK Cloud TTS** (`fish:*`, custom `reference_id` voices, inline emotion tags & subtitle stripping), **Azure SSML Emotion Styles & Intensity**, and per-provider cloud cache fingerprinting. |

## Remaining Daily Schedule (Days 13–15 · `v0.9.0` → `v1.0.0`)

| Day | Date | Target Version | Focus Area | Deliverables |
| --- | --- | --- | --- | --- |
| **Day 13** | 2026-12-26 | `v0.9.0` | **Reliability, Performance & Test Coverage** | Expand automated tests across `tts-core`, `tts-mcp`, and audio cache; audit large-document synthesis memory/latency and network retry recovery. |
| **Day 14** | 2026-12-27 | `v0.9.5` | **6-Language i18n, Accessibility & Web Demo Sync** | Proofread all 6 UI locales, verify keyboard navigation/focus states, and sync `apps/web-demo` with the latest `<edge-tts-player>` features. |
| **Day 15** | 2026-12-28 | **`v1.0.0`** | **Official v1.0.0 Launch** | Finalize documentation, showcase assets, release notes, and publish stable `v1.0.0` across macOS, Windows, Linux, Android, and MCP. |

## Next Phase (Route 2 · `v1.1.0` → `v2.0.0`)

Once **`v1.0.0`** is shipped, continue daily iterations with **[ROADMAP_SCENARIOS.md](./ROADMAP_SCENARIOS.md)** (Days 16–30 · 10 Scenario-Specific Studios with dedicated UI mockups in `docs/mockups/scenarios/`).
