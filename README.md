<div align="center">

<img src="apps/desktop/app-icon.png" alt="Text to Voice Studio" width="112" height="112" />

# Text to Voice Studio

**Free text-to-voice desktop app, offline local voice cloning studio, and synced audio reader powered by Microsoft Edge Neural TTS & local MLX/PyTorch models.**  
Turn Markdown and scripts into MP3 audio, SRT/VTT subtitles, and click-to-jump web players — with 310+ zero-setup neural voices or your own cloned personal voice.

[![License: MIT](https://img.shields.io/badge/License-MIT-18181B.svg?style=flat-square)](LICENSE)
[![Edge TTS](https://img.shields.io/badge/Edge%20TTS-310%2B%20Neural%20Voices-0F766E.svg?style=flat-square)](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)
[![Release](https://img.shields.io/badge/Download-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20Android-2563EB.svg?style=flat-square)](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)
[![Bundle Size](https://img.shields.io/badge/macOS%20DMG-5.3%20MB-18181B.svg?style=flat-square)](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)
[![GitHub Stars](https://img.shields.io/github/stars/TideSparrow/TextToVoiceStudio?style=flat-square&color=18181B)](https://github.com/TideSparrow/TextToVoiceStudio/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=flat-square&logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

<br />

**English** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md)

<br /><br />

<img src="docs/screenshots/en.webp" alt="Text to Voice Studio desktop app" width="100%" />

</div>

---

## Video Walkthrough

https://github.com/user-attachments/assets/49270434-dd3e-4945-ab35-c2d1e9cf87c7

[Direct MP4](docs/videos/promo-en.mp4) · Voice-over & subtitles generated live via our built-in MCP server.

## Screenshots

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/studio-light.png" alt="Paper Light Theme" width="100%" /><br />
      <sub><b>Paper Light Theme</b> — Distraction-free Markdown editor & click-to-jump preview</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/settings-mcp.png" alt="Built-in AI Agent MCP Integration" width="100%" /><br />
      <sub><b>AI Agent (MCP)</b> — One-click connect for Antigravity, Cursor, Claude Desktop & Claude Code</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/voices-pack.png" alt="310+ Neural Voices" width="100%" /><br />
      <sub><b>310+ Neural Voices</b> — Filter by language, audition inline & switch per paragraph</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/studio-dark.png" alt="Obsidian Dark Theme" width="100%" /><br />
      <sub><b>Obsidian Dark & Waveform Player</b> — SHA-256 incremental cache, MP3/SRT/Web Bundle export</sub>
    </td>
  </tr>
</table>

## Highlights

| Capability | What it does |
| :--- | :--- |
| **Offline Local Voice Cloning (New)** | Record a 10-second voice sample (or import WAV/MP3) to clone your own personal voice offline via on-demand **F5-TTS MLX** (8-bit, ~514 MB on Apple Silicon), **F5-TTS PyTorch**, or your own local HTTP server (CosyVoice / Fish-Speech / GPT-SoVITS) — without bloating the 5.3 MB installer. Mix your cloned voice seamlessly with 310+ Microsoft Edge voices in the same script. |
| **Pure Rust Engine (Zero Setup)** | Native Tauri 2.0 app (~5.3 MB DMG) with a built-in Rust Edge Neural TTS client (Sec-MS-GEC v2). 310+ voices, no Python, no Node, no API key. |
| **Global Quick-Read Floating Orb** | Select text in any desktop app or press a global shortcut (`Alt+S` / custom combo) to summon a draggable floating orb. Click once to synthesize & play in a mini capsule with remembered voice & speed (`1x–2x`), quick MP3/Markdown export, and a separated **Quick Reads** library. |
| **Sentence-Level Highlight Sync** | Captures exact `SentenceBoundary` timestamps (`cues.json`) during synthesis. Click any sentence in the preview or web player to jump playback immediately. |
| **Smart Markdown & Drag-and-Drop** | Drop one or multiple `.md` / `.txt` files into the window. Strips badges, images, bare URLs, code fences, and dividers automatically so only clean prose is spoken. |
| **SHA-256 Incremental Batch** | Assign per-paragraph voices with `<!-- voice: zh-CN-YunxiNeural -->`. Unchanged paragraphs reuse cached audio; edited blocks synthesize 3 at a time with 25s timeout and retry. |
| **Zero-CDN Web Bundle & Offline HTML** | Export MP3, SRT, VTT, `cues.json`, the bundled 4 KB `<edge-tts-player>` script, `index.html`, and a self-contained single-file `*.standalone.html` that plays offline. |
| **Inline Voice Audition & History** | Audition any of the 310+ voices directly inside the header dropdown or Voice Packs gallery (cached for instant replay), with recent voice history and saved documents. |
| **4 Studio Themes & 6 Languages** | Switch between **Obsidian**, **Pro Blue**, **Studio Amber**, and **Paper Light** with live visual previews, plus full UI localization (`en`, `zh-CN`, `ja`, `ko`, `es`, `fr`). |
| **Auto-Updater & MCP Ready** | Built-in GitHub Releases updater (`latest.json`) and Settings (`⌘,`) panel for default export folder and MCP server integration. |

---

## Offline Local Voice Cloning (Record Your Own Voice)

Clone your own personal voice locally and use it side-by-side with 310+ Microsoft Edge Neural voices — keeping the base desktop installer ultra-lightweight (~5.3 MB):

- **On-Demand Model Manager (`Settings → Local Voice & Clone`)**: Automatically detects your hardware (Apple Silicon MLX, NVIDIA CUDA, or CPU), installs an isolated runtime + 8-bit quantized weights (`F5-TTS MLX` ~514 MB on Apple Silicon) in one click, supports **HuggingFace (Official)** or **HF-Mirror**, automatically unloads memory when idle, and lets you open or clear model storage anytime.
- **3-Step Record My Voice Studio**: Record 10 seconds of clean speech directly in the app (with native macOS microphone capture & quick OS permission shortcut) or import a local WAV/MP3 file. Automatically trims silence and normalizes loudness into a model-independent voice profile.
- **Mix Personal & Edge Voices + Smart Language Fallback**: Assign your cloned voice (`local:<id>`) to any paragraph or batch-edit multiple blocks at once. When a local ZH/EN voice encounters Japanese or Korean blocks, Text to Voice Studio warns you and automatically switches those blocks to native Microsoft Edge voices (`ja-JP-NanamiNeural` / `ko-KR-SunHiNeural`) during synthesis.
- **Custom Local HTTP Endpoint**: Power users can point to any self-hosted CosyVoice 2, Fish-Speech, or GPT-SoVITS HTTP endpoint and test connectivity right from Settings.

---

## Global Quick-Read Floating Orb

<img src="docs/screenshots/quick-read-orb-en.png" alt="Global Quick-Read Floating Orb" width="100%" />

Read any selected text aloud across browsers, PDFs, Notion, VS Code, or any desktop app without switching windows:

- **Two Independent Triggers**: Enable **Auto-Show Orb on Text Selection** and/or **Global Shortcut** (`Alt+S`, `Alt+R`, `⌘⇧S`, or record your own custom key combo) independently in **Settings (`⌘,`) → Quick Read**.
- **Draggable Mini Player Capsule**: Click the floating orb to synthesize and play immediately—with pause/resume, live waveform, speed control (`1x / 1.25x / 1.5x / 2x`), drag handle, quick MP3 / `.md` download, and `Esc` or `×` to dismiss without pulling the main window forward.
- **Auto Language Detection & Memory**: Automatically matches Chinese/English/Japanese/Korean voices and remembers your chosen voice and playback speed for next time.
- **Separated Quick Reads Library**: Clippings played or sent from the floating orb are archived in a dedicated **Quick Reads** tab separate from your authored documents, with one-click **Promote to Doc** when you want to turn a clipping into a full script.
- **System Tray & macOS Accessibility Helper**: Stays alive in the system tray when the main window is closed, with built-in permission status check and one-click **Reset After Update** on macOS.

---

## How It Compares

| Feature | Text to Voice Studio | Typical `edge-tts` GUIs | Cloud TTS SaaS |
| :--- | :---: | :---: | :---: |
| Cost & API Key | Free, zero API key | Free | Paid per character |
| Runtime Dependencies | Single native binary (~5.3 MB DMG) | Python + pip required | Browser only |
| Exact Sentence Highlight & Click-to-Jump | Built in (`cues.json`) | No | Rare / paid add-on |
| Incremental Markdown Re-Synthesis | SHA-256 per block | Re-runs full file | Re-bills full file |
| Self-Hosted Web Player & Offline HTML | Included (4 KB, zero CDN) | MP3 only | Hosted embed lock-in |

---

## Quick Start

### Option 1: Download Prebuilt App
Grab the latest installer from [GitHub Releases](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest):

| Platform | File | Notes |
| :--- | :--- | :--- |
| **macOS (Apple Silicon M1–M4)** | `Text.to.Voice.Studio_*_aarch64.dmg` | Built-in MCP sidecar & auto-updater |
| **macOS (Intel)** | `Text.to.Voice.Studio_*_x64.dmg` | Built-in MCP sidecar & auto-updater |
| **Windows (x64)** | `Text.to.Voice.Studio_*_x64-setup.exe` | Built-in MCP sidecar & auto-updater |
| **Linux (x64)** | `Text.to.Voice.Studio_*_amd64.AppImage` | Built-in MCP sidecar & auto-updater |
| **Android (ARM64)** | `text-to-voice-studio-*-android-arm64.apk` | Signed APK for direct install |

#### Installation Troubleshooting (Unsigned Open-Source Builds)

Because open-source releases are not yet notarized with paid Apple/Microsoft code-signing certificates, your OS may show a security prompt on first launch:

- **macOS — `"Text to Voice Studio.app" is damaged and can't be opened` (Apple Silicon Gatekeeper quarantine)**  
  Drag the app into **Applications** first, then open **Terminal** and run:
  ```bash
  xattr -cr "/Applications/Text to Voice Studio.app"
  ```
  If macOS instead says **"cannot be opened because the developer cannot be verified"**, go to **System Settings → Privacy & Security**, scroll down, and click **Open Anyway**.
- **Windows — "Windows protected your PC" (SmartScreen)**  
  Click **More info** → **Run anyway**. (Windows 10/11 includes WebView2 by default; on older systems, install the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/).)
- **Linux — AppImage won't launch or missing `libfuse.so.2`**  
  Make the file executable and run it:
  ```bash
  chmod +x Text.to.Voice.Studio_*_amd64.AppImage
  ./Text.to.Voice.Studio_*_amd64.AppImage
  ```
  On Ubuntu 22.04 / 24.04, if you see `dlopen(): error loading libfuse.so.2`, install FUSE2 (`sudo apt install libfuse2`) or run with `--appimage-extract-and-run`.
- **Android — Blocked by Play Protect or Unknown Sources**  
  Allow **"Install unknown apps"** for your browser/file manager when prompted. If Google Play Protect warns about an unverified developer, tap **More details** → **Install anyway**.

### Option 2: Run from Source
Requires **Node.js 22+**, **pnpm 10+**, and **Rust (stable)**.

```bash
git clone https://github.com/TideSparrow/TextToVoiceStudio.git
cd TextToVoiceStudio
pnpm install
pnpm tauri:dev
```

Run Rust unit tests and the live Edge TTS endpoint check:

```bash
cargo test -p tts-core
cargo run -p tts-core --bin edge-tts-health-check
```

---

## Embed on Any Website (Zero Backend, Zero CDN)

Click **Export Web Bundle** in the desktop app to save a ready-to-upload folder (`article.mp3`, `article.cues.json`, `edge-tts-player.js`, `index.html`, `article.standalone.html`, `.srt`, `.vtt`). Upload the folder to your site, Cloudflare R2, or GitHub Pages, then add two lines to your page:

```html
<script src="./audio/edge-tts-player.js"></script>
<edge-tts-player
  src="./audio/article.mp3"
  cues="./audio/article.cues.json"
  title="My Article"
  theme="dark"
></edge-tts-player>
```

Want to share an audio article with zero hosting? Open the exported `*.standalone.html` directly in any browser: audio, sentence cues, and the player are all inlined into one offline file.

---

## Multi-Voice Markdown Syntax

Place a voice directive on the line above any paragraph to switch speakers mid-document:

```markdown
# Weekly Tech Briefing

Welcome to this week's release notes.

<!-- voice: zh-CN-YunxiNeural -->
这一段会自动切换到中文云希音色，其他段落继续使用默认音色。
```

---

## Architecture

```text
TextToVoiceStudio/
├── apps/
│   ├── desktop/          # Tauri 2.0 desktop app (React + Vite + Tailwind + Auto-Updater)
│   └── web-demo/         # Interactive live demo & embed playground (Cloudflare Pages)
├── packages/
│   └── player/           # Zero-dependency <edge-tts-player> Web Component (4 KB gzip)
└── crates/
    └── tts-core/         # Pure Rust Edge Neural TTS (Sec-MS-GEC v2), Markdown parser, cue aligner & SRT/VTT exporter
```

---

## Quotas & Rate Limits

- **No fixed character quota**: Uses Microsoft Edge's public Read Aloud neural voices with no API key.
- **Built-in rate-limit protection**: Synthesizes up to 3 blocks concurrently with a 25s per-block timeout and 1 automatic retry. Keep individual paragraphs under ~1,500 characters for fast, reliable runs.
- **Protocol updates**: A daily GitHub Actions health check verifies the live Edge TTS endpoint, and fixes ship via the built-in in-app updater.

---

## Roadmap

- [x] `crates/tts-core`: Pure Rust Edge Neural TTS (Sec-MS-GEC v2) + `SentenceBoundary` aligner + SRT/VTT/JSON export
- [x] `apps/desktop`: Tauri 2.0 app (Markdown editor, drag-and-drop import, voice audition, live sentence highlight, 4 studio themes, help & limits guide, built-in updater)
- [x] `packages/player`: Zero-dependency `<edge-tts-player>` web component & standalone offline HTML export
- [x] `apps/web-demo`: Live Demo site + GitHub Actions auto-release (`macOS` / `Windows`)
- [ ] Offline local TTS engine (`Kokoro` / `Sherpa-ONNX`) & BYOK providers (`OpenAI`, `MiniMax`, `Azure`)
- [ ] Direct Cloudflare R2 / S3 upload & CLI (`packages/cli`)

---

## Contributing

Issues and pull requests are welcome. If you hit an upstream Edge TTS protocol change or want to add a new offline/BYOK voice engine, open an issue with reproduction details.

## License

Released under the [MIT License](LICENSE).

## Support

If Text to Voice Studio saves you time, consider [buying me a coffee](https://buymeacoffee.com/marklongpcm) to support ongoing maintenance and new features.

## More Projects by TideSparrow

- [Browser Game Hub](https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=en): Play free browser games instantly with no downloads.
- [BlockGames](https://freeblockgames.com/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=en): Play free online block puzzles, falling sand, brick breakers, and 3D voxel games in your browser.
- [Shadowing English](https://github.com/TideSparrow/shadowing-english): Cross-platform English shadowing and subtitle practice app.
