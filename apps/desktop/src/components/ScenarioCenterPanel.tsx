import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Clock,
  FilePlus2,
  FolderOpen,
  Layers,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { LocaleCode, TranslationDict } from "../i18n/locales";
import {
  SCENARIO_CATALOG,
  createStarterScenarioProject,
  getScenarioDefinition,
  type ScenarioDefinition,
} from "../lib/scenarioCatalog";
import {
  compileScenarioProject,
  deleteScenarioProject,
  getScenarioProject,
  listScenarioProjects,
  saveScenarioProject,
  type CompiledScenarioResult,
  type ScenarioCategory,
  type ScenarioItem,
  type ScenarioKind,
  type ScenarioProject,
  type ScenarioProjectSummary,
} from "../lib/scenariosBridge";

interface ScenarioCenterPanelProps {
  locale: LocaleCode;
  t: TranslationDict;
  isDark: boolean;
  defaultVoice: string;
  defaultRate: string;
  defaultPitch: string;
  onSaveAsDocument: (title: string, markdown: string) => void;
}

/** Custom miniature UI preview illustration for each scenario card (mirrors 00-scenario-hub.jpg). */
function ScenarioMiniPreview({
  kind,
  accent,
  isDark,
}: {
  kind: ScenarioKind;
  accent: string;
  isDark: boolean;
}) {
  const strokeMuted = isDark ? "rgba(255,255,255,0.18)" : "rgba(15,23,42,0.18)";
  const fillBox = isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.04)";
  const fillSoft = isDark ? "rgba(255,255,255,0.09)" : "rgba(15,23,42,0.08)";

  switch (kind) {
    case "short-video":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          <rect x="86" y="6" width="48" height="72" rx="8" fill={fillBox} stroke={strokeMuted} strokeWidth="1.5" />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const h = [10, 18, 26, 16, 22, 12, 8][i];
            return (
              <rect
                key={i}
                x={95 + i * 4.5}
                y={38 - h / 2}
                width="2.4"
                height={h}
                rx="1.2"
                fill={accent}
                opacity={0.85}
              />
            );
          })}
          <rect x="94" y="60" width="32" height="5" rx="2.5" fill={fillSoft} />
          <rect x="99" y="68" width="22" height="4" rx="2" fill={fillSoft} />
        </svg>
      );

    case "podcast":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          <rect x="26" y="12" width="168" height="24" rx="6" fill={fillBox} stroke="#38bdf8" strokeOpacity="0.45" />
          <rect x="26" y="46" width="168" height="24" rx="6" fill={fillBox} stroke={accent} strokeOpacity="0.5" />
          {Array.from({ length: 24 }).map((_, i) => {
            const h1 = 4 + ((i * 7 + 3) % 14);
            const h2 = 4 + ((i * 5 + 9) % 14);
            return (
              <g key={i}>
                <rect x={36 + i * 6.2} y={24 - h1 / 2} width="2.6" height={h1} rx="1.3" fill="#38bdf8" opacity="0.85" />
                <rect x={36 + i * 6.2} y={58 - h2 / 2} width="2.6" height={h2} rx="1.3" fill={accent} opacity="0.85" />
              </g>
            );
          })}
        </svg>
      );

    case "wechat-dialogue":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          <circle cx="38" cy="24" r="8" fill={fillSoft} stroke={strokeMuted} />
          <rect x="52" y="14" width="84" height="20" rx="6" fill={fillBox} stroke={strokeMuted} />
          <rect x="60" y="22" width="46" height="4" rx="2" fill={fillSoft} />
          <circle cx="182" cy="56" r="8" fill={accent} fillOpacity="0.3" stroke={accent} strokeOpacity="0.6" />
          <rect x="84" y="46" width="84" height="20" rx="6" fill={accent} fillOpacity="0.16" stroke={accent} strokeOpacity="0.55" />
          <rect x="94" y="54" width="52" height="4" rx="2" fill={accent} opacity="0.75" />
        </svg>
      );

    case "blog-audio":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          <rect x="34" y="10" width="152" height="64" rx="8" fill={fillBox} stroke={strokeMuted} />
          <rect x="46" y="20" width="86" height="6" rx="3" fill={fillSoft} />
          <rect x="46" y="31" width="128" height="4" rx="2" fill={fillSoft} opacity="0.7" />
          <rect x="46" y="40" width="108" height="4" rx="2" fill={fillSoft} opacity="0.5" />
          <rect x="46" y="52" width="128" height="14" rx="7" fill={fillSoft} />
          <circle cx="56" cy="59" r="4" fill={accent} />
          <rect x="66" y="57.5" width="54" height="3" rx="1.5" fill={accent} />
          <rect x="120" y="57.5" width="44" height="3" rx="1.5" fill={strokeMuted} />
        </svg>
      );

    case "shadowing":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const h = [10, 22, 32, 18, 28, 16, 10][i];
            return (
              <rect key={`a-${i}`} x={30 + i * 7} y={42 - h / 2} width="3.5" height={h} rx="1.75" fill={accent} />
            );
          })}
          <rect x="86" y="36" width="44" height="12" rx="6" fill={fillBox} stroke={strokeMuted} strokeDasharray="3 3" />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const h = [10, 20, 28, 16, 24, 14, 9][i];
            return (
              <rect key={`b-${i}`} x={140 + i * 7} y={42 - h / 2} width="3.5" height={h} rx="1.75" fill={strokeMuted} />
            );
          })}
        </svg>
      );

    case "audiobook":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          {[14, 35, 56].map((y, idx) => (
            <g key={y}>
              <rect x="36" y={y} width="148" height="15" rx="5" fill={fillBox} stroke={strokeMuted} />
              <circle cx="48" cy={y + 7.5} r="3" fill={idx === 1 ? accent : strokeMuted} />
              <rect x="58" y={y + 5.5} width={64 + idx * 14} height="4" rx="2" fill={fillSoft} />
              <circle cx="172" cy={y + 7.5} r="3" fill={idx === 0 ? "#38bdf8" : idx === 1 ? accent : "#34d399"} />
            </g>
          ))}
        </svg>
      );

    case "quick-read-queue":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          <rect x="44" y="14" width="132" height="22" rx="11" fill={fillBox} stroke={accent} strokeOpacity="0.6" />
          <circle cx="58" cy="25" r="5" fill={accent} />
          <rect x="70" y="23" width="66" height="4" rx="2" fill={fillSoft} />
          <rect x="54" y="44" width="112" height="12" rx="4" fill={fillBox} stroke={strokeMuted} />
          <rect x="64" y="61" width="92" height="11" rx="4" fill={fillBox} stroke={strokeMuted} opacity="0.7" />
        </svg>
      );

    case "ppt-demo":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          {[32, 84, 136].map((x, idx) => (
            <rect
              key={x}
              x={x}
              y="12"
              width="44"
              height="30"
              rx="5"
              fill={fillBox}
              stroke={idx === 1 ? accent : strokeMuted}
              strokeWidth={idx === 1 ? "1.6" : "1"}
            />
          ))}
          <rect x="32" y="54" width="148" height="14" rx="4" fill={fillBox} stroke={strokeMuted} />
          <rect x="36" y="58" width="54" height="6" rx="3" fill={accent} opacity="0.75" />
          <rect x="96" y="58" width="42" height="6" rx="3" fill="#38bdf8" opacity="0.65" />
        </svg>
      );

    case "game-npc":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          <rect x="32" y="10" width="156" height="62" rx="6" fill={fillBox} stroke={strokeMuted} />
          <line x1="32" y1="26" x2="188" y2="26" stroke={strokeMuted} />
          <line x1="32" y1="42" x2="188" y2="42" stroke={strokeMuted} strokeOpacity="0.6" />
          <line x1="32" y1="58" x2="188" y2="58" stroke={strokeMuted} strokeOpacity="0.6" />
          <line x1="84" y1="10" x2="84" y2="72" stroke={strokeMuted} strokeOpacity="0.6" />
          <line x1="136" y1="10" x2="136" y2="72" stroke={strokeMuted} strokeOpacity="0.6" />
          <rect x="40" y="32" width="32" height="4" rx="2" fill={accent} opacity="0.8" />
          <rect x="92" y="48" width="34" height="4" rx="2" fill={fillSoft} />
        </svg>
      );

    case "family-story":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          <path
            d="M72 22a16 16 0 1 0 18 22 13 13 0 1 1-18-22Z"
            fill={fillSoft}
            stroke={strokeMuted}
          />
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const h = [8, 16, 24, 14, 20, 12, 8][i];
            return (
              <rect key={i} x={102 + i * 7} y={42 - h / 2} width="3.2" height={h} rx="1.6" fill={accent} opacity="0.8" />
            );
          })}
          <path
            d="M166 28l10 4v9c0 6-4 11-10 13-6-2-10-7-10-13v-9l10-4Z"
            fill={accent}
            fillOpacity="0.18"
            stroke={accent}
            strokeOpacity="0.7"
          />
        </svg>
      );

    case "screenlife":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          <rect x="28" y="12" width="110" height="58" rx="6" fill={fillBox} stroke={strokeMuted} />
          <rect x="34" y="22" width="44" height="8" rx="4" fill={fillSoft} />
          <rect x="52" y="36" width="76" height="8" rx="4" fill={accent} fillOpacity="0.3" />
          <rect x="122" y="16" width="70" height="40" rx="6" fill={isDark ? "#181a1f" : "#ffffff"} stroke={accent} strokeOpacity="0.7" />
          <circle cx="136" cy="34" r="6" fill={accent} fillOpacity="0.35" />
          <rect x="148" y="30" width="34" height="4" rx="2" fill="#22c55e" />
          <rect x="148" y="38" width="24" height="3" rx="1.5" fill={fillSoft} />
        </svg>
      );

    case "mcp-recipes":
      return (
        <svg viewBox="0 0 220 84" className="h-20 w-full" aria-hidden="true">
          <rect x="28" y="30" width="38" height="24" rx="6" fill={fillBox} stroke={strokeMuted} />
          <rect x="90" y="16" width="40" height="20" rx="6" fill={fillBox} stroke={strokeMuted} />
          <rect x="90" y="48" width="40" height="20" rx="6" fill={fillBox} stroke={strokeMuted} />
          <circle cx="172" cy="42" r="10" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="1.5" />
          <circle cx="172" cy="42" r="4" fill={accent} />
          <path d="M66 42h12v-16h12M66 42h12v16h12M130 26h18v16h14M130 58h18v-16h14" fill="none" stroke={strokeMuted} strokeWidth="1.4" />
        </svg>
      );
  }
}

export const ScenarioCenterPanel: React.FC<ScenarioCenterPanelProps> = ({
  locale,
  t,
  isDark,
  defaultVoice,
  defaultRate,
  defaultPitch,
  onSaveAsDocument,
}) => {
  const [category, setCategory] = useState<ScenarioCategory>("all");
  const [search, setSearch] = useState("");
  const [projects, setProjects] = useState<ScenarioProjectSummary[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);

  // Active Scenario Workspace state (Phase 0 independent ScenarioProject editor)
  const [activeProject, setActiveProject] = useState<ScenarioProject | null>(null);
  const [compiled, setCompiled] = useState<CompiledScenarioResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const refreshProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const list = await listScenarioProjects();
      setProjects(list);
    } catch {
      // ignore initial read errors
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  useEffect(() => {
    void refreshProjects();
  }, [refreshProjects]);

  useEffect(() => {
    if (!activeProject) {
      setCompiled(null);
      return;
    }
    let cancelled = false;
    void compileScenarioProject(activeProject, defaultVoice, defaultRate, defaultPitch).then(
      (res) => {
        if (!cancelled) setCompiled(res);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [activeProject, defaultVoice, defaultRate, defaultPitch]);

  const filteredScenarios = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SCENARIO_CATALOG.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.titles[locale].toLowerCase().includes(q) ||
        item.subtitles[locale].toLowerCase().includes(q) ||
        item.titles.en.toLowerCase().includes(q) ||
        item.kind.toLowerCase().includes(q)
      );
    });
  }, [category, search, locale]);

  const categoryPills: { id: ScenarioCategory; label: string; count?: number }[] = [
    { id: "all", label: t.scenarioCatAll, count: SCENARIO_CATALOG.length },
    { id: "creation", label: t.scenarioCatCreation },
    { id: "learning", label: t.scenarioCatLearning },
    { id: "dev", label: t.scenarioCatDev },
    { id: "family", label: t.scenarioCatFamily },
  ];

  const handleOpenScenario = async (def: ScenarioDefinition) => {
    setStatusMsg(null);
    const existing = projects.find((p) => p.kind === def.kind);
    if (existing) {
      const loaded = await getScenarioProject(existing.kind, existing.id);
      if (loaded) {
        setActiveProject(loaded);
        return;
      }
    }
    const starter = createStarterScenarioProject(def.kind, locale);
    const saved = await saveScenarioProject(starter);
    setActiveProject(saved);
    void refreshProjects();
  };

  const handleOpenSavedProject = async (summary: ScenarioProjectSummary) => {
    setStatusMsg(null);
    const loaded = await getScenarioProject(summary.kind, summary.id);
    if (loaded) {
      setActiveProject(loaded);
    }
  };

  const handleCreateNewForActiveKind = async () => {
    if (!activeProject) return;
    const starter = createStarterScenarioProject(activeProject.kind as ScenarioKind, locale);
    const saved = await saveScenarioProject(starter);
    setActiveProject(saved);
    setStatusMsg(t.scenarioSaved);
    void refreshProjects();
  };

  const handleSaveProject = async () => {
    if (!activeProject) return;
    setSaving(true);
    try {
      const saved = await saveScenarioProject(activeProject);
      setActiveProject(saved);
      setStatusMsg(t.scenarioSaved);
      void refreshProjects();
      window.setTimeout(() => setStatusMsg(null), 2000);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async (summary: ScenarioProjectSummary, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteScenarioProject(summary.kind, summary.id);
    if (activeProject && activeProject.id === summary.id && activeProject.kind === summary.kind) {
      setActiveProject(null);
    }
    void refreshProjects();
  };

  const handleExportToDoc = async (proj: ScenarioProject) => {
    const res = await compileScenarioProject(proj, defaultVoice, defaultRate, defaultPitch);
    onSaveAsDocument(proj.title, res.markdown);
  };

  const updateItem = (idx: number, patch: Partial<ScenarioItem>) => {
    if (!activeProject) return;
    const nextItems = activeProject.items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
    setActiveProject({ ...activeProject, items: nextItems });
  };

  const addItem = () => {
    if (!activeProject) return;
    const defaultRoleId = activeProject.voiceCast[0]?.id ?? null;
    const nextItem: ScenarioItem = {
      id: `item-${Date.now()}`,
      roleId: defaultRoleId,
      label: `#${activeProject.items.length + 1}`,
      text: "",
      pauseBeforeMs: 250,
    };
    setActiveProject({
      ...activeProject,
      items: [...activeProject.items, nextItem],
    });
  };

  const removeItem = (idx: number) => {
    if (!activeProject || activeProject.items.length <= 1) return;
    setActiveProject({
      ...activeProject,
      items: activeProject.items.filter((_, i) => i !== idx),
    });
  };

  // Workspace View for an opened ScenarioProject
  if (activeProject) {
    const def = getScenarioDefinition(activeProject.kind);
    const kindProjects = projects.filter((p) => p.kind === activeProject.kind);

    return (
      <div className="flex flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
        {/* Top Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5"
          style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-panel)" }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setActiveProject(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:bg-[var(--bg-hover)]"
              style={{ borderColor: "var(--border-ctrl)", color: "var(--text-secondary)" }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.scenarioBackToHub}
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{
                    backgroundColor: "var(--badge-bg)",
                    color: def?.accent ?? "var(--accent-text)",
                  }}
                >
                  {def ? def.titles[locale] : activeProject.kind}
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)]">
                  scenarios/{activeProject.kind}/{activeProject.id}.json
                </span>
              </div>
              <input
                type="text"
                value={activeProject.title}
                onChange={(e) => setActiveProject({ ...activeProject, title: e.target.value })}
                className="mt-1 w-full bg-transparent text-sm font-semibold text-[var(--text-primary)] outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {statusMsg && (
              <span className="text-xs font-medium text-emerald-400">{statusMsg}</span>
            )}
            <button
              type="button"
              onClick={handleCreateNewForActiveKind}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition hover:bg-[var(--bg-hover)]"
              style={{ borderColor: "var(--border-ctrl)", color: "var(--text-secondary)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              {t.scenarioNewProject}
            </button>
            <button
              type="button"
              onClick={handleSaveProject}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition hover:bg-[var(--bg-hover)] disabled:opacity-50"
              style={{ borderColor: "var(--border-ctrl)", color: "var(--text-primary)" }}
            >
              <Save className="h-3.5 w-3.5" />
              {t.scenarioSaveProject}
            </button>
            <button
              type="button"
              onClick={() => void handleExportToDoc(activeProject)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition hover:opacity-90"
              style={{ backgroundColor: "var(--cta-bg)", color: "var(--cta-text)" }}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              {t.scenarioSaveAsDoc}
            </button>
          </div>
        </div>

        {/* Workspace Body */}
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5 lg:flex-row">
          {/* Left: Items & Cast Editor */}
          <div className="flex-1 space-y-4">
            {kindProjects.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {kindProjects.map((kp) => (
                  <button
                    key={kp.id}
                    type="button"
                    onClick={() => void handleOpenSavedProject(kp)}
                    className="rounded-lg border px-2.5 py-1 text-xs transition"
                    style={{
                      borderColor:
                        kp.id === activeProject.id ? "var(--border-focus)" : "var(--border-subtle)",
                      backgroundColor:
                        kp.id === activeProject.id ? "var(--nav-active-bg)" : "var(--bg-ctrl)",
                      color:
                        kp.id === activeProject.id ? "var(--nav-active-text)" : "var(--text-secondary)",
                    }}
                  >
                    {kp.title}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-2.5">
              {activeProject.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border p-3.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-panel)",
                  }}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        #{idx + 1}
                      </span>
                      {activeProject.voiceCast.length > 0 && (
                        <select
                          value={item.roleId ?? ""}
                          onChange={(e) => updateItem(idx, { roleId: e.target.value || null })}
                          className="rounded-md border px-2 py-1 text-xs"
                          style={{
                            borderColor: "var(--border-ctrl)",
                            backgroundColor: "var(--bg-ctrl)",
                            color: "var(--text-primary)",
                          }}
                        >
                          {activeProject.voiceCast.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.name} ({role.voice})
                            </option>
                          ))}
                        </select>
                      )}
                      <label className="flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        <Clock className="h-3 w-3" />
                        <input
                          type="number"
                          min={0}
                          max={10000}
                          step={50}
                          value={item.pauseBeforeMs}
                          onChange={(e) =>
                            updateItem(idx, { pauseBeforeMs: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-16 rounded border px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-primary)]"
                          style={{
                            borderColor: "var(--border-ctrl)",
                            backgroundColor: "var(--bg-ctrl)",
                          }}
                        />
                        ms
                      </label>
                    </div>
                    {activeProject.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="rounded p-1 text-[var(--text-muted)] transition hover:text-rose-400"
                        title={locale === "zh-CN" ? "删除" : "Delete"}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={item.text}
                    onChange={(e) => updateItem(idx, { text: e.target.value })}
                    placeholder={t.scenarioItemPlaceholder}
                    className="w-full resize-y rounded-lg border p-2.5 text-sm leading-relaxed text-[var(--text-primary)] outline-none"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-ctrl)",
                    }}
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addItem}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              style={{ borderColor: "var(--border-ctrl)" }}
            >
              <Plus className="h-3.5 w-3.5" />
              {t.scenarioAddItem}
            </button>
          </div>

          {/* Right: Compiled SynthesisBlock[] Adapter Inspector */}
          <div
            className="w-full shrink-0 space-y-3 rounded-xl border p-4 lg:w-80"
            style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-panel)" }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                <Layers className="h-3.5 w-3.5" />
                {t.scenarioCompiledPreview}
              </div>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {compiled?.blocks.length ?? 0} blocks
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              {t.scenarioIsolatedHint}
            </p>
            <div className="space-y-1.5">
              {(compiled?.blocks ?? []).map((blk) => (
                <div
                  key={blk.id}
                  className="rounded-lg border p-2 text-[11px]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-ctrl)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                    <span className="truncate font-mono">{blk.voice}</span>
                    {(blk.pauseBeforeMs ?? 0) > 0 && (
                      <span className="shrink-0 font-mono">+{blk.pauseBeforeMs}ms</span>
                    )}
                  </div>
                  <div className="mt-1 line-clamp-2 text-[var(--text-primary)]">{blk.plainText}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Main Scenario Center Hub (matches 00-scenario-hub.jpg)
  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] px-5 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[var(--text-primary)]">
            <Sparkles className="h-5 w-5 text-[var(--accent-text)]" />
            {t.scenarioCenterTitle}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">{t.scenarioCenterSubtitle}</p>
        </div>

        {/* Category Filter Pills + Search */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {categoryPills.map((pill) => {
              const active = category === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setCategory(pill.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition"
                  style={{
                    backgroundColor: active ? "var(--cta-bg)" : "var(--bg-ctrl)",
                    color: active ? "var(--cta-text)" : "var(--text-secondary)",
                    borderColor: active ? "transparent" : "var(--border-subtle)",
                  }}
                >
                  <span>{pill.label}</span>
                  {pill.count !== undefined && (
                    <span className="rounded-full bg-black/15 px-1.5 py-0.2 font-mono text-[10px]">
                      {pill.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.scenarioSearchPlaceholder}
              className="w-full rounded-lg border py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              style={{
                backgroundColor: "var(--bg-ctrl)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>
        </div>

        {/* Recent Saved Scenario Projects (Independent from My Documents) */}
        {(projects.length > 0 || loadingProjects) && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <FolderOpen className="h-3.5 w-3.5" />
                {t.scenarioRecentProjects}
              </h2>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {projects.length}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {projects.slice(0, 6).map((proj) => {
                const def = getScenarioDefinition(proj.kind);
                return (
                  <div
                    key={`${proj.kind}:${proj.id}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => void handleOpenSavedProject(proj)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void handleOpenSavedProject(proj);
                      }
                    }}
                    className="group flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 transition hover:border-[var(--border-focus)]"
                    style={{
                      backgroundColor: "var(--bg-panel)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {proj.title}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span style={{ color: def?.accent }}>
                          {def ? def.titles[locale] : proj.kind}
                        </span>
                        <span>·</span>
                        <span>{proj.itemCount} items</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => void handleDeleteProject(proj, e)}
                      className="rounded p-1.5 text-[var(--text-muted)] opacity-0 transition hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"
                      title={locale === "zh-CN" ? "删除" : "Delete"}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 3-Column Scenario Cards Grid */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredScenarios.map((def) => {
            const savedCount = projects.filter((p) => p.kind === def.kind).length;
            return (
              <button
                key={def.kind}
                type="button"
                onClick={() => void handleOpenScenario(def)}
                className="group flex flex-col justify-between rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:border-[var(--border-focus)]"
                style={{
                  backgroundColor: "var(--bg-panel)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="mb-3 flex items-center justify-center rounded-xl py-2" style={{ backgroundColor: "var(--bg-ctrl)" }}>
                  <ScenarioMiniPreview kind={def.kind} accent={def.accent} isDark={isDark} />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {def.titles[locale]}
                    </h3>
                    {savedCount > 0 ? (
                      <span
                        className="rounded-full px-2 py-0.5 font-mono text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--badge-bg)",
                          color: "var(--badge-text)",
                        }}
                      >
                        {savedCount}
                      </span>
                    ) : (
                      <span className="font-mono text-[10px] text-[var(--text-muted)] opacity-60">
                        {def.targetVersion}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">{def.subtitles[locale]}</p>
                </div>
              </button>
            );
          })}
        </section>
      </div>
    </div>
  );
};
