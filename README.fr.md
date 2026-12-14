# Edge TTS Studio

**Application de bureau gratuite et légère pour la synthèse vocale neuronale (Edge Neural TTS et voix locales hors ligne) : conversion par lots de Markdown en MP3, sous-titres SRT/VTT, surlignage synchronisé phrase par phrase et lecteur web en 1 ligne. Sans clé API.**

[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Release platforms](https://img.shields.io/badge/Release-macOS%20%7C%20Windows%20%7C%20Linux-475569)](https://github.com/TideSparrow/edge-tts-studio/releases/latest)
[![GitHub stars](https://img.shields.io/github/stars/TideSparrow/edge-tts-studio?style=flat)](https://github.com/TideSparrow/edge-tts-studio/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

[English](README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | [Español](README.es.md) | Français

---

## Fonctionnalités clés

- **100 % gratuit et sans configuration (~10 Mo)** : Application native Tauri 2.0 + Rust pur (aucune installation de Python ou Node requise). Plus de 300 voix neuronales (`fr-FR-DeniseNeural`, `en-US-AndrewMultilingualNeural`, `zh-CN-YunxiNeural`, etc.) sans clé API.
- **Surlignage synchronisé phrase par phrase** : Capture les horodatages `SentenceBoundary` alignés sur votre texte (`cues.json`) pour suivre la lecture en direct et cliquer sur n'importe quelle phrase pour y accéder.
- **Traitement Markdown par lots et synthèse incrémentale** : Attribuez différentes voix par bloc et ne regénérez que les paragraphes modifiés grâce au hachage SHA-256.
- **Export multi-format en un clic** : Exportez `MP3`, sous-titres `SRT / VTT`, `cues.json` et le composant `<edge-tts-player>` intégrable en 1 ligne sur n'importe quel site.
- **Mise à jour intégrée et interface multilingue** : Mises à jour automatiques via GitHub Releases et interface traduite (anglais, chinois, japonais, coréen, espagnol, français).
- **Moteurs extensibles** : Edge Neural TTS par défaut, avec prise en charge prévue des modèles locaux hors ligne (`Kokoro` / `Sherpa-ONNX`) et APIs BYOK (`OpenAI`, `MiniMax`, `Azure`).

## Soutenir le projet

Si Edge TTS Studio vous fait gagner du temps, vous pouvez [m'offrir un café sur Buy Me a Coffee](https://buymeacoffee.com/marklongpcm) pour soutenir la maintenance du projet.

## Autres projets de TideSparrow

- [Browser Game Hub](https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=fr) — Jouez gratuitement dans votre navigateur sans téléchargement.
- [Shadowing English](https://github.com/TideSparrow/shadowing-english) — Application multiplateforme de shadowing et d'entraînement à l'anglais avec sous-titres.
