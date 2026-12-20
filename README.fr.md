<div align="center">

<img src="apps/desktop/app-icon.png" alt="Text to Voice Studio" width="112" height="112" />

# Text to Voice Studio

**Studio gratuit de synthèse vocale et lecteur synchronisé avec Microsoft Edge Neural TTS.**  
Convertissez vos fichiers Markdown en MP3, sous-titres SRT/VTT et lecteurs web auto-hébergés avec saut au clic. Sans clé API.

[![License: MIT](https://img.shields.io/badge/License-MIT-18181B.svg?style=flat-square)](LICENSE)
[![Edge TTS](https://img.shields.io/badge/Edge%20TTS-310%2B%20Neural%20Voices-0F766E.svg?style=flat-square)](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)
[![Release](https://img.shields.io/badge/Download-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20Android-2563EB.svg?style=flat-square)](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)
[![Bundle Size](https://img.shields.io/badge/macOS%20DMG-5.3%20MB-18181B.svg?style=flat-square)](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest)
[![GitHub Stars](https://img.shields.io/github/stars/TideSparrow/TextToVoiceStudio?style=flat-square&color=18181B)](https://github.com/TideSparrow/TextToVoiceStudio/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=flat-square&logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

<br />

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · **Français**

<br /><br />

<img src="docs/screenshots/fr.webp" alt="Capture d'écran de Text to Voice Studio" width="100%" />

</div>

---

## Vidéo de démonstration

https://github.com/user-attachments/assets/614b7d96-62b7-4ab3-ba62-32ca3350aa3c

[Ouvrir le MP4 directement](docs/videos/promo-fr.mp4) · Voix off et sous-titres générés en direct via notre serveur MCP intégré.

## Captures d'écran

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/studio-light.png" alt="Paper Light" width="100%" /><br /><sub><b>Paper Light</b> — Éditeur Markdown et lecteur synchronisé</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/settings-mcp.png" alt="MCP Integration" width="100%" /><br /><sub><b>Agent IA (MCP)</b> — Connexion en un clic pour Antigravity, Cursor et Claude</sub></td>
  </tr>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/voices-pack.png" alt="310+ Neural Voices" width="100%" /><br /><sub><b>310+ voix neuronales</b> — Filtre par langue et écoute instantanée</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/studio-dark.png" alt="Obsidian Dark" width="100%" /><br /><sub><b>Obsidian Dark</b> — Cache SHA-256 et export MP3 / SRT / Pack Web</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/quick-read-orb-fr.png" alt="Global Quick-Read Floating Orb" width="100%" /><br /><sub><b>Orbe flottant de lecture globale</b> — Sélectionnez du texte ou utilisez un raccourci global dans n'importe quelle app</sub></td>
  </tr>
</table>

## Fonctionnalités clés

| Capacité | Détail |
| :--- | :--- |
| **Moteur Rust pur (sans configuration)** | Application native Tauri 2.0 (~5,3 Mo DMG) avec client Edge Neural TTS (Sec-MS-GEC v2). Plus de 310 voix sans Python, Node ni clé API. |
| **Orbe flottant de lecture globale** | Sélectionnez du texte dans n'importe quelle app ou utilisez un raccourci global (`Alt+S` ou personnalisé) pour afficher un orbe déplaçable avec lecture instantanée, mémorisation de la voix et de la vitesse (`1x–2x`), export MP3/`.md` et bibliothèque **Quick Reads** dédiée. |
| **Surlignage synchronisé et saut au clic** | Capture les horodatages `SentenceBoundary` (`cues.json`) exacts. Cliquez sur n'importe quelle phrase pour y accéder immédiatement. |
| **Glisser-déposer et nettoyage Markdown** | Déposez un ou plusieurs fichiers `.md` / `.txt` dans la fenêtre. Supprime automatiquement badges, images, URLs, séparateurs et blocs de code. |
| **Synthèse incrémentale SHA-256** | Changez de voix par bloc avec `<!-- voice: fr-FR-DeniseNeural -->`. Seuls les paragraphes modifiés sont regénérés (3 en parallèle). |
| **Pack web sans CDN et HTML autonome** | Exportez MP3, SRT, VTT, `cues.json`, `edge-tts-player.js` (4 Ko), `index.html` et un fichier unique `*.standalone.html` lisible hors ligne. |
| **Écoute instantanée et historique** | Testez chaque voix directement depuis le menu déroulant ou la galerie, avec historique des voix récentes et sauvegarde automatique des documents. |
| **4 thèmes studio et 6 langues** | Choisissez entre **Obsidienne**, **Bleu Pro**, **Ambre Studio** et **Papier clair** avec aperçus visuels, et interface traduite en 6 langues. |

---

## Démarrage rapide

Téléchargez l'installeur macOS ou Windows depuis [GitHub Releases](https://github.com/TideSparrow/TextToVoiceStudio/releases/latest), ou lancez depuis les sources :

```bash
git clone https://github.com/TideSparrow/TextToVoiceStudio.git
cd TextToVoiceStudio
pnpm install
pnpm tauri:dev
```

## Intégration sur n'importe quel site (sans backend ni CDN)

Exportez le pack web, envoyez le dossier sur votre hébergement statique, Cloudflare R2 ou GitHub Pages, puis ajoutez deux lignes :

```html
<script type="module" src="./audio/edge-tts-player.js"></script>
<edge-tts-player src="./audio/article.mp3" cues="./audio/article.cues.json" title="Mon article" theme="dark"></edge-tts-player>
```

---

## Licence et soutien

Distribué sous [MIT License](LICENSE). Si Text to Voice Studio vous fait gagner du temps, vous pouvez [m'offrir un café sur Buy Me a Coffee](https://buymeacoffee.com/marklongpcm).

## Autres projets de TideSparrow

- [Browser Game Hub](https://browsergamehub.net/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=fr) : Jouez gratuitement dans votre navigateur sans téléchargement.
- [BlockGames](https://freeblockgames.com/?utm_source=edge_tts_studio&utm_medium=referral&utm_campaign=github_readme&utm_content=fr) : Jouez gratuitement à des puzzles de blocs, casse-briques et mondes voxel 3D dans votre navigateur.
- [Shadowing English](https://github.com/TideSparrow/shadowing-english) : Application multiplateforme de shadowing et d'entraînement à l'anglais avec sous-titres.
