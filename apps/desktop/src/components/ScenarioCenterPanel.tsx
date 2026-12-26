import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  FileText,
  FolderOpen,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import type { LocaleCode, TranslationDict } from "../i18n/locales";
import {
  getReadyScenarios,
  getScenarioDefinition,
  type ScenarioDefinition,
} from "../lib/scenarioCatalog";
import {
  deleteScenarioProject,
  listScenarioProjects,
  type ScenarioCategory,
  type ScenarioProjectSummary,
} from "../lib/scenariosBridge";

interface ScenarioCenterPanelProps {
  locale: LocaleCode;
  t: TranslationDict;
  isDark: boolean;
  onGoToDocs: () => void;
  onOpenScenario?: (def: ScenarioDefinition, projectId?: string) => void;
}

export const ScenarioCenterPanel: React.FC<ScenarioCenterPanelProps> = ({
  locale,
  t,
  onGoToDocs,
  onOpenScenario,
}) => {
  const readyScenarios = useMemo(() => getReadyScenarios(), []);
  const [category, setCategory] = useState<ScenarioCategory>("all");
  const [search, setSearch] = useState("");
  const [projects, setProjects] = useState<ScenarioProjectSummary[]>([]);

  const refreshProjects = useCallback(async () => {
    try {
      const list = await listScenarioProjects();
      // Only show saved projects belonging to scenarios that are currently enabled.
      const enabledKinds = new Set<string>(readyScenarios.map((s) => s.kind));
      setProjects(list.filter((p) => enabledKinds.has(p.kind)));
    } catch {
      // ignore initial read errors
    }
  }, [readyScenarios]);

  useEffect(() => {
    void refreshProjects();
  }, [refreshProjects]);

  const filteredScenarios = useMemo(() => {
    const q = search.trim().toLowerCase();
    return readyScenarios.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.titles[locale].toLowerCase().includes(q) ||
        item.subtitles[locale].toLowerCase().includes(q) ||
        item.titles.en.toLowerCase().includes(q) ||
        item.kind.toLowerCase().includes(q)
      );
    });
  }, [readyScenarios, category, search, locale]);

  const categoryPills: { id: ScenarioCategory; label: string; count?: number }[] = [
    { id: "all", label: t.scenarioCatAll, count: readyScenarios.length },
    { id: "creation", label: t.scenarioCatCreation },
    { id: "learning", label: t.scenarioCatLearning },
    { id: "dev", label: t.scenarioCatDev },
    { id: "family", label: t.scenarioCatFamily },
  ];

  const handleDeleteProject = async (
    summary: ScenarioProjectSummary,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    await deleteScenarioProject(summary.kind, summary.id);
    void refreshProjects();
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] px-5 py-6 md:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[var(--text-primary)]">
            <Sparkles className="h-5 w-5 text-[var(--accent-text)]" />
            {t.scenarioCenterTitle}
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            {t.scenarioCenterSubtitle}
          </p>
        </div>

        {readyScenarios.length === 0 ? (
          /* Clean Phase 0 Foundation Empty State — scenarios appear one by one after dedicated studio approval */
          <div
            className="flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-16 text-center"
            style={{
              backgroundColor: "var(--bg-panel)",
              borderColor: "var(--border-ctrl)",
            }}
          >
            <div
              className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border"
              style={{
                backgroundColor: "var(--bg-ctrl)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Sparkles className="h-5 w-5 text-[var(--accent-text)]" />
            </div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {t.scenarioEmptyTitle}
            </h2>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
              {t.scenarioEmptyDesc}
            </p>
            <div
              className="mt-4 rounded-lg border px-3 py-1.5 font-mono text-[11px] text-[var(--text-muted)]"
              style={{
                backgroundColor: "var(--bg-ctrl)",
                borderColor: "var(--border-subtle)",
              }}
            >
              scenarios/&lt;kind&gt;/&lt;id&gt;.json → tts-core SynthesisBlock[]
            </div>
            <button
              type="button"
              onClick={onGoToDocs}
              className="mt-6 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition hover:opacity-90"
              style={{
                backgroundColor: "var(--cta-bg)",
                color: "var(--cta-text)",
              }}
            >
              <FileText className="h-3.5 w-3.5" />
              {t.scenarioBackToDocs}
            </button>
          </div>
        ) : (
          <>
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
                        <span className="rounded-full bg-black/15 px-1.5 font-mono text-[10px]">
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

            {/* Recent Saved Scenario Projects */}
            {projects.length > 0 && (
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
                    if (!def) return null;
                    return (
                      <div
                        key={`${proj.kind}:${proj.id}`}
                        role="button"
                        tabIndex={0}
                        onClick={() => onOpenScenario?.(def, proj.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onOpenScenario?.(def, proj.id);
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
                            <span style={{ color: def.accent }}>{def.titles[locale]}</span>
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

            {/* Approved Ready Scenario Cards with Rich Visual Previews */}
            <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredScenarios.map((def) => {
                const savedCount = projects.filter((p) => p.kind === def.kind).length;
                return (
                  <button
                    key={def.kind}
                    type="button"
                    onClick={() => onOpenScenario?.(def)}
                    className="group flex flex-col overflow-hidden rounded-2xl border text-left transition duration-200 hover:-translate-y-0.5 hover:border-[var(--border-focus)] hover:shadow-lg"
                    style={{
                      backgroundColor: "var(--bg-panel)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {/* Visual Preview Banner */}
                    <div
                      className="relative flex h-40 w-full flex-col justify-between overflow-hidden border-b p-4"
                      style={{
                        background:
                          def.kind === "wechat-dialogue"
                            ? "radial-gradient(circle at 80% 20%, rgba(42,174,103,0.18), transparent 55%), linear-gradient(160deg, #121417 0%, #181b20 100%)"
                            : "var(--bg-ctrl)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {def.kind === "wechat-dialogue" ? (
                        <>
                          {/* Top mini skin dots */}
                          <div className="flex items-center justify-between">
                            <span className="rounded-full bg-white/8 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                              6 Skins
                            </span>
                            <div className="flex items-center gap-1">
                              {["#2aae67", "#95ec69", "#007aff", "#12b7f5", "#36c5f0", "#5865f2"].map(
                                (c) => (
                                  <span
                                    key={c}
                                    className="h-2.5 w-2.5 rounded-full border border-black/30"
                                    style={{ backgroundColor: c }}
                                  />
                                ),
                              )}
                            </div>
                          </div>

                          {/* Mini Chat Bubbles Preview */}
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-500 text-[10px] font-bold text-white">
                                A
                              </span>
                              <div className="rounded-lg bg-[#2c2c2c] px-2.5 py-1.5 text-[11px] text-zinc-200 shadow-xs">
                                {locale === "zh-CN"
                                  ? "试试微信和 iMessage 配色？"
                                  : "Try WeChat & iMessage skins?"}
                              </div>
                            </div>
                            <div className="flex flex-row-reverse items-center gap-2">
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#2aae67] text-[10px] font-bold text-white">
                                B
                              </span>
                              <div className="flex items-center gap-1.5 rounded-lg bg-[#2aae67] px-2.5 py-1.5 text-[11px] font-medium text-[#051b0e] shadow-xs">
                                <span>▶</span>
                                <span>
                                  {locale === "zh-CN"
                                    ? "还能一键预览和分享！"
                                    : "Live preview & 1-click share!"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                          <Sparkles className="h-6 w-6 opacity-50" />
                        </div>
                      )}
                    </div>

                    {/* Card Meta */}
                    <div className="flex flex-1 flex-col justify-between p-4">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                            {def.titles[locale]}
                          </h3>
                          {savedCount > 0 && (
                            <span
                              className="rounded-full px-2 py-0.5 font-mono text-[10px] font-medium"
                              style={{
                                backgroundColor: "var(--badge-bg)",
                                color: "var(--badge-text)",
                              }}
                            >
                              {savedCount}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                          {def.subtitles[locale]}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
