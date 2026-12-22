import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  Loader2,
  Mic,
  Power,
  RefreshCw,
  Server,
  Trash2,
} from "lucide-react";
import type { LocaleCode } from "../i18n/locales";
import {
  clearLocalModelCacheBridge,
  detectLocalHardwareBridge,
  getLocalModelStorageStatsBridge,
  getLocalTtsStatusBridge,
  getLocalVoiceConfigBridge,
  installLocalModelBridge,
  listLocalModelsBridge,
  stopLocalTtsServerBridge,
  testLocalTtsEndpointBridge,
  uninstallLocalModelBridge,
  updateLocalVoiceConfigBridge,
} from "../lib/localVoiceBridge";
import { openLocalPathBridge } from "../lib/ttsBridge";
import type {
  LocalEngineStatus,
  LocalHardwareInfo,
  LocalInstallProgressPayload,
  LocalModelInfo,
  LocalModelStorageStats,
  LocalVoiceConfig,
} from "../lib/types";

interface LocalVoiceSettingsPanelProps {
  inTauri: boolean;
  locale: LocaleCode;
  isDark: boolean;
  onOpenRecordModal?: () => void;
}

export function LocalVoiceSettingsPanel({
  inTauri,
  locale,
  isDark,
  onOpenRecordModal,
}: LocalVoiceSettingsPanelProps) {
  const isZh = locale === "zh-CN";

  const [hardware, setHardware] = useState<LocalHardwareInfo | null>(null);
  const [config, setConfig] = useState<LocalVoiceConfig>({
    enabled: false,
    mode: "managed",
    activeModelId: "f5-tts-mlx",
    mirror: "huggingface",
    idleUnloadMinutes: 5,
    customEndpointUrl: "http://127.0.0.1:9880",
  });
  const [models, setModels] = useState<LocalModelInfo[]>([]);
  const [status, setStatus] = useState<LocalEngineStatus | null>(null);
  const [storageStats, setStorageStats] =
    useState<LocalModelStorageStats | null>(null);
  const [clearingStorage, setClearingStorage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [installProgress, setInstallProgress] =
    useState<LocalInstallProgressPayload | null>(null);
  const [busyModelId, setBusyModelId] = useState<string | null>(null);
  const [endpointTest, setEndpointTest] = useState<{
    state: "idle" | "testing" | "ok" | "error";
    message?: string;
  }>({ state: "idle" });
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    if (!inTauri) {
      setLoading(false);
      return;
    }
    try {
      const [hw, cfg, modelList, st, storage] = await Promise.all([
        detectLocalHardwareBridge(),
        getLocalVoiceConfigBridge(),
        listLocalModelsBridge(),
        getLocalTtsStatusBridge(),
        getLocalModelStorageStatsBridge(),
      ]);
      if (hw) setHardware(hw);
      if (cfg) setConfig(cfg);
      setModels(modelList);
      if (st) setStatus(st);
      if (storage) setStorageStats(storage);
    } catch (err) {
      setErrorBanner(String(err));
    } finally {
      setLoading(false);
    }
  }, [inTauri]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!inTauri) return;
    let unlisten: (() => void) | null = null;
    void listen<LocalInstallProgressPayload>(
      "local-tts-install-progress",
      (ev) => {
        setInstallProgress(ev.payload);
        if (ev.payload.done) {
          setBusyModelId(null);
          if (ev.payload.error) {
            setErrorBanner(ev.payload.error);
          }
          void refreshAll();
        }
      }
    ).then((fn) => {
      unlisten = fn;
    });
    return () => {
      if (unlisten) unlisten();
    };
  }, [inTauri, refreshAll]);

  const patchConfig = async (partial: Partial<LocalVoiceConfig>) => {
    const next = { ...config, ...partial };
    setConfig(next);
    if (!inTauri) return;
    try {
      const saved = await updateLocalVoiceConfigBridge(next);
      setConfig(saved);
      const [modelList, st] = await Promise.all([
        listLocalModelsBridge(),
        getLocalTtsStatusBridge(),
      ]);
      setModels(modelList);
      if (st) setStatus(st);
    } catch (err) {
      setErrorBanner(String(err));
    }
  };

  const handleInstallModel = async (modelId: string) => {
    setErrorBanner(null);
    setBusyModelId(modelId);
    setInstallProgress({
      modelId,
      percent: 5,
      stage: "init",
      message: isZh ? "正在准备本地推理环境..." : "Preparing local runtime...",
      done: false,
    });
    try {
      await installLocalModelBridge(modelId);
      await refreshAll();
    } catch (err) {
      setErrorBanner(String(err));
      setBusyModelId(null);
    }
  };

  const handleUninstallModel = async (modelId: string) => {
    setErrorBanner(null);
    setBusyModelId(modelId);
    try {
      await uninstallLocalModelBridge(modelId);
      await refreshAll();
    } catch (err) {
      setErrorBanner(String(err));
    } finally {
      setBusyModelId(null);
    }
  };

  const handleTestEndpoint = async () => {
    setEndpointTest({ state: "testing" });
    try {
      const resp = await testLocalTtsEndpointBridge(config.customEndpointUrl);
      setEndpointTest({
        state: "ok",
        message: resp.slice(0, 120) || (isZh ? "连接成功" : "Connected"),
      });
    } catch (err) {
      setEndpointTest({
        state: "error",
        message: String(err),
      });
    }
  };

  const handleStopServer = async () => {
    await stopLocalTtsServerBridge();
    await refreshAll();
  };

  const handleClearModelStorage = async () => {
    setClearingStorage(true);
    setErrorBanner(null);
    try {
      await clearLocalModelCacheBridge(true);
      await refreshAll();
    } catch (err) {
      setErrorBanner(String(err));
    } finally {
      setClearingStorage(false);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes <= 0) return "0 MB";
    if (bytes >= 1024 * 1024 * 1024) {
      return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const statusBadge = (() => {
    const s = status?.state ?? "disabled";
    if (s === "running") {
      return {
        dot: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]",
        label: isZh ? "引擎运行中" : "Running",
      };
    }
    if (s === "installing") {
      return {
        dot: "bg-amber-400 animate-pulse",
        label: isZh ? "正在下载安装" : "Installing",
      };
    }
    if (s === "idle") {
      return {
        dot: "bg-teal-400",
        label: isZh ? "引擎空闲休眠" : "Idle (Standby)",
      };
    }
    if (s === "error") {
      return {
        dot: "bg-rose-400",
        label: isZh ? "异常" : "Error",
      };
    }
    return {
      dot: "bg-zinc-500",
      label: isZh ? "未启用" : "Disabled",
    };
  })();

  const cardSurfaceCls = isDark
    ? "rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-article)]/80"
    : "rounded-xl border border-slate-200/90 bg-slate-50/75";

  const tealActionBtnCls = isDark
    ? "inline-flex items-center gap-1.5 rounded-lg border border-teal-500/35 bg-teal-500/15 px-3 py-1.5 text-xs font-medium text-teal-300 transition hover:bg-teal-500/25 disabled:opacity-50"
    : "inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-teal-500 disabled:opacity-50";

  const subtleBtnCls = isDark
    ? "inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-teal-500/40 hover:text-[var(--text-primary)]"
    : "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-teal-500/50 hover:text-slate-900";

  const tagPillCls = isDark
    ? "rounded-md border border-[var(--border-subtle)] bg-[var(--bg-ctrl)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
    : "rounded-md border border-slate-200/80 bg-white px-2 py-0.5 text-[10px] text-slate-600";

  if (!inTauri) {
    return (
      <div className={`${cardSurfaceCls} p-4 text-xs text-[var(--text-muted)]`}>
        {isZh
          ? "本地声音克隆引擎仅在桌面客户端中可用。"
          : "Local voice cloning engine is only available in the desktop app."}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Intro & Quick Record CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {isZh
            ? "按需下载本地零样本声音克隆引擎，离线复刻个人音色，不增加主程序体积。"
            : "Download a local zero-shot voice cloning runtime on demand to clone your own voice offline without bloating the installer."}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {(storageStats?.modelsDir || hardware?.dataDir) && (
            <button
              type="button"
              onClick={() =>
                void openLocalPathBridge(
                  storageStats?.modelsDir || hardware?.dataDir || ""
                )
              }
              className={subtleBtnCls}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {isZh ? "打开模型目录" : "Open Models Folder"}
            </button>
          )}
          {storageStats && storageStats.totalBytes > 0 && (
            <button
              type="button"
              disabled={clearingStorage}
              onClick={() => void handleClearModelStorage()}
              className={subtleBtnCls}
              title={
                isZh
                  ? "清空已下载的模型权重与独立运行环境"
                  : "Clear downloaded model weights and runtimes"
              }
            >
              {clearingStorage ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              {isZh
                ? `清空模型 (${formatBytes(storageStats.totalBytes)})`
                : `Clear Models (${formatBytes(storageStats.totalBytes)})`}
            </button>
          )}
          {onOpenRecordModal && (
            <button
              type="button"
              onClick={onOpenRecordModal}
              className={tealActionBtnCls}
            >
              <Mic className="h-3.5 w-3.5" />
              {isZh ? "录制我的音色" : "Record My Voice"}
            </button>
          )}
        </div>
      </div>

      {errorBanner && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-400">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="flex-1 break-all">{errorBanner}</div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-[11px] opacity-80 hover:opacity-100"
          >
            {isZh ? "关闭" : "Dismiss"}
          </button>
        </div>
      )}

      {/* Hardware & Runtime Status Bar */}
      <div className={`${cardSurfaceCls} p-4 space-y-3.5`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-ctrl)]">
              <Cpu className="h-4 w-4 text-teal-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                <span>
                  {loading
                    ? isZh
                      ? "正在检测硬件..."
                      : "Detecting hardware..."
                    : hardware
                      ? `${hardware.cpuBrand} · ${hardware.totalMemoryGb} GB ${isZh ? "统一内存" : "RAM"}`
                      : "Desktop"}
                </span>
                {hardware && (
                  <span className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                    {hardware.acceleratorLabel}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  uv:{" "}
                  <span className={hardware?.hasUv ? "text-emerald-400" : "text-amber-400"}>
                    {hardware?.hasUv
                      ? isZh
                        ? "已就绪"
                        : "Ready"
                      : isZh
                        ? "未安装"
                        : "Not found"}
                  </span>
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  ffmpeg:{" "}
                  <span className={hardware?.hasFfmpeg ? "text-emerald-400" : "text-amber-400"}>
                    {hardware?.hasFfmpeg
                      ? isZh
                        ? "已就绪"
                        : "Ready"
                      : isZh
                        ? "未安装"
                        : "Not found"}
                  </span>
                </span>
                {hardware?.dataDir && (
                  <>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => void openLocalPathBridge(hardware.dataDir)}
                      className="inline-flex items-center gap-1 text-teal-400 transition hover:underline"
                    >
                      <FolderOpen className="h-3 w-3" />
                      {isZh ? "打开模型目录" : "Open Models Dir"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-ctrl)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
              <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} />
              {statusBadge.label}
            </span>
            {status?.state === "running" && (
              <button
                type="button"
                onClick={() => void handleStopServer()}
                title={isZh ? "立即释放模型内存" : "Stop server & free RAM"}
                className={subtleBtnCls}
              >
                <Power className="h-3 w-3" />
                {isZh ? "释放内存" : "Unload"}
              </button>
            )}
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-ctrl)] p-1.5 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
              title={isZh ? "刷新状态" : "Refresh"}
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Sleek Toggle & Mirror Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3 text-xs">
          <button
            type="button"
            onClick={() => void patchConfig({ enabled: !config.enabled })}
            className="inline-flex items-center gap-2 text-left"
          >
            <span
              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                config.enabled ? "bg-teal-500" : "bg-zinc-600/60"
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                  config.enabled ? "translate-x-3.5" : "translate-x-0.5"
                }`}
              />
            </span>
            <span className="font-medium text-[var(--text-primary)]">
              {isZh ? "启用本地声音克隆引擎" : "Enable Local Voice Cloning"}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-3.5">
            <button
              type="button"
              onClick={() =>
                void patchConfig({
                  idleUnloadMinutes: config.idleUnloadMinutes > 0 ? 0 : 5,
                })
              }
              className="inline-flex items-center gap-2 text-[11px] text-[var(--text-secondary)]"
            >
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  config.idleUnloadMinutes > 0 ? "bg-teal-500" : "bg-zinc-600/60"
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                    config.idleUnloadMinutes > 0 ? "translate-x-3.5" : "translate-x-0.5"
                  }`}
                />
              </span>
              <span>
                {isZh ? "5分钟无操作自动释放内存" : "Auto-unload after 5m idle"}
              </span>
            </button>

            <div className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
              <span>{isZh ? "下载源" : "Source"}</span>
              <select
                value={config.mirror}
                onChange={(e) => void patchConfig({ mirror: e.target.value })}
                className="rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] outline-none focus:border-teal-500/60"
              >
                <option value="huggingface">
                  {isZh ? "HuggingFace（官方源）" : "HuggingFace (Official)"}
                </option>
                <option value="hf-mirror">
                  {isZh ? "HF-Mirror（镜像加速）" : "HF-Mirror (Mirror)"}
                </option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Downloadable Model Cards */}
      <div className="space-y-2.5">
        <div className="text-xs font-semibold text-[var(--text-primary)]">
          {isZh ? "可下载的本地模型" : "Available Local Models"}
        </div>

        {models.map((m) => {
          const isInstallingThis =
            busyModelId === m.id || status?.installingModelId === m.id;
          const pct =
            installProgress?.modelId === m.id
              ? installProgress.percent
              : (status?.installProgress ?? 15);
          const msg =
            installProgress?.modelId === m.id
              ? installProgress.message
              : (status?.installMessage ?? "");
          const isActiveInstalled =
            m.installed && m.active && config.mode === "managed";

          return (
            <div
              key={m.id}
              className={`rounded-xl border p-4 transition-colors ${
                isActiveInstalled
                  ? "border-teal-500/50 bg-teal-500/[0.06]"
                  : isDark
                    ? "border-[var(--border-subtle)] bg-[var(--bg-article)]/75 hover:border-[var(--border-ctrl)]"
                    : "border-slate-200/90 bg-slate-50/75 hover:border-slate-300"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-[220px] flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {m.name}
                    </span>
                    {m.recommended && (
                      <span className="rounded-md border border-teal-500/25 bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-medium text-teal-400">
                        {isZh ? "推荐" : "Recommended"}
                      </span>
                    )}
                    <span className={tagPillCls}>{m.sizeLabel}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {isZh ? m.descriptionZh : m.descriptionEn}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {(isZh ? m.tagsZh : m.tagsEn).map((tag) => (
                      <span key={tag} className={tagPillCls}>
                        {tag}
                      </span>
                    ))}
                    <span className="ml-1 text-[10px] text-[var(--text-muted)]">
                      {isZh ? m.platformNoteZh : m.platformNoteEn}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {isInstallingThis ? (
                    <div className="w-44 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] text-teal-400">
                        <span className="inline-flex items-center gap-1">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          {isZh ? "下载中" : "Installing"}
                        </span>
                        <span className="font-mono">{pct}%</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-ctrl)]">
                        <div
                          className="h-full rounded-full bg-teal-400 transition-all duration-300"
                          style={{ width: `${Math.max(8, pct)}%` }}
                        />
                      </div>
                      {msg && (
                        <div className="truncate text-[10px] text-[var(--text-muted)]">
                          {msg}
                        </div>
                      )}
                    </div>
                  ) : m.installed ? (
                    <>
                      {isActiveInstalled ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/35 bg-teal-500/15 px-2.5 py-1.5 text-[11px] font-medium text-teal-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isZh ? "已安装 · 当前默认" : "Installed · Active"}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void patchConfig({
                              enabled: true,
                              mode: "managed",
                              activeModelId: m.id,
                            })
                          }
                          className={subtleBtnCls}
                        >
                          {isZh ? "设为默认" : "Set Default"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleUninstallModel(m.id)}
                        title={isZh ? "卸载并释放空间" : "Uninstall"}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-ctrl)] p-1.5 text-[var(--text-muted)] transition hover:border-rose-500/40 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : m.managedInstallable ? (
                    <button
                      type="button"
                      disabled={busyModelId !== null}
                      onClick={() => void handleInstallModel(m.id)}
                      className={tealActionBtnCls}
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isZh ? "一键下载" : "Download"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void patchConfig({ enabled: true, mode: "custom" })
                      }
                      className={subtleBtnCls}
                    >
                      {config.mode === "custom"
                        ? isZh
                          ? "已选自定义地址"
                          : "Using Custom URL"
                        : isZh
                          ? "切换自定义服务"
                          : "Use Custom HTTP"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Custom Local HTTP Service (Advanced) */}
      <div className={`${cardSurfaceCls} p-4 space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
            <Server className="h-3.5 w-3.5 text-teal-400" />
            <span>
              {isZh
                ? "自定义本地服务（高阶）"
                : "Custom Local HTTP Endpoint (Advanced)"}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              void patchConfig({
                enabled: config.mode !== "custom" ? true : config.enabled,
                mode: config.mode === "custom" ? "managed" : "custom",
              })
            }
            className="inline-flex items-center gap-2 text-[11px] text-[var(--text-secondary)]"
          >
            <span
              className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                config.mode === "custom" ? "bg-teal-500" : "bg-zinc-600/60"
              }`}
            >
              <span
                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                  config.mode === "custom" ? "translate-x-3.5" : "translate-x-0.5"
                }`}
              />
            </span>
            <span>{isZh ? "优先使用此地址" : "Use this endpoint"}</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={config.customEndpointUrl}
            onChange={(e) =>
              setConfig((prev) => ({
                ...prev,
                customEndpointUrl: e.target.value,
              }))
            }
            onBlur={() =>
              void patchConfig({ customEndpointUrl: config.customEndpointUrl })
            }
            placeholder="http://127.0.0.1:9880"
            className="flex-1 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-teal-500/60"
          />
          <button
            type="button"
            disabled={endpointTest.state === "testing"}
            onClick={() => void handleTestEndpoint()}
            className={subtleBtnCls}
          >
            {endpointTest.state === "testing" && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            )}
            {isZh ? "测试连接" : "Test"}
          </button>
        </div>

        {endpointTest.state === "ok" && (
          <div className="text-[11px] text-emerald-400">
            ✓ {endpointTest.message}
          </div>
        )}
        {endpointTest.state === "error" && (
          <div className="break-all text-[11px] text-rose-400">
            ✗ {endpointTest.message}
          </div>
        )}
      </div>
    </div>
  );
}
