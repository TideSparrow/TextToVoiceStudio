# Edge TTS Studio

**무료·경량 크로스플랫폼 데스크톱 음성 합성 스튜디오(Edge 뉴럴 음성 + 오프라인 로컬 모델 지원) — Markdown 일괄 증분 합성, 문장 단위 실시간 하이라이트, SRT/VTT 자막 내보내기, 한 줄 웹 오디오 플레이어 임베드. API 키 불필요.**

[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Release platforms](https://img.shields.io/badge/Release-macOS%20%7C%20Windows%20%7C%20Linux-475569)](https://github.com/TideSparrow/edge-tts-studio/releases/latest)
[![GitHub stars](https://img.shields.io/github/stars/TideSparrow/edge-tts-studio?style=flat)](https://github.com/TideSparrow/edge-tts-studio/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

[English](README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | 한국어 | [Español](README.es.md) | [Français](README.fr.md)

---

## 주요 기능

- **100% 무료 · 설치 간편 (~10MB)**：Tauri 2.0 + 순수 Rust 데스크톱 앱(Python/Node 불필요). `ko-KR-SunHiNeural`, `en-US-AndrewMultilingualNeural`, `zh-CN-YunxiNeural` 등 300개 이상의 자연스러운 음성을 API 키 없이 바로 사용할 수 있습니다.
- **문장 단위 실시간 하이라이트 & 클릭 이동**：`SentenceBoundary` 타임스탬프를 원문과 자동 정렬(`cues.json`)하여, 재생 중인 문장을 하이라이트하고 원하는 문장을 클릭해 바로 재생할 수 있습니다.
- **Markdown 일괄 합성 & 증분 캐싱**：문단별 화자 지정 및 SHA-256 해시 기반으로 수정된 문단만 다시 합성합니다.
- **원클릭 다중 포맷 내보내기**：`MP3`, `SRT / VTT` 자막, `cues.json`, 한 줄짜리 `<edge-tts-player>` 웹 임베드 코드 생성(Cloudflare R2 / S3 업로드 지원 예정).
- **앱 내 자동 업데이트 & 다국어 UI**：GitHub Releases 기반 원클릭 자동 업데이트와 다국어 인터페이스(영어, 중국어, 일본어, 한국어, 스페인어, 프랑스어)를 지원합니다.
- **확장 가능한 엔진 아키텍처**：기본 무료 Edge TTS 외에 오프라인 로컬 TTS(`Kokoro` / `Sherpa-ONNX`) 및 BYOK 클라우드 API(`OpenAI`, `MiniMax`, `Azure`) 확장을 지원합니다.

## 후원하기

Edge TTS Studio가 도움이 되셨다면 [Buy Me a Coffee](https://buymeacoffee.com/marklongpcm)로 프로젝트 유지를 응원해 주세요.

## TideSparrow의 다른 프로젝트

- [Browser Game Hub](https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=ko) — 설치 없이 바로 즐기는 무료 브라우저 게임 모음.
- [Shadowing English](https://github.com/TideSparrow/shadowing-english) — 크로스플랫폼 영어 쉐도잉 및 자막 학습 앱.
