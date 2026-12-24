<div align="center">

<img src="apps/desktop/app-icon.png" alt="VoxFoundry" width="112" height="112" />

# VoxFoundry

**Estación de trabajo de voz IA local-first y de código abierto.**  
Desarrollada en Rust (~5.3 MB). Clona tu propia voz sin conexión con MLX/PyTorch, orquesta más de 310 voces neuronales en Markdown, personaliza reglas de pronunciación, exporta MP3/SRT/VTT y reproductores web sincronizados, lee cualquier texto con el orbe flotante global y conecta agentes IA mediante MCP — sin clave API.

[![License: MIT](https://img.shields.io/badge/License-MIT-18181B.svg?style=flat-square)](LICENSE)
[![Voices](https://img.shields.io/badge/Voices-Local%20Clone%20%2B%20310%2B%20Neural-0F766E.svg?style=flat-square)](https://github.com/TideSparrow/VoxFoundry/releases/latest)
[![Release](https://img.shields.io/badge/Download-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20Android-2563EB.svg?style=flat-square)](https://github.com/TideSparrow/VoxFoundry/releases/latest)
[![Bundle Size](https://img.shields.io/badge/macOS%20DMG-5.3%20MB-18181B.svg?style=flat-square)](https://github.com/TideSparrow/VoxFoundry/releases/latest)
[![GitHub Stars](https://img.shields.io/github/stars/TideSparrow/VoxFoundry?style=flat-square&color=18181B)](https://github.com/TideSparrow/VoxFoundry/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=flat-square&logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

<br />

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Español** · [Français](README.fr.md)

<br /><br />

<img src="docs/screenshots/es.webp" alt="Captura de pantalla de VoxFoundry" width="100%" />

</div>

---

## Video demostrativo

https://github.com/user-attachments/assets/3f2bd4ff-aeb6-4acc-9474-1aea0c467be1

[Abrir MP4 directamente](docs/videos/promo-es.mp4) · Narración y subtítulos generados en vivo mediante nuestro servidor MCP integrado.

## Capturas de pantalla

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/studio-light.png" alt="Paper Light" width="100%" /><br /><sub><b>Paper Light</b> — Editor Markdown y lector sincronizado</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/settings-mcp.png" alt="MCP Integration" width="100%" /><br /><sub><b>Agente IA (MCP)</b> — Conexión en un clic para Antigravity, Cursor y Claude</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/voices-pack.png" alt="310+ Neural Voices" width="100%" /><br /><sub><b>310+ voces neuronales</b> — Filtro por idioma y vista previa al instante</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/studio-dark.png" alt="Obsidian Dark" width="100%" /><br /><sub><b>Obsidian Dark</b> — Caché SHA-256 y exportación MP3 / SRT / Web Bundle</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/quick-read-orb-es.png" alt="Global Quick-Read Floating Orb" width="100%" /><br /><sub><b>Orbe flotante de lectura global</b> — Selecciona texto o usa un atajo global en cualquier app para reproducir al instante</sub></td>
  </tr>
</table>

## Características principales

| Capacidad | Detalle |
| :--- | :--- |
| **Clonación de voz local y diccionario** | Graba 10 segundos de audio (o importa WAV/MP3) para clonar tu voz sin conexión con **F5-TTS MLX / PyTorch** o tu propio servidor HTTP local (CosyVoice / Fish-Speech / GPT-SoVITS), mézclala con 310+ voces neuronales y define reglas personalizadas de pronunciación. |
| **Motor en Rust puro (sin configuración)** | App nativa Tauri 2.0 (~5.3 MB DMG) con cliente Edge Neural TTS (Sec-MS-GEC v2). Más de 310 voces sin Python, Node ni clave API. |
| **Orbe flotante de lectura global** | Selecciona texto en cualquier app o usa un atajo global (`Alt+S` o personalizado) para mostrar un orbe flotante arrastrable con reproducción instantánea, memoria de voz/velocidad (`1x–2x`), descarga rápida de MP3/`.md` y biblioteca **Quick Reads** separada. |
| **Resaltado sincronizado y salto al clic** | Captura marcas `SentenceBoundary` (`cues.json`) exactas. Haz clic en cualquier frase para saltar al instante. |
| **Arrastrar y soltar + limpieza Markdown** | Arrastra archivos `.md` / `.txt` a la ventana. Elimina insignias, imágenes, URLs, divisores y bloques de código automáticamente. |
| **Síntesis incremental SHA-256** | Cambia de voz por párrafo con `<!-- voice: es-ES-AlvaroNeural -->`. Solo se vuelven a sintetizar los bloques editados (3 en paralelo). |
| **Paquete web sin CDN y HTML sin conexión** | Exporta MP3, SRT, VTT, `cues.json`, `voxfoundry-player.js` (4 KB), `index.html` y un archivo único `*.standalone.html` reproducible sin conexión. |
| **Audición en vivo e historial** | Escucha cualquier voz directamente en el menú desplegable o galería de voces, con historial de voces recientes y documentos guardados. |
| **4 temas de estudio y 6 idiomas** | Alterna entre **Obsidiana**, **Azul Pro**, **Ámbar Estudio** y **Papel claro** con vistas previas visuales e interfaz en 6 idiomas. |

---

## Inicio rápido

Descarga el instalador para macOS, Windows, Linux o Android desde [GitHub Releases](https://github.com/TideSparrow/VoxFoundry/releases/latest), o ejecútalo desde el código fuente:

```bash
git clone https://github.com/TideSparrow/VoxFoundry.git
cd VoxFoundry
pnpm install
pnpm tauri:dev
```

## Incrustar en cualquier web (sin backend ni CDN)

Exporta el paquete web, sube la carpeta a tu servidor estático, Cloudflare R2 o GitHub Pages, y añade dos líneas:

```html
<script type="module" src="./audio/voxfoundry-player.js"></script>
<voxfoundry-player src="./audio/article.mp3" cues="./audio/article.cues.json" title="Mi artículo" theme="dark"></voxfoundry-player>
```

---

## Licencia y apoyo

Publicado bajo [MIT License](LICENSE). Si VoxFoundry te ahorra tiempo, puedes [invitarme a un café en Buy Me a Coffee](https://buymeacoffee.com/marklongpcm).

## Más proyectos de TideSparrow

- [Browser Game Hub](https://browsergamehub.net/?utm_source=voxfoundry&utm_medium=referral&utm_campaign=github_readme&utm_content=es): Juega gratis en el navegador sin descargas.
- [BlockGames](https://freeblockgames.com/?utm_source=voxfoundry&utm_medium=referral&utm_campaign=github_readme&utm_content=es): Juega gratis a puzles de bloques, arena, rompeladrillos y mundos voxel 3D en tu navegador.
- [Shadowing English](https://github.com/TideSparrow/shadowing-english): App multiplataforma para practicar inglés con shadowing y subtítulos.
