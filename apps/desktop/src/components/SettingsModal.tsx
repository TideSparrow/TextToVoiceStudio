import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Coffee,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Globe,
  Info,
  Loader2,
  MessageSquareQuote,
  Palette,
  Plug,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Terminal,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import {
  LOCALE_OPTIONS,
  type LocaleCode,
  type TranslationDict,
} from "../i18n/locales";
import { THEME_OPTIONS, type ThemeId } from "../lib/theme";
import {
  getThemeLabel,
  ThemeMiniPreview,
  THEME_VISUALS,
} from "./ThemePicker";
import {
  BUY_ME_A_COFFEE_URL,
  getMcpServerInfoBridge,
  installMcpClientBridge,
  openExternalUrl,
  openLocalPathBridge,
  pickDirectoryBridge,
  pickFileBridge,
  REPO_URL,
  testMcpServerBridge,
  uninstallMcpClientBridge,
  type McpClientStatus,
  type McpServerInfo,
  type McpTestResult,
  type UpdateInfo,
  type UpdateInstallProgress,
} from "../lib/ttsBridge";

export type SettingsSection = "general" | "appearance" | "mcp" | "about";

interface SettingsModalProps {
  open: boolean;
  initialSection?: SettingsSection;
  onClose: () => void;
  isDark: boolean;
  t: TranslationDict;
  locale: LocaleCode;
  onChangeLocale: (next: LocaleCode) => void;
  theme: ThemeId;
  onChangeTheme: (next: ThemeId) => void;
  defaultExportDir: string;
  onChangeDefaultExportDir: (next: string) => void;
  customMcpBinaryPath: string;
  onChangeCustomMcpBinaryPath: (next: string) => void;
  appVersion: string;
  updateInfo: UpdateInfo | null;
  checkingUpdate: boolean;
  installingUpdate: boolean;
  updateProgress: UpdateInstallProgress | null;
  updateError: string | null;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  controlCls: string;
}

type ConfigTab = "json" | "cli";

export function SettingsModal({
  open,
  initialSection = "general",
  onClose,
  isDark,
  t,
  locale,
  onChangeLocale,
  theme,
  onChangeTheme,
  defaultExportDir,
  onChangeDefaultExportDir,
  customMcpBinaryPath,
  onChangeCustomMcpBinaryPath,
  appVersion,
  updateInfo,
  checkingUpdate,
  installingUpdate,
  updateProgress,
  updateError,
  onCheckUpdate,
  onInstallUpdate,
  controlCls,
}: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [mcpInfo, setMcpInfo] = useState<McpServerInfo | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<McpTestResult | null>(null);
  const [busyClientId, setBusyClientId] = useState<string | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [justConnectedId, setJustConnectedId] = useState<string | null>(null);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [configTab, setConfigTab] = useState<ConfigTab>("json");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function refreshMcpInfo() {
    setLoadingInfo(true);
    setClientError(null);
    try {
      const info = await getMcpServerInfoBridge();
      setMcpInfo(info);
    } catch (err) {
      setClientError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingInfo(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    setSection(initialSection);
    void refreshMcpInfo();
  }, [open, initialSection]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const effectiveBinaryPath =
    customMcpBinaryPath.trim() ||
    mcpInfo?.binaryPath ||
    "/path/to/edge-tts-studio/target/release/edge-tts-mcp";

  const isMcpReady =
    Boolean(customMcpBinaryPath.trim()) || Boolean(mcpInfo?.binaryExists);

  const jsonConfigSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            "edge-tts-studio": {
              command: effectiveBinaryPath,
              args: [],
            },
          },
        },
        null,
        2
      ),
    [effectiveBinaryPath]
  );

  const cliConfigSnippet = useMemo(() => {
    const escaped = effectiveBinaryPath.includes(" ")
      ? `"${effectiveBinaryPath}"`
      : effectiveBinaryPath;
    return `claude mcp add edge-tts-studio -- ${escaped}`;
  }, [effectiveBinaryPath]);

  const activeSnippet =
    configTab === "json" ? jsonConfigSnippet : cliConfigSnippet;

  const localizedTools = useMemo(
    () => [
      { name: "list_voices", desc: t.mcpToolListVoices },
      { name: "synthesize_speech", desc: t.mcpToolSynthesizeSpeech },
      { name: "synthesize_markdown", desc: t.mcpToolSynthesizeMarkdown },
      { name: "parse_markdown_script", desc: t.mcpToolParseMarkdown },
    ],
    [t]
  );

  if (!open) return null;

  async function copyText(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((cur) => (cur === key ? null : cur));
    }, 1800);
  }

  async function handleChooseExportDir() {
    const picked = await pickDirectoryBridge(
      t.defaultExportDirLabel,
      defaultExportDir || undefined
    );
    if (picked) {
      onChangeDefaultExportDir(picked);
    }
  }

  async function handleChooseMcpBinary() {
    const picked = await pickFileBridge(
      t.mcpBinaryPathLabel,
      effectiveBinaryPath
    );
    if (picked) {
      onChangeCustomMcpBinaryPath(picked);
      setTestResult(null);
    }
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testMcpServerBridge(effectiveBinaryPath);
      setTestResult(res);
      if (res.ok && mcpInfo && !mcpInfo.binaryExists) {
        setMcpInfo({ ...mcpInfo, binaryExists: true });
      }
    } catch (err) {
      setTestResult({
        ok: false,
        toolCount: 0,
        latencyMs: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setTesting(false);
    }
  }

  function updateClientInState(updated: McpClientStatus) {
    setMcpInfo((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clients: prev.clients.map((c) => (c.id === updated.id ? updated : c)),
      };
    });
  }

  async function handleConnectClient(clientId: string) {
    setBusyClientId(clientId);
    setClientError(null);
    try {
      const updated = await installMcpClientBridge(
        clientId,
        effectiveBinaryPath
      );
      updateClientInState(updated);
      setJustConnectedId(clientId);
    } catch (err) {
      setClientError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyClientId(null);
    }
  }

  async function handleDisconnectClient(clientId: string) {
    setBusyClientId(clientId);
    setClientError(null);
    try {
      const updated = await uninstallMcpClientBridge(clientId);
      updateClientInState(updated);
      if (justConnectedId === clientId) setJustConnectedId(null);
    } catch (err) {
      setClientError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyClientId(null);
    }
  }

  const dividerCls = isDark ? "border-slate-800/80" : "border-slate-200";
  const subCardCls = `rounded-xl border p-3.5 transition ${
    isDark
      ? "border-slate-800/80 bg-[#0F1824]/75"
      : "border-slate-200/90 bg-slate-50/80"
  }`;

  const navItems: {
    id: SettingsSection;
    label: string;
    icon: typeof SlidersHorizontal;
  }[] = [
    { id: "general", label: t.settingsNavGeneral, icon: SlidersHorizontal },
    { id: "appearance", label: t.appearanceLabel, icon: Palette },
    { id: "mcp", label: t.settingsNavMcp, icon: Plug },
    { id: "about", label: t.settingsNavAbout, icon: Info },
  ];

  const activeTitle =
    section === "general"
      ? t.pathsSectionTitle
      : section === "appearance"
        ? t.appearanceLabel
        : section === "mcp"
          ? t.mcpSectionTitle
          : t.aboutSectionTitle;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.navSettings}
        className="flex h-[min(640px,84vh)] w-full max-w-4xl overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-panel)",
          borderColor: "var(--border-ctrl)",
          color: "var(--text-primary)",
        }}
      >
        {/* Left Settings Sidebar */}
        <aside
          className="flex w-52 shrink-0 flex-col border-r"
          style={{
            backgroundColor: "var(--bg-sidebar)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between px-4 pb-3 pt-4">
            <span className="text-xs font-semibold tracking-tight">
              {t.navSettings}
            </span>
            <kbd
              className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                isDark
                  ? "border-slate-800 bg-slate-900 text-slate-500"
                  : "border-slate-200 bg-white text-slate-400"
              }`}
            >
              ⌘,
            </kbd>
          </div>

          <nav className="flex-1 space-y-1 px-2.5 py-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition hover:bg-[var(--bg-hover)]"
                  style={{
                    backgroundColor: active
                      ? "var(--nav-active-bg)"
                      : undefined,
                    color: active
                      ? "var(--nav-active-text)"
                      : "var(--text-secondary)",
                  }}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {item.id === "mcp" && !loadingInfo && mcpInfo && (
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        isMcpReady ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                    />
                  )}
                  {item.id === "about" && updateInfo && (
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400" />
                  )}
                </button>
              );
            })}
          </nav>

          <div
            className={`border-t px-4 py-3 text-[11px] text-slate-500 ${dividerCls}`}
          >
            <div className="truncate font-medium">Text to Voice Studio</div>
            <div className="mt-0.5 font-mono text-[10px] opacity-75">
              v{appVersion}
            </div>
          </div>
        </aside>

        {/* Right Content Pane */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Modal Content Header */}
          <div
            className={`flex items-center justify-between border-b px-6 py-4 ${dividerCls}`}
          >
            <h2 className="text-sm font-semibold tracking-tight">
              {activeTitle}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className={`flex h-7 w-7 items-center justify-center rounded-lg transition ${
                isDark
                  ? "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {/* TAB 1: GENERAL & PATHS */}
            {section === "general" && (
              <div className="space-y-6">
                {/* Language & Theme */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Globe className="h-3.5 w-3.5" />
                      <span>{t.languageLabel}</span>
                    </label>
                    <select
                      value={locale}
                      onChange={(e) =>
                        onChangeLocale(e.target.value as LocaleCode)
                      }
                      className={`w-full ${controlCls}`}
                    >
                      {LOCALE_OPTIONS.map((opt) => (
                        <option
                          key={opt.code}
                          value={opt.code}
                          className={isDark ? "bg-[#0F1924] text-slate-100" : ""}
                        >
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[var(--text-muted)]">
                      {t.appearanceLabel}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      {THEME_OPTIONS.map((opt) => {
                        const active = theme === opt.id;
                        const label =
                          opt.id === "monochrome"
                            ? t.themeMonochrome
                            : opt.id === "appleblue"
                              ? t.themeAppleBlue
                              : opt.id === "amberstudio"
                                ? t.themeAmberStudio
                                : t.themePaperLight;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangeTheme(opt.id)}
                            className="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium transition"
                            style={{
                              backgroundColor: active
                                ? "var(--nav-active-bg)"
                                : "var(--bg-ctrl)",
                              borderColor: active
                                ? "var(--accent-dot)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--nav-active-text)"
                                : "var(--text-secondary)",
                            }}
                          >
                            <span
                              className="h-3 w-3 shrink-0 rounded-full"
                              style={{
                                backgroundColor: opt.swatchBg,
                                border: `2px solid ${opt.swatchAccent}`,
                              }}
                            />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Default Export Folder */}
                <div className={`border-t pt-5 ${dividerCls}`}>
                  <label className="mb-2 block text-xs font-medium text-slate-500">
                    {t.defaultExportDirLabel}
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className={`min-w-[200px] flex-1 truncate rounded-lg border px-3 py-1.5 font-mono text-xs ${
                        defaultExportDir
                          ? isDark
                            ? "border-slate-800 bg-[#05090E] text-slate-200"
                            : "border-slate-200 bg-slate-50 text-slate-700"
                          : isDark
                            ? "border-slate-800/80 bg-[#05090E]/60 text-slate-500 italic"
                            : "border-slate-200 bg-slate-50/70 text-slate-400 italic"
                      }`}
                      title={defaultExportDir || t.defaultExportDirEmpty}
                    >
                      {defaultExportDir || t.defaultExportDirEmpty}
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleChooseExportDir()}
                      className={`inline-flex items-center gap-1.5 font-medium ${controlCls}`}
                    >
                      <FolderOpen className="h-3.5 w-3.5 text-teal-400" />
                      <span>{t.chooseFolderBtn}</span>
                    </button>

                    {defaultExportDir && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void openLocalPathBridge(defaultExportDir)
                          }
                          className={`inline-flex items-center gap-1 font-medium ${controlCls}`}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>{t.openFolderBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeDefaultExportDir("")}
                          title={t.resetBtn}
                          className={`inline-flex items-center gap-1 font-medium ${controlCls}`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: AI AGENT (MCP) */}
            {section === "appearance" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {THEME_OPTIONS.map((opt) => {
                    const active = theme === opt.id;
                    const vis = THEME_VISUALS[opt.id];
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeTheme(opt.id)}
                        className="group flex flex-col gap-2.5 rounded-xl border p-3 text-left transition"
                        style={{
                          backgroundColor: active
                            ? "var(--nav-active-bg)"
                            : "var(--bg-ctrl)",
                          borderColor: active
                            ? "var(--accent-dot)"
                            : "var(--border-subtle)",
                        }}
                      >
                        <ThemeMiniPreview themeId={opt.id} />
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div
                              className="truncate text-xs font-semibold"
                              style={{
                                color: active
                                  ? "var(--nav-active-text)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {getThemeLabel(opt.id, t)}
                            </div>
                            <div className="truncate text-[11px] text-[var(--text-muted)]">
                              {vis.refTag}
                            </div>
                          </div>
                          {active && (
                            <span
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                              style={{
                                backgroundColor: "var(--cta-bg)",
                                color: "var(--cta-text)",
                              }}
                            >
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {section === "mcp" && (
              <div className="space-y-5">
                {/* Status Strip */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {!loadingInfo && (
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            isMcpReady
                              ? isDark
                                ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30"
                                : "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                              : isDark
                                ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30"
                                : "bg-amber-50 text-amber-700 ring-1 ring-amber-200"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isMcpReady ? "bg-emerald-400" : "bg-amber-400"
                            }`}
                          />
                          {isMcpReady ? t.mcpStatusReady : t.mcpStatusMissing}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-500">
                      {t.mcpSectionDesc}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void refreshMcpInfo()}
                      disabled={loadingInfo}
                      title="Refresh"
                      className={`inline-flex h-8 w-8 items-center justify-center ${controlCls} !px-0`}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${loadingInfo ? "animate-spin" : ""}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTestConnection()}
                      disabled={testing || !isMcpReady}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition disabled:opacity-45 ${
                        isDark
                          ? "bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/40 hover:bg-teal-500/30"
                          : "bg-teal-700 text-white hover:bg-teal-800"
                      }`}
                    >
                      {testing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Terminal className="h-3.5 w-3.5" />
                      )}
                      <span>{testing ? t.mcpTesting : t.mcpTestButton}</span>
                    </button>
                  </div>
                </div>

                {!loadingInfo && !isMcpReady && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                      isDark
                        ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {t.mcpBuildHint}
                  </div>
                )}

                {testResult && (
                  <div
                    className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${
                      testResult.ok
                        ? isDark
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                          : "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : isDark
                          ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                          : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {testResult.ok ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold">
                        {testResult.ok ? t.mcpTestSuccess : t.mcpTestFailed}
                      </span>
                      {testResult.ok ? (
                        <span className="ml-2 font-mono text-[11px] opacity-80">
                          {testResult.toolCount} tools · {testResult.latencyMs}ms
                        </span>
                      ) : (
                        testResult.error && (
                          <div className="mt-0.5 font-mono text-[11px] opacity-85">
                            {testResult.error}
                          </div>
                        )
                      )}
                    </div>
                  </div>
                )}

                {/* Step 1: One-Click Connect */}
                <div className={`space-y-3 border-t pt-4 ${dividerCls}`}>
                  <div>
                    <h3 className="text-xs font-semibold tracking-tight">
                      {t.mcpConnectTitle}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t.mcpConnectDesc}
                    </p>
                  </div>

                  {clientError && (
                    <div
                      className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs ${
                        isDark
                          ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                          : "border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{clientError}</span>
                    </div>
                  )}

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {(mcpInfo?.clients ?? []).map((client) => {
                      const isBusy = busyClientId === client.id;
                      const needsPathUpdate =
                        client.configured &&
                        isMcpReady &&
                        client.configuredCommand !== effectiveBinaryPath;

                      return (
                        <div
                          key={client.id}
                          className={`${subCardCls} flex items-center justify-between gap-2.5`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-semibold">
                                {client.name}
                              </span>
                              {client.configured ? (
                                <span
                                  className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                                    isDark
                                      ? "bg-emerald-500/15 text-emerald-300"
                                      : "bg-emerald-50 text-emerald-700"
                                  }`}
                                >
                                  <Check className="h-2.5 w-2.5" />
                                  {t.mcpConnected}
                                </span>
                              ) : client.detected ? (
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                                    isDark
                                      ? "bg-slate-800 text-slate-400"
                                      : "bg-slate-200/70 text-slate-600"
                                  }`}
                                >
                                  {t.mcpDetectedBadge}
                                </span>
                              ) : null}
                            </div>
                            <div
                              className="mt-0.5 truncate font-mono text-[10px] text-slate-500"
                              title={client.configPath}
                            >
                              {client.configPath.replace(/^\/Users\/[^/]+/, "~")}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {(!client.configured || needsPathUpdate) && (
                              <button
                                type="button"
                                disabled={isBusy || !isMcpReady}
                                onClick={() => void handleConnectClient(client.id)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition disabled:opacity-45 ${
                                  isDark
                                    ? "bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/35 hover:bg-teal-500/30"
                                    : "bg-slate-900 text-white hover:bg-slate-800"
                                }`}
                              >
                                {isBusy && (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                )}
                                <span>
                                  {needsPathUpdate
                                    ? t.mcpUpdatePath
                                    : t.mcpConnectBtn}
                                </span>
                              </button>
                            )}

                            {client.configured && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleDisconnectClient(client.id)
                                }
                                title={t.mcpRemoveBtn}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition disabled:opacity-45 ${
                                  isDark
                                    ? "border-slate-700/80 text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                                    : "border-slate-200 text-slate-500 hover:border-rose-300 hover:text-rose-600"
                                }`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <p
                    className={`text-[11px] ${
                      justConnectedId
                        ? isDark
                          ? "text-teal-300"
                          : "text-teal-700"
                        : "text-slate-500"
                    }`}
                  >
                    {t.mcpRestartHint}
                  </p>
                </div>

                {/* Step 2: Example Prompts */}
                <div className={`space-y-2.5 border-t pt-4 ${dividerCls}`}>
                  <div className="flex items-center gap-2">
                    <MessageSquareQuote className="h-3.5 w-3.5 text-teal-400" />
                    <h3 className="text-xs font-semibold tracking-tight">
                      {t.mcpExamplesTitle}
                    </h3>
                  </div>

                  <div className="space-y-2">
                    {[
                      { key: "ex1", text: t.mcpExample1 },
                      { key: "ex2", text: t.mcpExample2 },
                    ].map((item) => (
                      <div
                        key={item.key}
                        className={`${subCardCls} flex items-center justify-between gap-3`}
                      >
                        <p
                          className={`text-xs leading-5 ${
                            isDark ? "text-slate-200" : "text-slate-700"
                          }`}
                        >
                          “{item.text}”
                        </p>
                        <button
                          type="button"
                          onClick={() => void copyText(item.key, item.text)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                            isDark
                              ? "border-slate-700/80 text-slate-300 hover:border-teal-400/50 hover:text-teal-200"
                              : "border-slate-200 bg-white text-slate-600 hover:border-teal-600 hover:text-teal-700"
                          }`}
                        >
                          {copiedKey === item.key ? (
                            <Check className="h-3 w-3 text-teal-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {copiedKey === item.key ? t.mcpCopied : "Copy"}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Localized Capabilities */}
                <div className={`space-y-2.5 border-t pt-4 ${dividerCls}`}>
                  <div className="flex items-center gap-2">
                    <Wrench className="h-3.5 w-3.5 text-teal-400" />
                    <h3 className="text-xs font-semibold tracking-tight">
                      {t.mcpToolsTitle}
                    </h3>
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {localizedTools.map((tool) => (
                      <div key={tool.name} className={subCardCls}>
                        <div
                          className={`font-mono text-xs font-semibold ${
                            isDark ? "text-teal-300" : "text-teal-700"
                          }`}
                        >
                          {tool.name}
                        </div>
                        <p className="mt-1 text-[11px] leading-4 text-slate-500">
                          {tool.desc}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Collapsible Manual Config & Custom Binary Path */}
                <div className={`border-t pt-4 ${dividerCls}`}>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((v) => !v)}
                    className="flex w-full items-center justify-between text-left"
                  >
                    <span className="text-xs font-semibold text-slate-400">
                      {t.mcpManualToggle}
                    </span>
                    {showAdvanced ? (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-500" />
                    )}
                  </button>

                  {showAdvanced && (
                    <div className="mt-4 space-y-4">
                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-[11px] font-medium text-slate-500">
                            {t.mcpBinaryPathLabel}
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              void copyText("path", effectiveBinaryPath)
                            }
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                              isDark
                                ? "text-slate-400 hover:bg-slate-800 hover:text-teal-300"
                                : "text-slate-600 hover:bg-slate-100 hover:text-teal-700"
                            }`}
                          >
                            {copiedKey === "path" ? (
                              <Check className="h-3 w-3 text-teal-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>
                              {copiedKey === "path"
                                ? t.mcpCopied
                                : t.mcpCopyPath}
                            </span>
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div
                            className={`min-w-[180px] flex-1 truncate rounded-lg border px-3 py-1.5 font-mono text-[11px] ${
                              isDark
                                ? "border-slate-800 bg-[#05090E] text-slate-300"
                                : "border-slate-200 bg-slate-50 text-slate-700"
                            }`}
                            title={effectiveBinaryPath}
                          >
                            {effectiveBinaryPath}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleChooseMcpBinary()}
                            className={`inline-flex items-center gap-1.5 font-medium ${controlCls}`}
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            <span>{t.chooseBinaryBtn}</span>
                          </button>
                          {customMcpBinaryPath && (
                            <button
                              type="button"
                              onClick={() => {
                                onChangeCustomMcpBinaryPath("");
                                setTestResult(null);
                              }}
                              title={t.resetBtn}
                              className={`inline-flex items-center gap-1 font-medium ${controlCls}`}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div
                            className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
                              isDark
                                ? "border-slate-800 bg-slate-900"
                                : "border-slate-200 bg-slate-100"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setConfigTab("json")}
                              className={`rounded-md px-3 py-1 font-medium transition ${
                                configTab === "json"
                                  ? isDark
                                    ? "bg-teal-500/20 text-teal-200"
                                    : "bg-white text-slate-900 shadow-xs"
                                  : "text-slate-500"
                              }`}
                            >
                              {t.mcpTabJson}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfigTab("cli")}
                              className={`rounded-md px-3 py-1 font-medium transition ${
                                configTab === "cli"
                                  ? isDark
                                    ? "bg-teal-500/20 text-teal-200"
                                    : "bg-white text-slate-900 shadow-xs"
                                  : "text-slate-500"
                              }`}
                            >
                              {t.mcpTabCli}
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              void copyText("config", activeSnippet)
                            }
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                              isDark
                                ? "bg-slate-100 text-slate-950 hover:bg-white"
                                : "bg-slate-900 text-white hover:bg-slate-800"
                            }`}
                          >
                            {copiedKey === "config" ? (
                              <Check className="h-3.5 w-3.5 text-teal-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {copiedKey === "config"
                                ? t.mcpCopied
                                : t.mcpCopyConfig}
                            </span>
                          </button>
                        </div>

                        <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#05090E] p-3 text-[11px] leading-5 text-teal-200">
                          <code>{activeSnippet}</code>
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: ABOUT & UPDATES */}
            {section === "about" && (
              <div className="space-y-5">
                <div className={`${subCardCls} flex flex-wrap items-center justify-between gap-4 p-4`}>
                  <div className="flex items-center gap-3.5">
                    <img
                      src="/app-icon.png"
                      alt="Text to Voice Studio"
                      className="h-12 w-12 shrink-0 rounded-xl shadow-[0_0_18px_rgba(20,184,166,0.28)]"
                    />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold">
                          Text to Voice Studio
                        </h3>
                        <span
                          className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium ${
                            isDark
                              ? "bg-slate-800 text-teal-300"
                              : "bg-slate-200/80 text-teal-800"
                          }`}
                        >
                          v{appVersion}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {t.appTagline}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Version & Update Row */}
                <div className={`${subCardCls} flex flex-wrap items-center justify-between gap-3 p-4`}>
                  <div>
                    <div className="text-xs font-semibold">
                      {t.updateStatusLabel}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {updateInfo
                        ? `${t.updateAvailable}: v${updateInfo.version}`
                        : t.upToDate}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {updateInfo && (
                      <button
                        type="button"
                        disabled={installingUpdate}
                        onClick={onInstallUpdate}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-wait disabled:opacity-75 ${
                          isDark
                            ? "bg-teal-500 text-slate-950 hover:bg-teal-400"
                            : "bg-teal-700 text-white hover:bg-teal-800"
                        }`}
                      >
                        {installingUpdate ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {installingUpdate
                            ? updateProgress?.phase === "installing"
                              ? t.installingUpdate
                              : updateProgress?.percent !== undefined
                                ? `${t.downloadingUpdate} ${updateProgress.percent}%`
                                : t.downloadingUpdate
                            : t.installUpdate}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onCheckUpdate}
                      disabled={checkingUpdate || installingUpdate}
                      className={`inline-flex items-center gap-1.5 font-medium disabled:opacity-50 ${controlCls}`}
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-spin" : ""}`}
                      />
                      <span>
                        {checkingUpdate ? t.checkingUpdate : t.checkUpdates}
                      </span>
                    </button>
                  </div>
                </div>

                {updateError && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs leading-5 text-rose-400 break-words [overflow-wrap:anywhere]">
                    {t.updateFailed}: {updateError}
                  </div>
                )}

                {updateInfo?.body && (
                  <div className={`${subCardCls} break-words text-xs leading-5 text-slate-400 [overflow-wrap:anywhere]`}>
                    {updateInfo.body}
                  </div>
                )}

                {/* Links */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(REPO_URL)}
                    className={`inline-flex items-center gap-1.5 font-medium ${controlCls}`}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{t.githubRepoLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(BUY_ME_A_COFFEE_URL)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFDD00] px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:brightness-95"
                  >
                    <Coffee className="h-3.5 w-3.5" />
                    <span>{t.buyCoffee}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
