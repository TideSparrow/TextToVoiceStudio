import { useEffect, useRef, useState } from "react";
import {
  Check,
  Loader2,
  Mic,
  Play,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import type { LocaleCode } from "../i18n/locales";
import {
  deleteLocalVoiceBridge,
  LOCAL_VOICE_PREFIX,
  openMicrophoneSettingsBridge,
  processAndEncodeWav,
  readLocalVoiceRefAudioBridge,
  saveLocalVoiceBridge,
  startNativeMicRecordingBridge,
  stopNativeMicRecordingBridge,
} from "../lib/localVoiceBridge";
import { isTauriRuntime } from "../lib/ttsBridge";
import type { LocalVoiceProfile } from "../lib/types";

interface RecordMyVoiceModalProps {
  open: boolean;
  onClose: () => void;
  locale: LocaleCode;
  localVoices: LocalVoiceProfile[];
  onVoicesChanged: () => Promise<void> | void;
  onSelectVoice?: (voiceShortName: string) => void;
  onOpenLocalSettings?: () => void;
}

const SAMPLE_SCRIPTS = {
  zh: "今天天气真不错，我正在录制属于自己的专属声音，用来朗读文章和制作播客，欢迎收听。",
  en: "Hello, welcome to my studio. Today is a nice day, and I am recording my own voice for clear and natural reading.",
};

const MAX_RECORD_SECS = 15;

export function RecordMyVoiceModal({
  open,
  onClose,
  locale,
  localVoices,
  onVoicesChanged,
  onSelectVoice,
  onOpenLocalSettings,
}: RecordMyVoiceModalProps) {
  const isZh = locale === "zh-CN";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [scriptLang, setScriptLang] = useState<"zh" | "en">(isZh ? "zh" : "en");
  const [refText, setRefText] = useState<string>(
    isZh ? SAMPLE_SCRIPTS.zh : SAMPLE_SCRIPTS.en
  );
  const [voiceName, setVoiceName] = useState<string>(
    isZh ? "我的声音 · 播客版" : "My Voice · Studio"
  );

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSecs, setElapsedSecs] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(28).fill(0.14));
  const [capturedWav, setCapturedWav] = useState<{
    base64: string;
    durationSecs: number;
    url: string;
    ext: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const sampleRateRef = useRef<number>(48000);
  const usingNativeMicRef = useRef<boolean>(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopTracksAndTimers = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (analyserRef.current) {
      analyserRef.current.disconnect();
      analyserRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopTracksAndTimers();
      setIsRecording(false);
      setStep(1);
      setErrorMsg(null);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      setPlayingId(null);
    }
    return () => {
      stopTracksAndTimers();
    };
  }, [open]);

  if (!open) return null;

  const stopRecording = async () => {
    setIsRecording(false);
    stopTracksAndTimers();

    if (usingNativeMicRef.current) {
      usingNativeMicRef.current = false;
      try {
        const res = await stopNativeMicRecordingBridge();
        const bin = atob(res.audioBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const wavBlob = new Blob([bytes], { type: "audio/wav" });
        if (capturedWav?.url) URL.revokeObjectURL(capturedWav.url);
        const url = URL.createObjectURL(wavBlob);
        setCapturedWav({
          base64: res.audioBase64,
          durationSecs: res.durationSecs,
          url,
          ext: "wav",
        });
        setStep(2);
      } catch (err) {
        setErrorMsg(String(err));
      }
      return;
    }

    const recorded = chunksRef.current;
    if (recorded.length === 0) return;

    const { base64, durationSecs, wavBlob } = processAndEncodeWav(
      recorded,
      sampleRateRef.current,
      24000
    );
    if (capturedWav?.url) URL.revokeObjectURL(capturedWav.url);
    const url = URL.createObjectURL(wavBlob);
    setCapturedWav({ base64, durationSecs, url, ext: "wav" });
    setStep(2);
  };

  const startRecording = async () => {
    setErrorMsg(null);
    const canUseWebMic =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

    // Prefer native Rust/AVFoundation mic recording when WebView lacks mediaDevices (macOS WKWebView)
    if (!canUseWebMic && isTauriRuntime()) {
      try {
        await startNativeMicRecordingBridge();
        usingNativeMicRef.current = true;
        setIsRecording(true);
        setElapsedSecs(0);

        const startedAt = Date.now();
        timerRef.current = window.setInterval(() => {
          const sec = Math.floor((Date.now() - startedAt) / 1000);
          setElapsedSecs(sec);
          if (sec >= MAX_RECORD_SECS) {
            void stopRecording();
          }
        }, 200);

        let phase = 0;
        const animateNative = () => {
          phase += 0.14;
          const nextBars = Array.from({ length: 28 }, (_, i) => {
            const wave =
              0.35 +
              0.35 * Math.sin(phase + i * 0.45) +
              0.2 * Math.cos(phase * 1.7 - i * 0.25);
            return Math.max(0.14, Math.min(0.95, wave));
          });
          setBars(nextBars);
          rafRef.current = requestAnimationFrame(animateNative);
        };
        rafRef.current = requestAnimationFrame(animateNative);
        return;
      } catch (err) {
        usingNativeMicRef.current = false;
        setErrorMsg(String(err));
        return;
      }
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      usingNativeMicRef.current = false;
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      sampleRateRef.current = ctx.sampleRate;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyserRef.current = analyser;

      const processor = ctx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      chunksRef.current = [];

      processor.onaudioprocess = (ev) => {
        const channelData = ev.inputBuffer.getChannelData(0);
        chunksRef.current.push(new Float32Array(channelData));
      };

      source.connect(analyser);
      analyser.connect(processor);
      processor.connect(ctx.destination);

      setIsRecording(true);
      setElapsedSecs(0);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const sec = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSecs(sec);
        if (sec >= MAX_RECORD_SECS) {
          void stopRecording();
        }
      }, 200);

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const animate = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(freqData);
        const nextBars: number[] = [];
        for (let i = 0; i < 28; i++) {
          const idx = Math.min(freqData.length - 1, Math.floor((i * freqData.length) / 28));
          const val = Math.max(0.12, Math.min(1, freqData[idx] / 190));
          nextBars.push(val);
        }
        setBars(nextBars);
        rafRef.current = requestAnimationFrame(animate);
      };
      rafRef.current = requestAnimationFrame(animate);
    } catch (err) {
      setErrorMsg(
        isZh
          ? `无法访问麦克风，请检查系统麦克风权限或直接导入本地音频：${String(err)}`
          : `Microphone access failed. Check permissions or import a WAV/MP3 file: ${String(err)}`
      );
    }
  };

  const handleImportFile = async (file: File) => {
    setErrorMsg(null);
    const ext = file.name.split(".").pop()?.toLowerCase() || "wav";
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64 = btoa(binary);
    if (capturedWav?.url) URL.revokeObjectURL(capturedWav.url);
    const url = URL.createObjectURL(file);
    setCapturedWav({ base64, durationSecs: 0, url, ext });
    setStep(2);
  };

  const handleSaveProfile = async () => {
    if (!capturedWav) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const saved = await saveLocalVoiceBridge({
        name: voiceName.trim() || (isZh ? "我的声音" : "My Voice"),
        locale: scriptLang === "zh" ? "zh-CN" : "en-US",
        refText: refText.trim(),
        audioBase64: capturedWav.base64,
        audioExt: capturedWav.ext,
        durationSecs: capturedWav.durationSecs,
      });
      await onVoicesChanged();
      if (onSelectVoice) {
        onSelectVoice(`${LOCAL_VOICE_PREFIX}${saved.id}`);
      }
      setStep(1);
      setCapturedWav(null);
    } catch (err) {
      setErrorMsg(String(err));
    } finally {
      setSaving(false);
    }
  };

  const handlePlaySavedVoice = async (profile: LocalVoiceProfile) => {
    if (playingId === profile.id) {
      previewAudioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    try {
      const b64 = await readLocalVoiceRefAudioBridge(profile.id);
      const audio = new Audio(`data:audio/wav;base64,${b64}`);
      previewAudioRef.current?.pause();
      previewAudioRef.current = audio;
      setPlayingId(profile.id);
      audio.onended = () => setPlayingId(null);
      await audio.play();
    } catch (err) {
      setErrorMsg(String(err));
      setPlayingId(null);
    }
  };

  const handleDeleteSavedVoice = async (voiceId: string) => {
    try {
      await deleteLocalVoiceBridge(voiceId);
      await onVoicesChanged();
    } catch (err) {
      setErrorMsg(String(err));
    }
  };

  const fmtTime = (s: number) =>
    `00:${String(Math.min(MAX_RECORD_SECS, s)).padStart(2, "0")}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="animate-sheet-up safe-bottom flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border shadow-2xl sm:rounded-2xl"
        style={{
          backgroundColor: "var(--bg-panel)",
          borderColor: "var(--border-ctrl)",
          color: "var(--text-primary)",
        }}
      >
        {/* Mobile Drag Handle */}
        <div className="flex shrink-0 justify-center pb-1 pt-2.5 sm:hidden">
          <div className="h-1 w-10 rounded-full bg-[var(--border-ctrl)]" />
        </div>
        {/* Header */}
        <div
          className="flex shrink-0 items-start justify-between border-b px-4 py-3 sm:px-6 sm:py-4"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {isZh ? "录制我的音色" : "Record My Voice"}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {isZh
                ? "只需 10 秒干声，即可在本地离线复刻你的专属音色"
                : "Record 10 seconds of clean speech to clone your personal voice offline"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] sm:h-7 sm:w-7"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3-Step Indicator */}
        <div
          className="flex items-center justify-between border-b px-6 py-3 text-xs"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-sidebar)",
          }}
        >
          {[
            { num: 1 as const, label: isZh ? "1. 录制干声" : "1. Record Sample" },
            {
              num: 2 as const,
              label: isZh ? "2. 降噪与文本校对" : "2. Denoise & Transcript",
            },
            { num: 3 as const, label: isZh ? "3. 命名并保存" : "3. Name & Save" },
          ].map((item, idx) => (
            <div key={item.num} className="flex items-center gap-2">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                  step === item.num
                    ? "bg-teal-600 text-white"
                    : step > item.num
                      ? "bg-emerald-500/20 text-emerald-500"
                      : "bg-[var(--bg-ctrl)] text-[var(--text-muted)]"
                }`}
              >
                {step > item.num ? <Check className="h-3 w-3" /> : item.num}
              </span>
              <span
                className={
                  step === item.num
                    ? "font-medium text-[var(--text-primary)]"
                    : "text-[var(--text-muted)]"
                }
              >
                {item.label}
              </span>
              {idx < 2 && (
                <span
                  className="mx-2 hidden sm:inline-block h-px w-8"
                  style={{ backgroundColor: "var(--border-ctrl)" }}
                />
              )}
            </div>
          ))}
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-400">
              <span className="flex-1 break-all">{errorMsg}</span>
              {isTauriRuntime() && (
                <button
                  type="button"
                  onClick={() => void openMicrophoneSettingsBridge()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-500/20 px-2.5 py-1 text-[11px] font-medium text-rose-200 hover:bg-rose-500/30 transition"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {isZh ? "打开麦克风权限设置" : "Open Mic Permissions"}
                </button>
              )}
            </div>
          )}

          {step === 1 && (
            <>
              {/* Reference Script Box */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-article)] p-4 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>
                    {isZh
                      ? "请用自然语速朗读以下示例文本（自动对齐参考文本）："
                      : "Read this sample prompt naturally (auto-aligned as reference text):"}
                  </span>
                  <div className="flex items-center gap-1">
                    {(["zh", "en"] as const).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => {
                          setScriptLang(lang);
                          setRefText(SAMPLE_SCRIPTS[lang]);
                        }}
                        className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                          scriptLang === lang
                            ? "bg-teal-600 text-white"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {lang === "zh" ? "中文" : "EN"}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-sm leading-relaxed text-[var(--text-primary)] font-medium">
                  {refText}
                </p>
              </div>

              {/* Waveform & Record Button */}
              <div className="flex flex-col items-center justify-center py-3 space-y-4">
                <div className="flex h-16 items-center justify-center gap-1.5">
                  {bars.map((v, i) => (
                    <div
                      key={i}
                      className="w-1.5 rounded-full transition-all duration-75"
                      style={{
                        height: `${Math.round(v * 58)}px`,
                        background: isRecording
                          ? i % 2 === 0
                            ? "linear-gradient(180deg, #14b8a6 0%, #f43f5e 100%)"
                            : "linear-gradient(180deg, #0d9488 0%, #fb7185 100%)"
                          : "var(--wave-idle)",
                      }}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      isRecording ? stopRecording() : void startRecording()
                    }
                    className={`flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition-transform active:scale-95 ${
                      isRecording
                        ? "bg-rose-500 text-white ring-4 ring-rose-500/25"
                        : "bg-teal-600 text-white hover:bg-teal-500"
                    }`}
                    title={
                      isRecording
                        ? isZh
                          ? "停止录制"
                          : "Stop Recording"
                        : isZh
                          ? "开始录制"
                          : "Start Recording"
                    }
                  >
                    {isRecording ? (
                      <Square className="h-5 w-5 fill-current" />
                    ) : (
                      <Mic className="h-6 w-6" />
                    )}
                  </button>
                  <div className="text-left">
                    <div className="font-mono text-base font-semibold text-[var(--text-primary)]">
                      {fmtTime(elapsedSecs)}{" "}
                      <span className="text-xs font-normal text-[var(--text-muted)]">
                        / 00:{MAX_RECORD_SECS}
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {isRecording
                        ? isZh
                          ? "正在录制，说完点击停止..."
                          : "Recording... click stop when finished"
                        : isZh
                          ? "点击麦克风开始录音（建议 8–15 秒）"
                          : "Click mic to start (8–15s recommended)"}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/wav,audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,.wav,.mp3,.m4a"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleImportFile(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-teal-500 transition-colors"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {isZh
                      ? "或选择导入本地 WAV / MP3 干声文件"
                      : "Or import a local WAV / MP3 audio file"}
                  </button>
                  {isTauriRuntime() && (
                    <button
                      type="button"
                      onClick={() => void openMicrophoneSettingsBridge()}
                      className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-teal-400 transition-colors"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {isZh ? "麦克风权限设置" : "Microphone Permissions"}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {step === 2 && capturedWav && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-article)] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--text-primary)]">
                    {isZh
                      ? "已完成静音裁剪与响度归一化（24kHz 单声道）"
                      : "Trimmed silence & normalized loudness (24kHz mono)"}
                  </span>
                  {capturedWav.durationSecs > 0 && (
                    <span className="font-mono text-[11px] text-teal-400">
                      {capturedWav.durationSecs}s
                    </span>
                  )}
                </div>
                <audio src={capturedWav.url} controls className="w-full h-9" />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-primary)]">
                  {isZh
                    ? "参考文本（需与上方录音内容一致，克隆更准）"
                    : "Reference transcript (must match the recording)"}
                </label>
                <textarea
                  rows={3}
                  value={refText}
                  onChange={(e) => setRefText(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-teal-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-primary)]">
                  {isZh ? "音色名称" : "Voice Name"}
                </label>
                <input
                  type="text"
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  placeholder={isZh ? "例如：我的声音 · 播客版" : "e.g. My Studio Voice"}
                  className="w-full rounded-xl border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-teal-500 focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-teal-500/30 bg-teal-500/5 p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                {isZh
                  ? "音色档案只保存标准化干声与参考文本，与具体模型解耦。内置 F5-TTS 当前仅支持中文与英文朗读；日/韩等其他语种段落可在编辑器里混排微软 Edge 音色。"
                  : "Your voice profile stores only the normalized reference sample + transcript. Built-in F5-TTS currently supports Chinese & English only; mix with Microsoft Edge voices for Japanese, Korean, or other languages."}
                {onOpenLocalSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenLocalSettings();
                    }}
                    className="ml-1.5 text-teal-400 underline"
                  >
                    {isZh ? "管理本地模型引擎 →" : "Manage local engine →"}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Saved Personal Voices Strip */}
          {localVoices.length > 0 && (
            <div
              className="border-t pt-3.5 space-y-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                {isZh
                  ? `已保存的个人音色 (${localVoices.length})`
                  : `Saved Personal Voices (${localVoices.length})`}
              </div>
              <div className="flex flex-wrap gap-2">
                {localVoices.map((v) => (
                  <div
                    key={v.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-ctrl)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectVoice?.(`${LOCAL_VOICE_PREFIX}${v.id}`);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 hover:text-teal-400 font-medium"
                      title={isZh ? "应用到当前文档" : "Use this voice"}
                    >
                      <Volume2 className="h-3 w-3 text-teal-400" />
                      <span>{v.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePlaySavedVoice(v)}
                      className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      title={isZh ? "试听干声" : "Play reference sample"}
                    >
                      {playingId === v.id ? (
                        <Square className="h-3 w-3 fill-current text-rose-500" />
                      ) : (
                        <Play className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSavedVoice(v.id)}
                      className="rounded p-0.5 text-[var(--text-muted)] hover:text-rose-400"
                      title={isZh ? "删除" : "Delete"}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="flex items-center justify-between border-t px-6 py-3.5"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-sidebar)",
          }}
        >
          <div>
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="rounded-lg border border-[var(--border-ctrl)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {isZh ? "上一步" : "Back"}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-ctrl)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {isZh ? "取消" : "Cancel"}
            </button>
            {step === 2 && (
              <button
                type="button"
                disabled={!refText.trim()}
                onClick={() => setStep(3)}
                className="rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50"
              >
                {isZh ? "下一步：命名并保存" : "Next: Name & Save"}
              </button>
            )}
            {step === 3 && (
              <button
                type="button"
                disabled={saving || !voiceName.trim()}
                onClick={() => void handleSaveProfile()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-50"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isZh ? "保存我的音色" : "Save My Voice"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
