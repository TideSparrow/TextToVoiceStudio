# Changelog

All notable changes to **Text to Voice Studio** are documented here.
The GitHub Release workflow automatically reads the matching `## vX.Y.Z` section from this file when publishing a release.

## v0.5.1

### What's Changed
- **Editor & Player Keyboard Shortcuts**: Added unified keyboard shortcuts across the desktop app and exported `<edge-tts-player>` — `⌘/Ctrl+Enter` to synthesize, `Space`/`K` to play/pause, `←`/`→` (`J`/`L`, `[`/`]`) for previous/next sentence, `Shift+←`/`→` to seek ±5s, `-`/`+`/`0` to adjust/reset playback speed, and `?`/`⌘/` for the in-app shortcuts guide.
- **Sentence Transport & Auto-Scroll**: Added Previous/Next sentence buttons and an active sentence counter to the bottom player bar, with smooth auto-scrolling to keep the active sentence visible in the live reader preview.
- **Smoother 60fps Waveform Scrubbing**: Upgraded real MP3 playback to `requestAnimationFrame` 60fps playhead sync and pointer-capture drag scrubbing with a live playhead indicator and hover/scrub tooltip showing the exact timestamp and sentence snippet.
- **Subtitle Export Polish (SRT / VTT)**: Added `SubtitleOptions` (`to_srt_with_options` / `to_vtt_with_options`) in `tts-core` and a **Subtitle Export Options & Live Preview** panel in the Export tab — featuring CJK-aware line wrapping (`No wrap / 32 / 42 / 60`), overlapping timestamp clamping, `-->` sanitization, optional trailing punctuation stripping, UTF-8 BOM toggle (for Premiere Pro / CapCut / Windows), live SRT/VTT preview, and one-click copy across all 6 UI locales.

### 更新说明
- **编辑器与播放器快捷键**：桌面端及导出的 `<edge-tts-player>` 统一支持快捷键：`⌘/Ctrl+Enter` 开始合成、`Space`/`K` 播放/暂停、`←`/`→`（或 `J`/`L`、`[`/`]`）切换上一句/下一句、`Shift+←`/`→` 快退/快进 5 秒、`-`/`+`/`0` 调节/重置倍速、`?`/`⌘/` 打开快捷键一览。
- **逐句跳转与预览跟随**：底部播放栏新增上一句/下一句按钮与当前句计数，播放或快捷键切句时右侧阅读预览自动平滑滚动高亮当前句。
- **60fps 流畅波形拖拽**：真实音频播放升级为 `requestAnimationFrame` 60fps 播放头同步，波形条支持 Pointer Capture 拖拽定位，拖动与悬停时实时显示垂直播放头线、精确时间点与对应句子预览气泡。
- **字幕导出全面打磨（SRT / VTT）**：在 `tts-core` 新增 `SubtitleOptions`，并在导出页新增「字幕导出设置与实时预览」面板，支持中英文视觉宽度智能换行（`不换行 / 32 / 42 / 60`）、重叠时间戳自动修正、`-->` 符号转义、可选去除句尾标点、UTF-8 BOM 开关（兼容 Premiere / 剪映）、SRT/VTT 实时预览与一键复制（完整覆盖 6 语种界面）。

## v0.5.0

### What's Changed
- **True Multi-Document Batch Queue**: Upgrade the Batch Queue tab to synthesize multiple Markdown documents in one click with document selection, `.md` / `.txt` batch import, overall progress banner, and real-time per-document progress bars.
- **Cooperative Cancellation & Block Progress Streaming**: Add `TtsError::Cancelled`, `SynthesisProgress`, and `synthesize_markdown_document_with_progress` in `tts-core` plus Tauri commands (`start_batch_synthesis`, `cancel_batch_synthesis`, `synthesize_batch_document`) emitting live `batch-doc-progress` events.
- **One-Click Batch Export & Retry**: Batch-export all completed documents as **MP3**, **MP3 + SRT + VTT**, or **Web Player Bundles** into a single folder with slug deduplication and one-click folder reveal; retry failed/cancelled docs or play completed docs directly.
- **6-Language i18n & Collapsible SHA-256 Inspector**: Full localization across `en`, `zh-CN`, `ja`, `ko`, `es`, `fr`, plus a collapsible SHA-256 block breakdown inspector for the active document.
- **CI Release & Gitee Sync Fixes**: Switch GitHub Release creation to `--generate-notes` for future releases and use `--force` on Gitee tag pushes to avoid tag-exists race failures.

### 更新说明
- **多文档批量合成队列**：全面升级「批量队列」标签页，支持多选文档、批量导入 `.md` / `.txt`、一键队列合成、全局进度条与单文档实时进度条。
- **Rust 级实时进度与随时取消**：在 `tts-core` 新增 `SynthesisProgress` 进度回调与 `AtomicBool` 协作取消机制，并通过 Tauri 实时推送 `batch-doc-progress` 事件。
- **一键批量导出与重试**：支持将已完成文档一键批量导出为 **MP3**、**MP3 + SRT + VTT** 或 **网页播放器整包**，自动处理重名并支持一键打开输出目录；支持单文档重试与直接试听。
- **6 语种界面与 SHA-256 明细折叠面板**：完整覆盖中/英/日/韩/西/法 6 种语言，保留可折叠的当前文档 SHA-256 段落块明细。
- **CI 发布与 Gitee 同步优化**：GitHub Release 默认启用 `--generate-notes`，并修复 Gitee 同步标签并发冲突问题。
