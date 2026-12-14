# Edge TTS Studio

**無料・軽量なクロスプラットフォーム音声合成スタジオ（Edge ニューラル音声 + オフライン音声対応）——Markdown の一括差分合成、リアルタイム文単位ハイライト、SRT/VTT 字幕書き出し、1 行で埋め込める Web 音声プレイヤーに対応。API キー不要。**

[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Release platforms](https://img.shields.io/badge/Release-macOS%20%7C%20Windows%20%7C%20Linux-475569)](https://github.com/TideSparrow/edge-tts-studio/releases/latest)
[![GitHub stars](https://img.shields.io/github/stars/TideSparrow/edge-tts-studio?style=flat)](https://github.com/TideSparrow/edge-tts-studio/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

[English](README.md) | [简体中文](README.zh-CN.md) | 日本語 | [한국어](README.ko.md) | [Español](README.es.md) | [Français](README.fr.md)

---

## 主な特徴

- **完全無料・セットアップ不要（約 10MB）**：Tauri 2.0 + 純 Rust 製のネイティブデスクトップアプリ（Python / Node 不要）。`ja-JP-NanamiNeural`、`en-US-AndrewMultilingualNeural`、`zh-CN-YunxiNeural` など 300 以上の自然な音声を API キーなしで利用可能。
- **文単位のリアルタイムハイライト & クリックジャンプ**：`SentenceBoundary` タイムスタンプを自動取得して元テキストと同期（`cues.json`）。読んでいる箇所を自動ハイライトし、任意の文をクリックして即再生できます。
- **Markdown 一括処理 & 差分合成**：段落・話者ごとに音声を指定でき、SHA-256 ハッシュにより変更した段落だけを再合成します。
- **マルチフォーマット一括書き出し**：`MP3`、`SRT / VTT` 字幕、`cues.json`、さらに 1 行でブログやドキュメントに埋め込める `<edge-tts-player>` コードを生成（Cloudflare R2 / S3 アップロード対応予定）。
- **アプリ内自動アップデート & 多言語 UI**：GitHub Releases 連携の自動更新と、システム言語に自動追従する多言語 UI（英語・中国語・日本語・韓国語・スペイン語・フランス語）を搭載。
- **拡張可能なエンジン構成**：標準の無料 Edge TTS に加え、オフラインローカルモデル（`Kokoro` / `Sherpa-ONNX`）や BYOK（`OpenAI` / `MiniMax` / `Azure`）に対応予定。

## 応援する

Edge TTS Studio が役に立ったら、[Buy Me a Coffee](https://buymeacoffee.com/marklongpcm) で開発とメンテナンスを応援していただけると嬉しいです。

## TideSparrow の他のプロジェクト

- [Browser Game Hub](https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=ja) — インストール不要ですぐ遊べる無料ブラウザゲーム集。
- [Shadowing English](https://github.com/TideSparrow/shadowing-english) — クロスプラットフォーム対応の英語シャドーイング＆字幕学習アプリ。
