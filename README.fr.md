<div align="center">

<img src="apps/desktop/app-icon.png" alt="VoxFoundry" width="112" height="112" />

# VoxFoundry

**Station de travail vocale IA open-source et locale-first.**  
Conçue en Rust (~5,3 Mo). Clonez votre propre voix hors ligne via MLX/PyTorch, orchestrez plus de 310 voix neuronales en Markdown, personnalisez vos règles de prononciation, exportez MP3/SRT/VTT et lecteurs web synchronisés, lisez n'importe quel texte via l'orbe flottant global et connectez vos agents IA via MCP — sans clé API.

[![License: MIT](https://img.shields.io/badge/License-MIT-18181B.svg?style=flat-square)](LICENSE)
[![Voices](https://img.shields.io/badge/Voices-Local%20Clone%20%2B%20310%2B%20Neural-0F766E.svg?style=flat-square)](https://github.com/TideSparrow/VoxFoundry/releases/latest)
[![Release](https://img.shields.io/badge/Download-macOS%20%7C%20Windows%20%7C%20Linux%20%7C%20Android-2563EB.svg?style=flat-square)](https://github.com/TideSparrow/VoxFoundry/releases/latest)
[![Bundle Size](https://img.shields.io/badge/macOS%20DMG-5.3%20MB-18181B.svg?style=flat-square)](https://github.com/TideSparrow/VoxFoundry/releases/latest)
[![GitHub Stars](https://img.shields.io/github/stars/TideSparrow/VoxFoundry?style=flat-square&color=18181B)](https://github.com/TideSparrow/VoxFoundry/stargazers)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-FFDD00?style=flat-square&logo=buymeacoffee&logoColor=000000)](https://buymeacoffee.com/marklongpcm)

<br />

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · **Français**

<br /><br />

<img src="docs/screenshots/fr.webp" alt="Capture d'écran de VoxFoundry" width="100%" />

</div>

---

## Vidéo de démonstration

https://github.com/user-attachments/assets/bd67e078-3cba-4b0e-8f1f-df80ee04b4bd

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
| **Clonage vocal local & dictionnaire** | Enregistrez 10 secondes de voix (ou importez WAV/MP3) pour cloner votre voix hors ligne avec **F5-TTS MLX / PyTorch** ou votre propre serveur HTTP local (CosyVoice / Fish-Speech / GPT-SoVITS), combinez-la avec 310+ voix neuronales et personnalisez vos règles de prononciation. |
| **Moteur Rust pur (sans configuration)** | Application native Tauri 2.0 (~5,3 Mo DMG) avec client Edge Neural TTS (Sec-MS-GEC v2). Plus de 310 voix sans Python, Node ni clé API. |
| **Orbe flottant de lecture globale** | Sélectionnez du texte dans n'importe quelle app ou utilisez un raccourci global (`Alt+S` ou personnalisé) pour afficher un orbe déplaçable avec lecture instantanée, mémorisation de la voix et de la vitesse (`1x–2x`), export MP3/`.md` et bibliothèque **Quick Reads** dédiée. |
| **Surlignage synchronisé et saut au clic** | Capture les horodatages `SentenceBoundary` (`cues.json`) exacts. Cliquez sur n'importe quelle phrase pour y accéder immédiatement. |
| **Glisser-déposer et nettoyage Markdown** | Déposez un ou plusieurs fichiers `.md` / `.txt` dans la fenêtre. Supprime automatiquement badges, images, URLs, séparateurs et blocs de code. |
| **Synthèse incrémentale SHA-256** | Changez de voix par bloc avec `<!-- voice: fr-FR-DeniseNeural -->`. Seuls les paragraphes modifiés sont regénérés (3 en parallèle). |
| **Pack web sans CDN et HTML autonome** | Exportez MP3, SRT, VTT, `cues.json`, `voxfoundry-player.js` (4 Ko), `index.html` et un fichier unique `*.standalone.html` lisible hors ligne. |
| **Écoute instantanée et historique** | Testez chaque voix directement depuis le menu déroulant ou la galerie, avec historique des voix récentes et sauvegarde automatique des documents. |
| **4 thèmes studio et 6 langues** | Choisissez entre **Obsidienne**, **Bleu Pro**, **Ambre Studio** et **Papier clair** avec aperçus visuels, et interface traduite en 6 langues. |

---

## Démarrage rapide

Téléchargez l'installeur macOS, Windows, Linux ou Android depuis [GitHub Releases](https://github.com/TideSparrow/VoxFoundry/releases/latest), ou lancez depuis les sources :

```bash
git clone https://github.com/TideSparrow/VoxFoundry.git
cd VoxFoundry
pnpm install
pnpm tauri:dev
```

## Intégration sur n'importe quel site (sans backend ni CDN)

Exportez le pack web, envoyez le dossier sur votre hébergement statique, Cloudflare R2 ou GitHub Pages, puis ajoutez deux lignes :

```html
<script type="module" src="./audio/voxfoundry-player.js"></script>
<voxfoundry-player src="./audio/article.mp3" cues="./audio/article.cues.json" title="Mon article" theme="dark"></voxfoundry-player>
```

---

## Licence et soutien

Distribué sous [MIT License](LICENSE). Si VoxFoundry vous fait gagner du temps, vous pouvez [m'offrir un café sur Buy Me a Coffee](https://buymeacoffee.com/marklongpcm).

## Autres projets de TideSparrow

- [Browser Game Hub](https://browsergamehub.net/?utm_source=voxfoundry&utm_medium=referral&utm_campaign=github_readme&utm_content=fr) : Jouez gratuitement dans votre navigateur sans téléchargement.
- [BlockGames](https://freeblockgames.com/?utm_source=voxfoundry&utm_medium=referral&utm_campaign=github_readme&utm_content=fr) : Jouez gratuitement à des puzzles de blocs, casse-briques et mondes voxel 3D dans votre navigateur.
- [Shadowing English](https://github.com/TideSparrow/shadowing-english) : Application multiplateforme de shadowing et d'entraînement à l'anglais avec sous-titres.
