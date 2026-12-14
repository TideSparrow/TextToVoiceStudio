# Edge TTS Studio

**Aplicación de escritorio gratuita y ligera para síntesis de voz neuronal (Edge Neural TTS y voces locales sin conexión): conversión por lotes de Markdown a MP3, subtítulos SRT/VTT, resaltado sincronizado frase por frase y reproductor web en 1 línea. Sin clave API.**

[![License: MIT](https://img.shields.io/badge/License-MIT-0F766E.svg)](LICENSE)
[![Release platforms](https://img.shields.io/badge/Release-macOS%20%7C%20Windows%20%7C%20Linux-475569)](https://github.com/TideSparrow/edge-tts-studio/releases/latest)
[![GitHub stars](https://img.shields.io/github/stars/TideSparrow/edge-tts-studio?style=flat)](https://github.com/TideSparrow/edge-tts-studio/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

[English](README.md) | [简体中文](README.zh-CN.md) | [日本語](README.ja.md) | [한국어](README.ko.md) | Español | [Français](README.fr.md)

---

## Características principales

- **100% gratis y sin configuración (~10 MB)**: App nativa Tauri 2.0 + Rust puro (sin instalar Python ni Node). Más de 300 voces neuronales de Edge (`es-ES-ElviraNeural`, `en-US-AndrewMultilingualNeural`, `zh-CN-YunxiNeural`, etc.) sin clave API.
- **Resaltado sincronizado frase por frase**: Captura marcas de tiempo `SentenceBoundary` y las alinea con el texto original (`cues.json`) para resaltar la lectura en vivo y saltar haciendo clic en cualquier frase.
- **Lotes de Markdown y síntesis incremental**: Asigna distintas voces por bloque y vuelve a sintetizar solo los párrafos modificados mediante hash SHA-256.
- **Exportación en un clic**: Genera `MP3`, subtítulos `SRT / VTT`, `cues.json` y el código `<edge-tts-player>` de 1 línea para incrustar en cualquier blog o documentación.
- **Actualizador integrado e interfaz multilingüe**: Actualizaciones automáticas dentro de la app vía GitHub Releases e interfaz en múltiples idiomas (inglés, chino, japonés, coreano, español y francés).
- **Arquitectura multi-motor**: Edge Neural TTS por defecto, con soporte extensible para motores locales offline (`Kokoro` / `Sherpa-ONNX`) y APIs BYOK (`OpenAI`, `MiniMax`, `Azure`).

## Apoyar el proyecto

Si Edge TTS Studio te ahorra tiempo, puedes [invitarme a un café en Buy Me a Coffee](https://buymeacoffee.com/marklongpcm) para apoyar el mantenimiento continuo.

## Más proyectos de TideSparrow

- [Browser Game Hub](https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=es) — Juega gratis en el navegador sin descargas.
- [Shadowing English](https://github.com/TideSparrow/shadowing-english) — App multiplataforma para practicar inglés con shadowing y subtítulos.
