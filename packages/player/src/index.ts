export interface PlayerBlock {
  id: string;
  kind?: { type: "heading"; level: number } | { type: "paragraph" } | { type: "quote" } | { type: "listItem" };
  plainText: string;
  voice?: string;
}

export interface PlayerCue {
  id: string;
  blockId: string;
  text: string;
  startChar: number;
  endChar: number;
  start: number;
  end: number;
}

export interface PlayerManifest {
  version?: string;
  title?: string;
  audioUrl?: string;
  duration?: number;
  blocks?: PlayerBlock[];
  cues: PlayerCue[];
}

const SPEEDS = [1, 1.25, 1.5, 1.75, 2];

const STYLES = `
:host {
  --ets-bg: #ffffff;
  --ets-surface: #f8fafc;
  --ets-border: #e2e8f0;
  --ets-text: #0f172a;
  --ets-muted: #64748b;
  --ets-accent: #0f766e;
  --ets-accent-soft: #ccfbf1;
  --ets-accent-ring: rgba(15, 118, 110, 0.18);
  --ets-radius: 14px;
  display: block;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
  color: var(--ets-text);
}

:host([theme="dark"]) {
  --ets-bg: #0f172a;
  --ets-surface: #1e293b;
  --ets-border: #334155;
  --ets-text: #f8fafc;
  --ets-muted: #94a3b8;
  --ets-accent: #2dd4bf;
  --ets-accent-soft: rgba(45, 212, 191, 0.16);
  --ets-accent-ring: rgba(45, 212, 191, 0.25);
}

.card {
  background: var(--ets-bg);
  border: 1px solid var(--ets-border);
  border-radius: var(--ets-radius);
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--ets-border);
  background: var(--ets-surface);
}

.title {
  font-size: 14px;
  font-weight: 600;
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge {
  font-size: 11px;
  font-weight: 600;
  color: var(--ets-accent);
  background: var(--ets-accent-soft);
  padding: 2px 8px;
  border-radius: 999px;
  flex-shrink: 0;
}

.transcript {
  padding: 18px 20px;
  max-height: 320px;
  overflow-y: auto;
  line-height: 1.75;
  font-size: 15px;
}

.block {
  margin: 0 0 12px 0;
}

.block:last-child {
  margin-bottom: 0;
}

.block-heading {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.cue {
  cursor: pointer;
  border-radius: 5px;
  padding: 2px 3px;
  margin: 0 1px;
  transition: background-color 140ms ease, color 140ms ease;
}

.cue:hover {
  background: var(--ets-surface);
}

.cue[data-active="true"] {
  background: var(--ets-accent-soft);
  color: var(--ets-text);
  box-shadow: 0 0 0 2px var(--ets-accent-ring);
}

.controls {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-top: 1px solid var(--ets-border);
  background: var(--ets-surface);
}

.play-btn {
  width: 36px;
  height: 36px;
  border-radius: 999px;
  border: none;
  background: var(--ets-accent);
  color: #ffffff;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 14px;
  font-weight: 700;
  transition: transform 120ms ease, opacity 120ms ease;
}

.play-btn:hover {
  opacity: 0.92;
  transform: scale(1.03);
}

.scrubber-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.scrubber {
  width: 100%;
  accent-color: var(--ets-accent);
  cursor: pointer;
  margin: 0;
}

.time-row {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--ets-muted);
  font-variant-numeric: tabular-nums;
}

.speed-btn {
  border: 1px solid var(--ets-border);
  background: var(--ets-bg);
  color: var(--ets-text);
  border-radius: 8px;
  padding: 5px 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  min-width: 48px;
  text-align: center;
}

.speed-btn:hover {
  border-color: var(--ets-accent);
}

.vol-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.vol-btn {
  border: none;
  background: transparent;
  color: var(--ets-muted);
  cursor: pointer;
  padding: 2px;
  font-size: 14px;
  line-height: 1;
}

.vol-btn:hover {
  color: var(--ets-text);
}

.vol-slider {
  width: 64px;
  accent-color: var(--ets-accent);
  cursor: pointer;
  margin: 0;
}

.empty {
  color: var(--ets-muted);
  font-size: 13px;
  text-align: center;
  padding: 20px 0;
}
`;

function formatTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export class EdgeTtsPlayerElement extends HTMLElement {
  static get observedAttributes(): string[] {
    return ["src", "cues", "title", "theme"];
  }

  private shadow: ShadowRoot;
  private audio: HTMLAudioElement;
  private manifest: PlayerManifest | null = null;
  private activeCueId: string | null = null;
  private speedIndex = 0;
  private rafId: number | null = null;
  private demoTimer: number | null = null;
  private demoTime = 0;
  private demoPlaying = false;
  private audioCtx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private volumeGain = 1.4;
  private muted = false;

  constructor() {
    super();
    this.shadow = this.attachShadow({ mode: "open" });
    this.audio = new Audio();
    this.audio.preload = "metadata";
    this.audio.volume = 1.0;
    this.bindAudioEvents();
    this.renderShell();
  }

  connectedCallback(): void {
    this.loadFromAttributes();
  }

  disconnectedCallback(): void {
    this.stopLoops();
    this.audio.pause();
  }

  attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null): void {
    if (oldValue === newValue) return;
    if (name === "src" && newValue) {
      this.audio.src = newValue;
    }
    if (name === "cues" && newValue) {
      void this.fetchCues(newValue);
    }
    if (name === "title") {
      this.updateHeader();
    }
  }

  public setManifest(manifest: PlayerManifest, audioSrc?: string): void {
    this.manifest = manifest;
    const resolvedSrc = audioSrc || this.getAttribute("src") || manifest.audioUrl || "";
    if (resolvedSrc && this.audio.src !== resolvedSrc) {
      this.audio.src = resolvedSrc;
    }
    this.demoTime = 0;
    this.renderTranscript();
    this.updateHeader();
    this.updateControls(0);
  }

  public seekToCue(cueId: string, autoplay = true): void {
    const cue = this.manifest?.cues.find((c) => c.id === cueId);
    if (!cue) return;
    this.seekTo(cue.start, autoplay);
  }

  public seekTo(seconds: number, autoplay = false): void {
    const clamped = Math.max(0, Math.min(seconds, this.getDuration()));
    if (this.hasPlayableAudio()) {
      this.audio.currentTime = clamped;
      if (autoplay) {
        this.ensureGainPipeline();
        void this.audio.play();
      }
    } else {
      this.demoTime = clamped;
      if (autoplay) {
        this.startDemoPlayback();
      }
    }
    this.syncHighlight(clamped);
    this.updateControls(clamped);
  }

  private hasPlayableAudio(): boolean {
    return Boolean(this.audio.src);
  }

  private getDuration(): number {
    if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      return this.audio.duration;
    }
    if (this.manifest?.duration && this.manifest.duration > 0) {
      return this.manifest.duration;
    }
    const last = this.manifest?.cues[this.manifest.cues.length - 1];
    return last ? last.end : 0;
  }

  private loadFromAttributes(): void {
    const src = this.getAttribute("src");
    if (src) {
      this.audio.src = src;
    }
    const cuesUrl = this.getAttribute("cues");
    if (cuesUrl) {
      void this.fetchCues(cuesUrl);
      return;
    }
    this.loadInlineManifest();
  }

  private loadInlineManifest(): boolean {
    const inlineScript = this.querySelector('script[type="application/json"]');
    if (inlineScript?.textContent) {
      try {
        const parsed = JSON.parse(inlineScript.textContent) as PlayerManifest;
        this.setManifest(parsed);
        return true;
      } catch {
        // Ignore malformed inline JSON
      }
    }
    return false;
  }

  private async fetchCues(url: string): Promise<void> {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        this.loadInlineManifest();
        return;
      }
      const data = (await res.json()) as PlayerManifest;
      this.setManifest(data);
    } catch {
      // Fallback to embedded JSON manifest (e.g. when opened directly via file://)
      this.loadInlineManifest();
    }
  }

  private ensureGainPipeline(): void {
    if (this.gainNode) {
      if (this.audioCtx?.state === "suspended") {
        void this.audioCtx.resume();
      }
      return;
    }
    // Only attach Web Audio gain boost when same-origin or data: URL (avoid file:// CORS tainting)
    const src = this.audio.src || "";
    const safeForWebAudio =
      src.startsWith("data:") ||
      src.startsWith("blob:") ||
      (typeof window !== "undefined" && window.location.protocol !== "file:");
    if (!safeForWebAudio) return;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(this.audio);
      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : this.volumeGain;
      source.connect(gain);
      gain.connect(ctx.destination);
      this.audioCtx = ctx;
      this.gainNode = gain;
    } catch {
      // Fallback to native HTMLAudioElement volume
    }
  }

  private applyVolume(): void {
    const effective = this.muted ? 0 : this.volumeGain;
    if (this.gainNode) {
      this.gainNode.gain.value = effective;
      this.audio.volume = 1.0;
    } else {
      this.audio.volume = Math.max(0, Math.min(1, effective));
    }
    const btn = this.shadow.querySelector<HTMLButtonElement>(".vol-btn");
    if (btn) {
      btn.textContent = effective === 0 ? "🔇" : effective < 0.7 ? "🔉" : "🔊";
    }
  }

  private bindAudioEvents(): void {
    this.audio.addEventListener("loadedmetadata", () => {
      this.updateControls(this.audio.currentTime);
    });
    this.audio.addEventListener("play", () => {
      this.updatePlayButton(true);
      this.startRafLoop();
    });
    this.audio.addEventListener("pause", () => {
      this.updatePlayButton(false);
      this.stopLoops();
    });
    this.audio.addEventListener("ended", () => {
      this.updatePlayButton(false);
      this.stopLoops();
    });
  }

  private startRafLoop(): void {
    this.stopLoops();
    const tick = () => {
      const t = this.audio.currentTime;
      this.syncHighlight(t);
      this.updateControls(t);
      if (!this.audio.paused) {
        this.rafId = requestAnimationFrame(tick);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private startDemoPlayback(): void {
    this.stopLoops();
    this.demoPlaying = true;
    this.updatePlayButton(true);
    let lastTs = performance.now();
    const step = (now: number) => {
      const dt = ((now - lastTs) / 1000) * SPEEDS[this.speedIndex];
      lastTs = now;
      this.demoTime += dt;
      const dur = this.getDuration();
      if (dur > 0 && this.demoTime >= dur) {
        this.demoTime = 0;
        this.demoPlaying = false;
        this.updatePlayButton(false);
        this.syncHighlight(0);
        this.updateControls(0);
        return;
      }
      this.syncHighlight(this.demoTime);
      this.updateControls(this.demoTime);
      if (this.demoPlaying) {
        this.demoTimer = requestAnimationFrame(step);
      }
    };
    this.demoTimer = requestAnimationFrame(step);
  }

  private stopLoops(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.demoTimer !== null) {
      cancelAnimationFrame(this.demoTimer);
      this.demoTimer = null;
    }
    this.demoPlaying = false;
  }

  private togglePlay(): void {
    if (this.hasPlayableAudio()) {
      if (this.audio.paused) {
        this.ensureGainPipeline();
        void this.audio.play();
      } else {
        this.audio.pause();
      }
      return;
    }
    if (this.demoPlaying) {
      this.stopLoops();
      this.updatePlayButton(false);
    } else if (this.manifest && this.manifest.cues.length > 0) {
      this.startDemoPlayback();
    }
  }

  private cycleSpeed(delta = 1): void {
    this.speedIndex =
      (this.speedIndex + delta + SPEEDS.length) % SPEEDS.length;
    const rate = SPEEDS[this.speedIndex];
    this.audio.playbackRate = rate;
    const btn = this.shadow.querySelector<HTMLButtonElement>(".speed-btn");
    if (btn) btn.textContent = `${rate}x`;
  }

  private stepCue(delta: -1 | 1): void {
    const cues = this.manifest?.cues;
    if (!cues || cues.length === 0) return;
    const curTime = this.hasPlayableAudio()
      ? this.audio.currentTime
      : this.demoTime;
    let idx = cues.findIndex((c) => c.id === this.activeCueId);
    if (idx === -1) {
      idx = cues.reduce((best, c, i) => (c.start <= curTime ? i : best), 0);
    }
    const targetIdx =
      delta < 0 && curTime - cues[idx].start > 1.2
        ? idx
        : Math.max(0, Math.min(cues.length - 1, idx + delta));
    const wasPlaying = this.hasPlayableAudio()
      ? !this.audio.paused
      : this.demoPlaying;
    this.seekTo(cues[targetIdx].start, wasPlaying);
  }

  private syncHighlight(currentTime: number): void {
    if (!this.manifest) return;
    const active = this.manifest.cues.find(
      (c) => currentTime >= c.start && currentTime <= c.end + 0.08
    );
    const nextId = active?.id ?? null;
    if (nextId === this.activeCueId) return;

    if (this.activeCueId) {
      const prevEl = this.shadow.querySelector<HTMLElement>(`[data-cue-id="${this.activeCueId}"]`);
      prevEl?.removeAttribute("data-active");
    }
    this.activeCueId = nextId;
    if (nextId) {
      const nextEl = this.shadow.querySelector<HTMLElement>(`[data-cue-id="${nextId}"]`);
      if (nextEl) {
        nextEl.setAttribute("data-active", "true");
        nextEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }

    this.dispatchEvent(
      new CustomEvent("cuechange", {
        detail: { cue: active ?? null, currentTime },
        bubbles: true,
        composed: true,
      })
    );
  }

  private renderShell(): void {
    this.shadow.innerHTML = `
      <style>${STYLES}</style>
      <div class="card" tabindex="0" aria-label="Edge TTS Audio Player">
        <div class="header">
          <h3 class="title">Edge TTS Audio Reader</h3>
          <span class="badge">Sentence Sync</span>
        </div>
        <div class="transcript">
          <div class="empty">Load a cues.json manifest to enable click-to-jump playback.</div>
        </div>
        <div class="controls">
          <button class="play-btn" type="button" aria-label="Play or pause">▶</button>
          <div class="scrubber-wrap">
            <input class="scrubber" type="range" min="0" max="100" step="0.05" value="0" aria-label="Playback position" />
            <div class="time-row">
              <span class="time-cur">0:00</span>
              <span class="time-dur">0:00</span>
            </div>
          </div>
          <button class="speed-btn" type="button" aria-label="Playback speed">1x</button>
          <div class="vol-wrap">
            <button class="vol-btn" type="button" aria-label="Mute or unmute">🔊</button>
            <input class="vol-slider" type="range" min="0" max="2" step="0.05" value="1.4" aria-label="Volume" />
          </div>
        </div>
      </div>
    `;

    this.shadow.querySelector(".play-btn")?.addEventListener("click", () => this.togglePlay());
    this.shadow.querySelector(".speed-btn")?.addEventListener("click", () => this.cycleSpeed());
    this.shadow.querySelector(".vol-btn")?.addEventListener("click", () => {
      this.muted = !this.muted;
      this.applyVolume();
    });
    this.shadow.querySelector<HTMLInputElement>(".vol-slider")?.addEventListener("input", (e) => {
      const target = e.currentTarget as HTMLInputElement;
      this.volumeGain = parseFloat(target.value);
      this.muted = this.volumeGain === 0;
      this.applyVolume();
    });
    this.shadow.querySelector<HTMLInputElement>(".scrubber")?.addEventListener("input", (e) => {
      const target = e.currentTarget as HTMLInputElement;
      this.seekTo(parseFloat(target.value), false);
    });
    this.shadow.querySelector<HTMLElement>(".card")?.addEventListener("keydown", (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        this.togglePlay();
      } else if (e.key === "ArrowLeft" || e.key === "[" || e.key === "j" || e.key === "J") {
        e.preventDefault();
        this.stepCue(-1);
      } else if (e.key === "ArrowRight" || e.key === "]" || e.key === "l" || e.key === "L") {
        e.preventDefault();
        this.stepCue(1);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        this.cycleSpeed(-1);
      } else if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        this.cycleSpeed(1);
      }
    });
  }

  private updateHeader(): void {
    const titleEl = this.shadow.querySelector(".title");
    if (titleEl) {
      titleEl.textContent =
        this.getAttribute("title") || this.manifest?.title || "Edge TTS Audio Reader";
    }
  }

  private updatePlayButton(playing: boolean): void {
    const btn = this.shadow.querySelector(".play-btn");
    if (btn) btn.textContent = playing ? "❚❚" : "▶";
  }

  private updateControls(currentTime: number): void {
    const dur = this.getDuration();
    const scrubber = this.shadow.querySelector<HTMLInputElement>(".scrubber");
    if (scrubber) {
      scrubber.max = String(dur > 0 ? dur : 100);
      scrubber.value = String(Math.min(currentTime, dur || 0));
    }
    const curEl = this.shadow.querySelector(".time-cur");
    const durEl = this.shadow.querySelector(".time-dur");
    if (curEl) curEl.textContent = formatTime(currentTime);
    if (durEl) durEl.textContent = formatTime(dur);
  }

  private renderTranscript(): void {
    const container = this.shadow.querySelector(".transcript");
    if (!container) return;
    if (!this.manifest || this.manifest.cues.length === 0) {
      container.innerHTML = `<div class="empty">No cues available.</div>`;
      return;
    }

    container.innerHTML = "";
    const byBlock = new Map<string, PlayerCue[]>();
    for (const cue of this.manifest.cues) {
      const list = byBlock.get(cue.blockId) ?? [];
      list.push(cue);
      byBlock.set(cue.blockId, list);
    }

    const blockMeta = new Map((this.manifest.blocks ?? []).map((b) => [b.id, b]));

    for (const [blockId, cues] of byBlock.entries()) {
      const p = document.createElement("p");
      const meta = blockMeta.get(blockId);
      p.className = meta?.kind?.type === "heading" ? "block block-heading" : "block";

      for (const cue of cues) {
        const span = document.createElement("span");
        span.className = "cue";
        span.dataset.cueId = cue.id;
        span.textContent = cue.text + " ";
        span.title = `${formatTime(cue.start)} – ${formatTime(cue.end)}`;
        span.addEventListener("click", () => this.seekToCue(cue.id, true));
        p.appendChild(span);
      }
      container.appendChild(p);
    }
  }
}

export type VoxFoundryPlayerElement = EdgeTtsPlayerElement;

class LegacyEdgeTtsPlayerElement extends EdgeTtsPlayerElement {}

export function registerVoxFoundryPlayer(tagName = "voxfoundry-player"): void {
  if (typeof customElements !== "undefined" && !customElements.get(tagName)) {
    customElements.define(tagName, EdgeTtsPlayerElement);
  }
}

export function registerEdgeTtsPlayer(tagName = "edge-tts-player"): void {
  if (typeof customElements !== "undefined" && !customElements.get(tagName)) {
    customElements.define(tagName, LegacyEdgeTtsPlayerElement);
  }
}

registerVoxFoundryPlayer();
registerEdgeTtsPlayer();
