<div align="center">

<img src="apps/desktop/app-icon.png" alt="VoxFoundry" width="112" height="112" />

# VoxFoundry

**オープンソース＆ローカルファーストの AI 音声ワークステーション。**  
純 Rust 製（約 5.3 MB）。MLX / PyTorch によるオフライン音声クローン、310 以上のニューラル音声での Markdown 多話者オーケストレーション、カスタム発音辞書、文単位同期 MP3・SRT/VTT・スタンドアロン Web プレイヤー書き出し、グローバル選択読み上げオーブ、内蔵 MCP サーバーまで API キー不要で利用できます。

[![License: MIT](https://img.shields.io/badge/License-MIT-18181B.svg?style=flat-square)](LICENSE)
[![Voices](https://img.shields.io/badge/Voices-Local%20Clone%20%2B%20310%2B%20Neural-0F766E.svg?style=flat-square)](https://github.com/TideSparrow/VoxFoundry/releases/latest)
[![Release](https://img.shields.io/badge/Download-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20Android-2563EB.svg?style=flat-square)](https://github.com/TideSparrow/VoxFoundry/releases/latest)
[![Bundle Size](https://img.shields.io/badge/macOS%20DMG-5.3%20MB-18181B.svg?style=flat-square)](https://github.com/TideSparrow/VoxFoundry/releases/latest)
[![GitHub Stars](https://img.shields.io/github/stars/TideSparrow/VoxFoundry?style=flat-square&color=18181B)](https://github.com/TideSparrow/VoxFoundry/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=flat-square&logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

<br />

[English](README.md) · [简体中文](README.zh-CN.md) · **日本語** · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md)

<br /><br />

<img src="docs/screenshots/ja.webp" alt="VoxFoundry スクリーンショット" width="100%" />

</div>

---

## 紹介動画

https://github.com/user-attachments/assets/dc9ec48f-c0b5-4253-9e17-8f999175675c

[MP4 を直接開く](docs/videos/promo-ja.mp4) · ナレーションと字幕はすべて内蔵 MCP サーバーでライブ生成。

## スクリーンショット

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/studio-light.png" alt="Paper Light" width="100%" /><br /><sub><b>Paper Light</b> — Markdown 編集と文クリック再生</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/settings-mcp.png" alt="MCP Integration" width="100%" /><br /><sub><b>AI Agent (MCP)</b> — Antigravity / Cursor / Claude ワンクリック接続</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/voices-pack.png" alt="310+ Neural Voices" width="100%" /><br /><sub><b>310+ ニューラル音声</b> — 言語フィルタ＆その場で試聴</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/studio-dark.png" alt="Obsidian Dark" width="100%" /><br /><sub><b>Obsidian Dark</b> — SHA-256 差分キャッシュ＆Web バンドル書き出し</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/quick-read-orb-ja.png" alt="Global Quick-Read Floating Orb" width="100%" /><br /><sub><b>グローバル選択テキスト読み上げオーブ</b> — 任意のアプリで選択・ショートカット起動、ドラッグ可能なミニ再生バー</sub></td>
  </tr>
</table>

## 主な特徴

| 機能 | 内容 |
| :--- | :--- |
| **オフライン音声クローン & カスタム辞書** | 10 秒の録音（または WAV/MP3）から **F5-TTS MLX / PyTorch** やローカル HTTP サーバー（CosyVoice / Fish-Speech / GPT-SoVITS）で自分の声をオフライン複製。310 以上のニューラル音声と混在可能で、カスタム発音ルール辞書にも対応。 |
| **純 Rust エンジン（セットアップ不要）** | Tauri 2.0 製ネイティブアプリ（macOS DMG 約 5.3 MB）。Sec-MS-GEC v2 対応の純 Rust Edge Neural TTS クライアント内蔵。Python・Node・API キー不要で 310 以上の音声を利用可能。 |
| **グローバル選択テキスト読み上げオーブ** | どのアプリでもテキストを選択、またはグローバルショートカット（`Alt+S` / カスタム設定可）でドラッグ可能なフローティングオーブを表示。ワンクリックで合成・再生（話者・再生速度を記憶、MP3/`.md` 保存対応）し、通常のドキュメントとは別の「Quick Reads」に自動整理します。 |
| **文単位ハイライト & クリックジャンプ** | 合成時に `SentenceBoundary` タイムスタンプ（`cues.json`）を自動取得。任意の文をクリックするとその位置から即再生できます。 |
| **ドラッグ＆ドロップ & Markdown 自動整形** | `.md` / `.txt` ファイルをウィンドウにドロップして取り込み。バッジ・画像・URL・区切り線・コードブロックを自動除外し、本文だけを読み上げます。 |
| **SHA-256 差分バッチ合成** | `<!-- voice: ja-JP-NanamiNeural -->` で段落ごとに話者を指定可能。未変更の段落はキャッシュを再利用し、変更箇所のみ 3 並列で高速合成します。 |
| **CDN 不要の Web バンドル & オフライン HTML** | MP3・SRT・VTT・`cues.json`・4 KB の `voxfoundry-player.js`・`index.html`・単体でオフライン再生できる `*.standalone.html` をまとめて書き出し。 |
| **音声試聴 & 履歴管理** | ヘッダーのドロップダウンや音声パック画面で 310 以上の音声をその場で試聴（キャッシュで 2 回目は即再生）。最近使った音声やドキュメント履歴を自動保存。 |
| **4 つのスタジオテーマ & 6 言語 UI** | **オブシディアン**・**プロブルー**・**スタジオアンバー**・**ペーパーライト** の 4 テーマをプレビュー付きで切替可能。6 言語 UI に完全対応。 |

---

## クイックスタート

[GitHub Releases](https://github.com/TideSparrow/VoxFoundry/releases/latest) から macOS / Windows / Linux / Android インストーラーをダウンロードするか、ソースから起動できます：

```bash
git clone https://github.com/TideSparrow/VoxFoundry.git
cd VoxFoundry
pnpm install
pnpm tauri:dev
```

## Web サイトへの埋め込み（バックエンド・CDN 不要）

アプリで **Web バンドル書き出し** を実行し、フォルダを静的サイトや Cloudflare R2 / GitHub Pages に配置して 2 行を追加するだけです：

```html
<script type="module" src="./audio/voxfoundry-player.js"></script>
<voxfoundry-player src="./audio/article.mp3" cues="./audio/article.cues.json" title="記事タイトル" theme="dark"></voxfoundry-player>
```

---

## ライセンスと応援

本プロジェクトは [MIT License](LICENSE) で公開されています。VoxFoundry が役に立ったら、[Buy Me a Coffee](https://buymeacoffee.com/marklongpcm) で開発とメンテナンスを応援していただけると嬉しいです。

## TideSparrow の他のプロジェクト

- [Browser Game Hub](https://browsergamehub.net/?utm_source=voxfoundry&utm_medium=referral&utm_campaign=github_readme&utm_content=ja)：インストール不要ですぐ遊べる無料ブラウザゲーム集。
- [BlockGames](https://freeblockgames.com/?utm_source=voxfoundry&utm_medium=referral&utm_campaign=github_readme&utm_content=ja)：ブロックパズル、ブロック崩し、3Dボクセルなどをブラウザでそのまま遊べる無料ゲーム集。
- [Shadowing English](https://github.com/TideSparrow/shadowing-english)：クロスプラットフォーム対応の英語シャドーイング＆字幕学習アプリ。
