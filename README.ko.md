<div align="center">

<img src="apps/desktop/app-icon.png" alt="Text to Voice Studio" width="112" height="112" />

# Text to Voice Studio

**무료·경량 텍스트 음성 변환(Microsoft Edge Neural TTS) 및 문장 동기화 리더.**  
Markdown과 원고를 MP3 오디오, SRT/VTT 자막, 클릭으로 바로 이동하는 자체 호스팅 웹 플레이어로 변환합니다. API 키 불필요.

[![License: MIT](https://img.shields.io/badge/License-MIT-18181B.svg?style=flat-square)](LICENSE)
[![Edge TTS](https://img.shields.io/badge/Edge%20TTS-310%2B%20Neural%20Voices-0F766E.svg?style=flat-square)](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)
[![Release](https://img.shields.io/badge/Download-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20Android-2563EB.svg?style=flat-square)](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)
[![Bundle Size](https://img.shields.io/badge/macOS%20DMG-5.3%20MB-18181B.svg?style=flat-square)](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)
[![GitHub Stars](https://img.shields.io/github/stars/TideSparrow/TextToVoiceStudio?style=flat-square&color=18181B)](https://github.com/TideSparrow/TextToVoiceStudio/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=flat-square&logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

<br />

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · **한국어** · [Español](README.es.md) · [Français](README.fr.md)

<br /><br />

<img src="docs/screenshots/ko.webp" alt="Text to Voice Studio 스크린샷" width="100%" />

</div>

---

## 소개 영상

https://github.com/user-attachments/assets/e290ea26-de61-41fc-9b49-e7204ef806cc

[MP4 직접 열기](docs/videos/promo-ko.mp4) · 모든 내레이션과 자막은 내장 MCP 서버로 실시간 생성되었습니다.

## 스크린샷

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/studio-light.png" alt="Paper Light" width="100%" /><br /><sub><b>Paper Light</b> — Markdown 편집기 및 문장 클릭 재생</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/settings-mcp.png" alt="MCP Integration" width="100%" /><br /><sub><b>AI Agent (MCP)</b> — Antigravity / Cursor / Claude 원클릭 연결</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/voices-pack.png" alt="310+ Neural Voices" width="100%" /><br /><sub><b>310+ 뉴럴 보이스</b> — 언어 필터링 및 즉시 미리듣기</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/studio-dark.png" alt="Obsidian Dark" width="100%" /><br /><sub><b>Obsidian Dark</b> — SHA-256 증분 캐시 및 MP3/SRT/웹 번들 내보내기</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/quick-read-orb-ko.png" alt="Global Quick-Read Floating Orb" width="100%" /><br /><sub><b>전역 텍스트 선택 플로팅 오브</b> — 어떤 앱에서든 텍스트 선택·단축키로 즉시 음성 재생 및 미니 플레이어 제어</sub></td>
  </tr>
</table>

## 주요 기능

| 기능 | 설명 |
| :--- | :--- |
| **순수 Rust 엔진 (설치 간편)** | Tauri 2.0 네이티브 데스크톱 앱(macOS DMG 약 5.3 MB). Sec-MS-GEC v2 지원 Edge Neural TTS 클라이언트 내장으로 Python·Node·API 키 없이 310+ 음성을 바로 사용합니다. |
| **전역 텍스트 선택 플로팅 오브** | 어떤 앱에서든 텍스트를 드래그하거나 전역 단축키(`Alt+S` / 사용자 지정 가능)로 드래그 가능한 플로팅 오브를 띄워 원클릭 음성 합성·재생(음성·배속 자동 기억, MP3/`.md` 저장)을 지원하며, 일반 문서와 분리된 **Quick Reads**에 보관됩니다. |
| **문장 단위 하이라이트 & 클릭 이동** | 합성 시 `SentenceBoundary` 타임스탬프(`cues.json`)를 자동 추출합니다. 미리보기나 웹 플레이어에서 원하는 문장을 클릭하면 즉시 해당 위치로 이동합니다. |
| **드래그 앤 드롭 & Markdown 정리** | `.md` / `.txt` 파일을 창에 끌어다 놓으면 바로 새 문서를 생성합니다. 배지, 이미지, URL, 구분선, 코드 블록을 자동 제외하고 본문만 읽습니다. |
| **SHA-256 증분 배치 합성** | `<!-- voice: ko-KR-SunHiNeural -->` 로 문단별 화자를 지정할 수 있으며, 수정된 문단만 3병렬로 다시 합성합니다. |
| **CDN 없는 웹 번들 & 오프라인 HTML** | MP3, SRT, VTT, `cues.json`, 4 KB `edge-tts-player.js`, `index.html`, 오프라인 단일 파일 `*.standalone.html`을 한 번에 내보냅니다. |
| **음성 미리듣기 & 최근 기록** | 상단 드롭다운과 보이스 팩 화면에서 310+ 음성을 바로 미리듣기(캐시 지원)하고 최근 사용 음성 및 문서를 자동 저장합니다. |
| **4가지 스튜디오 테마 & 6개 언어** | **옵시디언**, **프로 블루**, **스튜디오 앰버**, **페이퍼 라이트** 테마를 미리보기와 함께 전환하며 6개 언어 UI를 지원합니다. |

---

## 빠른 시작

[GitHub Releases](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)에서 macOS / Windows 설치 파일을 내려받거나 소스에서 실행하세요:

```bash
git clone https://github.com/TideSparrow/TextToVoiceStudio.git
cd TextToVoiceStudio
pnpm install
pnpm tauri:dev
```

## 웹사이트 임베드 (백엔드·CDN 불필요)

앱에서 **웹 번들 내보내기**로 저장한 폴더를 정적 호스트나 Cloudflare R2 / GitHub Pages에 올린 뒤 2줄을 추가하면 됩니다:

```html
<script type="module" src="./audio/edge-tts-player.js"></script>
<edge-tts-player src="./audio/article.mp3" cues="./audio/article.cues.json" title="내 아티클" theme="dark"></edge-tts-player>
```

---

## 라이선스 및 후원

[MIT License](LICENSE)로 배포됩니다. Text to Voice Studio가 도움이 되셨다면 [Buy Me a Coffee](https://buymeacoffee.com/marklongpcm)로 프로젝트 유지를 응원해 주세요.

## TideSparrow의 다른 프로젝트

- [Browser Game Hub](https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=ko): 설치 없이 바로 즐기는 무료 브라우저 게임 모음.
- [BlockGames](https://freeblockgames.com/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=ko): 설치 없이 브라우저에서 바로 즐기는 블록 퍼즐, 벽돌깨기, 3D 복셀 무료 게임 모음.
- [Shadowing English](https://github.com/TideSparrow/shadowing-english): 크로스플랫폼 영어 쉐도잉 및 자막 학습 앱.
