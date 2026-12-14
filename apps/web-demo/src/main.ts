import "./style.css";
import {
  registerEdgeTtsPlayer,
  type EdgeTtsPlayerElement,
  type PlayerManifest,
} from "@edge-tts-studio/player";

registerEdgeTtsPlayer();

const DEMO_MANIFEST: PlayerManifest = {
  version: "1.0",
  title: "Edge TTS Studio Interactive Audio Demo",
  duration: 21.4,
  blocks: [
    {
      id: "blk-001",
      kind: { type: "heading", level: 1 },
      plainText: "Welcome to Edge TTS Studio.",
      voice: "en-US-AndrewMultilingualNeural",
    },
    {
      id: "blk-002",
      kind: { type: "paragraph" },
      plainText:
        "Most TTS GUIs only export a flat MP3 file. Edge TTS Studio captures exact SentenceBoundary timestamps so readers can click any sentence to jump playback.",
      voice: "en-US-AndrewMultilingualNeural",
    },
    {
      id: "blk-003",
      kind: { type: "paragraph" },
      plainText:
        "支持多语言混合朗读和逐句高亮同步。点击这一句，播放器会直接从这里开始播放。",
      voice: "zh-CN-YunxiNeural",
    },
    {
      id: "blk-004",
      kind: { type: "paragraph" },
      plainText:
        "Export MP3, SRT, VTT, and cues.json, then drop this zero-dependency Web Component onto any static page.",
      voice: "en-US-AvaMultilingualNeural",
    },
  ],
  cues: [
    {
      id: "cue-0001",
      blockId: "blk-001",
      text: "Welcome to Edge TTS Studio.",
      startChar: 0,
      endChar: 27,
      start: 0.0,
      end: 2.4,
    },
    {
      id: "cue-0002",
      blockId: "blk-002",
      text: "Most TTS GUIs only export a flat MP3 file.",
      startChar: 0,
      endChar: 42,
      start: 2.6,
      end: 6.4,
    },
    {
      id: "cue-0003",
      blockId: "blk-002",
      text: "Edge TTS Studio captures exact SentenceBoundary timestamps so readers can click any sentence to jump playback.",
      startChar: 43,
      endChar: 153,
      start: 6.6,
      end: 12.1,
    },
    {
      id: "cue-0004",
      blockId: "blk-003",
      text: "支持多语言混合朗读和逐句高亮同步。",
      startChar: 0,
      endChar: 17,
      start: 12.3,
      end: 14.9,
    },
    {
      id: "cue-0005",
      blockId: "blk-003",
      text: "点击这一句，播放器会直接从这里开始播放。",
      startChar: 17,
      endChar: 37,
      start: 15.1,
      end: 17.8,
    },
    {
      id: "cue-0006",
      blockId: "blk-004",
      text: "Export MP3, SRT, VTT, and cues.json, then drop this zero-dependency Web Component onto any static page.",
      startChar: 0,
      endChar: 103,
      start: 18.0,
      end: 21.4,
    },
  ],
};

const playerEl = document.getElementById("demo-player") as EdgeTtsPlayerElement | null;
if (playerEl) {
  playerEl.setManifest(DEMO_MANIFEST);
}

const themeBtn = document.getElementById("toggle-theme-btn");
themeBtn?.addEventListener("click", () => {
  if (!playerEl) return;
  const next = playerEl.getAttribute("theme") === "dark" ? "light" : "dark";
  playerEl.setAttribute("theme", next);
});

const copyBtn = document.getElementById("copy-embed-btn");
const embedCode = document.getElementById("embed-code");
copyBtn?.addEventListener("click", async () => {
  if (!embedCode?.textContent) return;
  await navigator.clipboard.writeText(embedCode.textContent);
  copyBtn.textContent = "Copied!";
  window.setTimeout(() => {
    copyBtn.textContent = "Copy Snippet";
  }, 1800);
});
