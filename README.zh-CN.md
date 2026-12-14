# Edge TTS Studio

**免费、轻量的跨平台桌面语音工作台（Edge 神经语音 + 可选离线本地模型）——支持 Markdown 批量增量合成、逐句高亮跟读、SRT/VTT 字幕导出与一行代码网页嵌入，免 API Key 开箱即用。**

[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Release platforms](https://img.shields.io/badge/Release-macOS%20%7C%20Windows%20%7C%20Linux-475569)](https://github.com/TideSparrow/edge-tts-studio/releases/latest)
[![GitHub stars](https://img.shields.io/github/stars/TideSparrow/edge-tts-studio?style=flat)](https://github.com/TideSparrow/edge-tts-studio/stargazers)
[![请我喝杯咖啡](https://img.shields.io/badge/请我喝杯咖啡-FFDD00?logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

[English](README.md) | 简体中文 | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md)

---

## 核心特性

- **免费免 Key、~10MB 双击即用**：基于 Tauri 2.0 + 纯 Rust 实现，无需安装 Python 或 Node 环境，内置 300+ 微软 Edge 神经语音（如 `zh-CN-YunxiNeural` 云希、`zh-CN-XiaoxiaoNeural` 晓晓等）。
- **逐句精准高亮 & 点击跳播**：合成时同步提取 `SentenceBoundary` 时间戳并对齐回原文（`cues.json`），预览和网页播放时读到哪句高亮哪句，点任意句子立刻跳播。
- **Markdown 批量编排 + 增量合成**：按段落/章节拆块、支持多角色音色标注；通过内容 SHA-256 哈希，改文案后只重新合成改动过的段落。
- **一键导出全套产物**：同时生成 `MP3` 音频、`SRT / VTT` 字幕、`cues.json` 时间轴，以及一行可嵌入任意博客/文档站的 `<edge-tts-player>` 播放器代码（支持一键上传 R2 / S3）。
- **内置应用内自动升级**：接入 GitHub Releases 自动检查更新，一键重启升级，上游接口若发生变动可第一时间无感修复。
- **可扩展多引擎架构**：默认免 Key 使用 Edge 神经语音，后续可选挂接离线本地引擎（`Kokoro` / `Sherpa-ONNX`）与自带 Key 云接口（OpenAI / MiniMax / Azure）。

## 支持项目

如果 Edge TTS Studio 对你有帮助，欢迎 [请我喝杯咖啡](https://buymeacoffee.com/marklongpcm)，支持项目持续维护与功能迭代。

## TideSparrow 的其他项目

- [Browser Game Hub](https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=zh) — 免费浏览器游戏合集，打开网页就能玩。
- [Shadowing English](https://github.com/TideSparrow/shadowing-english) — 跨平台英语影子跟读与字幕精听练习软件。
