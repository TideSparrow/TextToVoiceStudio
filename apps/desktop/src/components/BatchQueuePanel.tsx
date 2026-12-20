import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FilePlus2,
  FileText,
  FolderOpen,
  Loader2,
  Play,
  RotateCcw,
  Square,
  StopCircle,
  Zap,
} from "lucide-react";
import type { TranslationDict } from "../i18n/locales";
import {
  cancelBatchSynthesisBridge,
  exportBatchDocumentsBridge,
  openLocalPathBridge,
  parseMarkdownClient,
  startBatchSynthesisBridge,
  synthesizeBatchDocumentBridge,
  type BatchExportFormat,
} from "../lib/ttsBridge";
import type {
  DocumentBlock,
  StudioDocument,
  SynthesisResponse,
} from "../lib/types";

export type BatchDocStatus =
  | "idle"
  | "queued"
  | "running"
  | "done"
  | "cancelled"
  | "error";

interface BatchDocJobState {
  status: BatchDocStatus;
  completedBlocks: number;
  totalBlocks: number;
  cacheHits: number;
  error?: string;
  result?: SynthesisResponse;
}

interface BatchQueuePanelProps {
  docs: StudioDocument[];
  activeDocId: string;
  parsedBlocks: DocumentBlock[];
  defaultVoice: string;
  rate: string;
  pitch: string;
  defaultExportDir: string;
  isDark: boolean;
  t: TranslationDict;
  getCachedSynthesis: (doc: StudioDocument) => SynthesisResponse | undefined;
  onSynthesisComplete: (doc: StudioDocument, res: SynthesisResponse) => void;
  onOpenDocument: (docId: string, autoPlay?: boolean) => void;
  onImportMarkdownFiles: () => void;
  onNotify: (message: string) => void;
}

function formatDurationShort(secs: number): string {
  if (!Number.isFinite(secs) || secs <= 0) return "0:00";
  const rounded = Math.round(secs);
  const mins = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export function BatchQueuePanel({
  docs,
  activeDocId,
  parsedBlocks,
  defaultVoice,
  rate,
  pitch,
  defaultExportDir,
  isDark,
  t,
  getCachedSynthesis,
  onSynthesisComplete,
  onOpenDocument,
  onImportMarkdownFiles,
  onNotify,
}: BatchQueuePanelProps) {
  const [includeQuickReads, setIncludeQuickReads] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    for (const d of docs) {
      if ((d.kind ?? "authored") === "authored" && d.markdown.trim().length > 0) {
        initial.add(d.id);
      }
    }
    return initial;
  });
  const [jobStates, setJobStates] = useState<Record<string, BatchDocJobState>>({});
  const [isRunning, setIsRunning] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [exportFormat, setExportFormat] = useState<BatchExportFormat>("mp3");
  const [isExporting, setIsExporting] = useState(false);
  const [lastExportDir, setLastExportDir] = useState<string | null>(null);
  const [showBlockInspector, setShowBlockInspector] = useState(false);

  const cancelRequestedRef = useRef(false);
  const knownDocIdsRef = useRef<Set<string>>(new Set(docs.map((d) => d.id)));

  // Auto-select newly imported/created documents and prune deleted ones.
  useEffect(() => {
    const currentIds = new Set(docs.map((d) => d.id));
    const newlyAdded = docs.filter(
      (d) => !knownDocIdsRef.current.has(d.id) && d.markdown.trim().length > 0
    );
    knownDocIdsRef.current = currentIds;

    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (currentIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      for (const d of newlyAdded) {
        if (includeQuickReads || (d.kind ?? "authored") === "authored") {
          next.add(d.id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [docs, includeQuickReads]);

  const visibleDocs = useMemo(() => {
    return docs.filter((d) =>
      includeQuickReads ? true : (d.kind ?? "authored") === "authored"
    );
  }, [docs, includeQuickReads]);

  const docMetaMap = useMemo(() => {
    const map = new Map<string, { blockCount: number; charCount: number }>();
    for (const d of visibleDocs) {
      const blocks = parseMarkdownClient(d.markdown, defaultVoice, rate, pitch);
      const charCount = blocks.reduce((acc, b) => acc + b.plainText.length, 0);
      map.set(d.id, { blockCount: blocks.length, charCount });
    }
    return map;
  }, [visibleDocs, defaultVoice, rate, pitch]);

  const selectedDocs = useMemo(
    () =>
      visibleDocs.filter(
        (d) => selectedIds.has(d.id) && d.markdown.trim().length > 0
      ),
    [visibleDocs, selectedIds]
  );

  const allVisibleSelected =
    visibleDocs.length > 0 &&
    visibleDocs.every((d) => selectedIds.has(d.id));

  const completedEntries = useMemo(() => {
    const items: Array<{ doc: StudioDocument; synthesis: SynthesisResponse }> = [];
    for (const doc of visibleDocs) {
      const state = jobStates[doc.id];
      const synth = state?.result ?? getCachedSynthesis(doc);
      if (synth) {
        items.push({ doc, synthesis: synth });
      }
    }
    return items;
  }, [visibleDocs, jobStates, getCachedSynthesis]);

  const exportableSelectedEntries = useMemo(() => {
    const selectedCompleted = completedEntries.filter((e) =>
      selectedIds.has(e.doc.id)
    );
    return selectedCompleted.length > 0 ? selectedCompleted : completedEntries;
  }, [completedEntries, selectedIds]);

  const batchSummary = useMemo(() => {
    let total = 0;
    let done = 0;
    let failed = 0;
    let cancelled = 0;
    let runningFraction = 0;

    for (const d of visibleDocs) {
      const st = jobStates[d.id];
      if (!st || st.status === "idle") continue;
      total += 1;
      if (st.status === "done") done += 1;
      else if (st.status === "error") failed += 1;
      else if (st.status === "cancelled") cancelled += 1;
      else if (st.status === "running") {
        runningFraction =
          st.totalBlocks > 0
            ? Math.min(0.99, st.completedBlocks / st.totalBlocks)
            : 0.1;
      }
    }

    const percent =
      total > 0 ? Math.round(((done + runningFraction) / total) * 100) : 0;
    return { total, done, failed, cancelled, percent };
  }, [visibleDocs, jobStates]);

  function toggleSelect(docId: string) {
    if (isRunning) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) next.delete(docId);
      else next.add(docId);
      return next;
    });
  }

  function toggleSelectAll() {
    if (isRunning) return;
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleDocs.map((d) => d.id)));
    }
  }

  async function runBatchForDocs(targets: StudioDocument[]) {
    const validTargets = targets.filter((d) => d.markdown.trim().length > 0);
    if (validTargets.length === 0 || isRunning) return;

    cancelRequestedRef.current = false;
    setIsRunning(true);
    setIsCancelling(false);

    // Mark all target docs as queued up front.
    setJobStates((prev) => {
      const next = { ...prev };
      for (const doc of validTargets) {
        const blockCount = docMetaMap.get(doc.id)?.blockCount ?? 0;
        next[doc.id] = {
          status: "queued",
          completedBlocks: 0,
          totalBlocks: blockCount,
          cacheHits: 0,
        };
      }
      return next;
    });

    try {
      await startBatchSynthesisBridge();

      let completedCount = 0;
      let cancelledCount = 0;
      let failedCount = 0;

      for (let idx = 0; idx < validTargets.length; idx++) {
        const doc = validTargets[idx];
        const expectedBlocks = docMetaMap.get(doc.id)?.blockCount ?? 1;

        if (cancelRequestedRef.current) {
          cancelledCount += validTargets.length - idx;
          setJobStates((prev) => {
            const next = { ...prev };
            for (let j = idx; j < validTargets.length; j++) {
              const rem = validTargets[j];
              next[rem.id] = {
                ...(next[rem.id] ?? {
                  completedBlocks: 0,
                  totalBlocks: docMetaMap.get(rem.id)?.blockCount ?? 0,
                  cacheHits: 0,
                }),
                status: "cancelled",
              };
            }
            return next;
          });
          break;
        }

        // Instant in-memory cache hit check
        const memCached = getCachedSynthesis(doc);
        if (memCached) {
          const total = memCached.summary.blocks.length || expectedBlocks || 1;
          setJobStates((prev) => ({
            ...prev,
            [doc.id]: {
              status: "done",
              completedBlocks: total,
              totalBlocks: total,
              cacheHits: total,
              result: memCached,
            },
          }));
          completedCount += 1;
          continue;
        }

        setJobStates((prev) => ({
          ...prev,
          [doc.id]: {
            status: "running",
            completedBlocks: 0,
            totalBlocks: expectedBlocks,
            cacheHits: 0,
          },
        }));

        try {
          const res = await synthesizeBatchDocumentBridge(
            {
              docId: doc.id,
              title: doc.title,
              markdown: doc.markdown,
              defaultVoice,
              defaultRate: rate,
              defaultPitch: pitch,
            },
            (progress) => {
              setJobStates((prev) => ({
                ...prev,
                [doc.id]: {
                  ...(prev[doc.id] ?? {
                    status: "running",
                    completedBlocks: 0,
                    totalBlocks: progress.totalBlocks,
                    cacheHits: 0,
                  }),
                  status: "running",
                  completedBlocks: progress.completedBlocks,
                  totalBlocks: progress.totalBlocks,
                  cacheHits: progress.cacheHits,
                },
              }));
            }
          );

          onSynthesisComplete(doc, res);
          const total = res.summary.blocks.length || expectedBlocks || 1;
          setJobStates((prev) => ({
            ...prev,
            [doc.id]: {
              status: "done",
              completedBlocks: total,
              totalBlocks: total,
              cacheHits: res.summary.cacheHits,
              result: res,
            },
          }));
          completedCount += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const isCancelledErr =
            cancelRequestedRef.current || msg.includes("BATCH_CANCELLED");

          if (isCancelledErr) {
            cancelledCount += validTargets.length - idx;
            setJobStates((prev) => {
              const next = { ...prev };
              for (let j = idx; j < validTargets.length; j++) {
                const rem = validTargets[j];
                next[rem.id] = {
                  ...(next[rem.id] ?? {
                    completedBlocks: 0,
                    totalBlocks: docMetaMap.get(rem.id)?.blockCount ?? 0,
                    cacheHits: 0,
                  }),
                  status: "cancelled",
                };
              }
              return next;
            });
            break;
          }

          failedCount += 1;
          setJobStates((prev) => ({
            ...prev,
            [doc.id]: {
              ...(prev[doc.id] ?? {
                completedBlocks: 0,
                totalBlocks: expectedBlocks,
                cacheHits: 0,
              }),
              status: "error",
              error: msg,
            },
          }));
        }
      }

      if (cancelledCount > 0) {
        onNotify(
          `${t.batchCancelledToast} (${completedCount}/${validTargets.length})`
        );
      } else if (failedCount > 0) {
        onNotify(
          `${t.batchFinishedWithErrorsToast} (${completedCount} ✓, ${failedCount} ✗)`
        );
      } else {
        onNotify(`${t.batchCompletedToast} (${completedCount}/${validTargets.length})`);
      }
    } finally {
      setIsRunning(false);
      setIsCancelling(false);
    }
  }

  async function handleCancelBatch() {
    if (!isRunning || isCancelling) return;
    cancelRequestedRef.current = true;
    setIsCancelling(true);
    try {
      await cancelBatchSynthesisBridge();
    } catch {
      // Ignore bridge cancellation errors; frontend loop also checks cancelRequestedRef.
    }
  }

  async function handleBatchExport() {
    if (exportableSelectedEntries.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const res = await exportBatchDocumentsBridge({
        items: exportableSelectedEntries.map((e) => ({
          title: e.doc.title,
          synthesis: e.synthesis,
        })),
        format: exportFormat,
        theme: isDark ? "dark" : "light",
        defaultExportDir: defaultExportDir || undefined,
      });
      if (!res) return;
      if (res.exportedDir) {
        setLastExportDir(res.exportedDir);
      }
      onNotify(
        `${t.batchExportedToast} (${res.exportedDocs} · ${res.files.length} files)`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onNotify(`${t.batchExportFailedToast}: ${msg}`);
    } finally {
      setIsExporting(false);
    }
  }

  const surfaceBorder = isDark ? "border-slate-800" : "border-slate-200";
  const cardBg = isDark ? "bg-[#0D1520]/90" : "bg-white";
  const subtleBg = isDark ? "bg-slate-900/70" : "bg-slate-50";
  const quickReadCount = docs.filter((d) => d.kind === "quick-read").length;

  return (
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        {/* Header & Primary Controls */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2
              className={`text-base font-semibold ${
                isDark ? "text-slate-100" : "text-slate-900"
              }`}
            >
              {t.batchHeading}
            </h2>
            <p className="mt-1 text-xs text-slate-500">{t.batchDescription}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onImportMarkdownFiles}
              disabled={isRunning}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                isDark
                  ? "border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              {t.batchImportDocs}
            </button>

            {isRunning ? (
              <button
                type="button"
                onClick={() => void handleCancelBatch()}
                disabled={isCancelling}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-500 disabled:opacity-60"
              >
                <StopCircle className="h-3.5 w-3.5" />
                {isCancelling ? t.batchCancelling : t.batchCancel}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void runBatchForDocs(selectedDocs)}
                disabled={selectedDocs.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Zap className="h-3.5 w-3.5" />
                {t.batchStart} ({selectedDocs.length})
              </button>
            )}
          </div>
        </div>

        {/* Overall Progress Banner */}
        {(isRunning || batchSummary.total > 0) && (
          <div
            className={`rounded-xl border p-4 ${surfaceBorder} ${cardBg}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                {isRunning ? (
                  <Loader2 className="h-4 w-4 animate-spin text-teal-500" />
                ) : batchSummary.failed > 0 ? (
                  <AlertCircle className="h-4 w-4 text-amber-500" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                )}
                <span
                  className={`font-semibold ${
                    isDark ? "text-slate-100" : "text-slate-800"
                  }`}
                >
                  {isRunning ? t.batchRunningProgress : t.batchOverallProgress}
                </span>
                <span className="text-slate-500">
                  {batchSummary.done} / {batchSummary.total}
                  {batchSummary.failed > 0 ? ` · ${batchSummary.failed} ${t.batchStatusError}` : ""}
                  {batchSummary.cancelled > 0 ? ` · ${batchSummary.cancelled} ${t.batchStatusCancelled}` : ""}
                </span>
              </div>
              <span
                className={`font-mono text-xs font-semibold ${
                  isDark ? "text-teal-400" : "text-teal-700"
                }`}
              >
                {batchSummary.percent}%
              </span>
            </div>
            <div
              className={`mt-2.5 h-2 w-full overflow-hidden rounded-full ${
                isDark ? "bg-slate-800" : "bg-slate-100"
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  batchSummary.failed > 0 && !isRunning
                    ? "bg-amber-500"
                    : "bg-teal-500"
                }`}
                style={{ width: `${batchSummary.percent}%` }}
              />
            </div>
          </div>
        )}

        {/* Toolbar: Selection + Quick Reads filter + Batch Export */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${surfaceBorder} ${cardBg}`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={toggleSelectAll}
              disabled={isRunning || visibleDocs.length === 0}
              className={`inline-flex items-center gap-1.5 text-xs font-medium transition disabled:opacity-50 ${
                isDark
                  ? "text-slate-300 hover:text-teal-400"
                  : "text-slate-700 hover:text-teal-700"
              }`}
            >
              {allVisibleSelected ? (
                <CheckSquare className="h-4 w-4 text-teal-500" />
              ) : (
                <Square className="h-4 w-4 text-slate-400" />
              )}
              {allVisibleSelected ? t.batchDeselectAll : t.batchSelectAll}
            </button>

            <span className="text-xs text-slate-500">
              {selectedDocs.length} / {visibleDocs.length} {t.batchSelectedLabel}
            </span>

            {quickReadCount > 0 && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-500">
                <input
                  type="checkbox"
                  checked={includeQuickReads}
                  disabled={isRunning}
                  onChange={(e) => setIncludeQuickReads(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                {t.batchIncludeQuickReads} ({quickReadCount})
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as BatchExportFormat)}
              disabled={isExporting}
              className={`rounded-lg border px-2.5 py-1.5 text-xs outline-none ${
                isDark
                  ? "border-slate-700 bg-slate-900 text-slate-200"
                  : "border-slate-200 bg-slate-50 text-slate-700"
              }`}
            >
              <option value="mp3">{t.batchExportFormatMp3}</option>
              <option value="mp3-subtitles">{t.batchExportFormatMp3Subtitles}</option>
              <option value="bundle">{t.batchExportFormatBundle}</option>
            </select>

            <button
              type="button"
              onClick={() => void handleBatchExport()}
              disabled={isRunning || isExporting || exportableSelectedEntries.length === 0}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
                isDark
                  ? "border-teal-500/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25"
                  : "border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100"
              }`}
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              {t.batchExportCompleted} ({exportableSelectedEntries.length})
            </button>

            {lastExportDir && (
              <button
                type="button"
                onClick={() => void openLocalPathBridge(lastExportDir)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  isDark
                    ? "border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
                title={lastExportDir}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {t.batchOpenExportFolder}
              </button>
            )}
          </div>
        </div>

        {/* Multi-Document Queue List */}
        <div
          className={`overflow-hidden rounded-xl border ${surfaceBorder} ${cardBg}`}
        >
          {visibleDocs.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <FileText className="h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-medium text-slate-500">
                {t.batchEmptyDocs}
              </p>
            </div>
          ) : (
            <div
              className={`divide-y ${
                isDark ? "divide-slate-800/70" : "divide-slate-100"
              }`}
            >
              {visibleDocs.map((doc) => {
                const isSelected = selectedIds.has(doc.id);
                const meta = docMetaMap.get(doc.id) ?? {
                  blockCount: 0,
                  charCount: 0,
                };
                const job = jobStates[doc.id];
                const cachedSynth = job?.result ?? getCachedSynthesis(doc);
                const effectiveStatus: BatchDocStatus =
                  job?.status ?? (cachedSynth ? "done" : "idle");

                const totalBlocks =
                  job?.totalBlocks ||
                  cachedSynth?.summary.blocks.length ||
                  meta.blockCount ||
                  1;
                const completedBlocks =
                  effectiveStatus === "done"
                    ? totalBlocks
                    : job?.completedBlocks ?? 0;
                const progressPct =
                  effectiveStatus === "done"
                    ? 100
                    : effectiveStatus === "running"
                    ? Math.max(
                        6,
                        Math.min(
                          99,
                          Math.round((completedBlocks / totalBlocks) * 100)
                        )
                      )
                    : 0;

                const isActive = doc.id === activeDocId;

                return (
                  <div
                    key={doc.id}
                    className={`px-4 py-3.5 transition ${
                      isDark ? "hover:bg-slate-800/30" : "hover:bg-slate-50/70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {/* Left: Checkbox + Title + Meta */}
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <button
                          type="button"
                          onClick={() => toggleSelect(doc.id)}
                          disabled={isRunning}
                          className="shrink-0 disabled:opacity-50"
                          aria-label={doc.title}
                        >
                          {isSelected ? (
                            <CheckSquare className="h-4 w-4 text-teal-500" />
                          ) : (
                            <Square className="h-4 w-4 text-slate-400" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onOpenDocument(doc.id, false)}
                              className={`truncate text-left text-sm font-medium hover:underline ${
                                isDark ? "text-slate-100" : "text-slate-900"
                              }`}
                            >
                              {doc.title}
                            </button>
                            {isActive && (
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  isDark
                                    ? "bg-teal-500/15 text-teal-300"
                                    : "bg-teal-50 text-teal-700"
                                }`}
                              >
                                {t.batchActiveDocBadge}
                              </span>
                            )}
                            {doc.kind === "quick-read" && (
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                  isDark
                                    ? "bg-violet-500/15 text-violet-300"
                                    : "bg-violet-50 text-violet-700"
                                }`}
                              >
                                Quick Read
                              </span>
                            )}
                          </div>

                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span>
                              {meta.blockCount} {t.batchBlocksUnit}
                            </span>
                            <span>·</span>
                            <span>
                              {meta.charCount.toLocaleString()} {t.batchCharsUnit}
                            </span>
                            {cachedSynth && (
                              <>
                                <span>·</span>
                                <span className="font-mono">
                                  {formatDurationShort(
                                    cachedSynth.summary.durationSecs
                                  )}
                                </span>
                                {cachedSynth.summary.cacheHits > 0 && (
                                  <>
                                    <span>·</span>
                                    <span
                                      className={
                                        isDark
                                          ? "text-teal-400"
                                          : "text-teal-700"
                                      }
                                    >
                                      {cachedSynth.summary.cacheHits}{" "}
                                      {t.batchCacheHitsLabel}
                                    </span>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Status Badge + Per-doc Actions */}
                      <div className="flex shrink-0 items-center gap-2">
                        {effectiveStatus === "idle" && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isDark
                                ? "bg-slate-800 text-slate-400"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {t.batchStatusIdle}
                          </span>
                        )}
                        {effectiveStatus === "queued" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isDark
                                ? "bg-sky-500/15 text-sky-300"
                                : "bg-sky-50 text-sky-700"
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {t.batchStatusQueued}
                          </span>
                        )}
                        {effectiveStatus === "running" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isDark
                                ? "bg-teal-500/15 text-teal-300"
                                : "bg-teal-50 text-teal-700"
                            }`}
                          >
                            <Loader2 className="h-3 w-3 animate-spin" />
                            {t.batchStatusRunning} {completedBlocks}/{totalBlocks}
                          </span>
                        )}
                        {effectiveStatus === "done" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isDark
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            {t.batchStatusDone}
                          </span>
                        )}
                        {effectiveStatus === "cancelled" && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isDark
                                ? "bg-amber-500/15 text-amber-300"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {t.batchStatusCancelled}
                          </span>
                        )}
                        {effectiveStatus === "error" && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isDark
                                ? "bg-rose-500/15 text-rose-300"
                                : "bg-rose-50 text-rose-700"
                            }`}
                            title={job?.error}
                          >
                            <AlertCircle className="h-3 w-3" />
                            {t.batchStatusError}
                          </span>
                        )}

                        {cachedSynth && !isRunning && (
                          <button
                            type="button"
                            onClick={() => onOpenDocument(doc.id, true)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                              isDark
                                ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                                : "border-slate-200 text-slate-700 hover:bg-slate-100"
                            }`}
                            title={t.batchPlayDoc}
                          >
                            <Play className="h-3 w-3" />
                            {t.batchPlayDoc}
                          </button>
                        )}

                        {(effectiveStatus === "error" ||
                          effectiveStatus === "cancelled") &&
                          !isRunning && (
                            <button
                              type="button"
                              onClick={() => void runBatchForDocs([doc])}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                                isDark
                                  ? "border-slate-700 text-slate-200 hover:bg-slate-800"
                                  : "border-slate-200 text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              <RotateCcw className="h-3 w-3" />
                              {t.batchRetry}
                            </button>
                          )}
                      </div>
                    </div>

                    {/* Per-Document Progress Bar */}
                    {(effectiveStatus === "running" ||
                      effectiveStatus === "done" ||
                      effectiveStatus === "queued") && (
                      <div className="mt-2.5 pl-7">
                        <div
                          className={`h-1.5 w-full overflow-hidden rounded-full ${
                            isDark ? "bg-slate-800" : "bg-slate-100"
                          }`}
                        >
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              effectiveStatus === "done"
                                ? "bg-emerald-500"
                                : effectiveStatus === "running"
                                ? "bg-teal-500"
                                : "bg-sky-400/50"
                            }`}
                            style={{
                              width:
                                effectiveStatus === "queued"
                                  ? "0%"
                                  : `${progressPct}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Inline Error Detail */}
                    {effectiveStatus === "error" && job?.error && (
                      <p className="mt-1.5 pl-7 text-[11px] text-rose-500">
                        {job.error}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Collapsible Current-Document SHA-256 Block Inspector */}
        <div
          className={`overflow-hidden rounded-xl border ${surfaceBorder} ${cardBg}`}
        >
          <button
            type="button"
            onClick={() => setShowBlockInspector((v) => !v)}
            className={`flex w-full items-center justify-between px-4 py-3 text-left text-xs font-medium transition ${subtleBg} ${
              isDark ? "text-slate-300" : "text-slate-700"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {showBlockInspector ? (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-400" />
              )}
              {t.batchInspectorTitle} ({parsedBlocks.length})
            </span>
            <span className="font-mono text-[11px] text-slate-500">SHA-256</span>
          </button>

          {showBlockInspector && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead
                  className={`border-y ${surfaceBorder} ${
                    isDark
                      ? "bg-slate-900/70 text-slate-400"
                      : "bg-slate-50 text-slate-500"
                  }`}
                >
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Block</th>
                    <th className="px-4 py-2.5 font-medium">Voice</th>
                    <th className="px-4 py-2.5 font-medium">SHA-256</th>
                    <th className="px-4 py-2.5 font-medium">Preview</th>
                  </tr>
                </thead>
                <tbody
                  className={`divide-y ${
                    isDark ? "divide-slate-800/70" : "divide-slate-100"
                  }`}
                >
                  {parsedBlocks.map((blk) => (
                    <tr
                      key={blk.id}
                      className={
                        isDark ? "hover:bg-slate-800/40" : "hover:bg-slate-50"
                      }
                    >
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                        {blk.id}
                      </td>
                      <td
                        className={`px-4 py-2.5 font-medium ${
                          isDark ? "text-teal-400" : "text-teal-700"
                        }`}
                      >
                        {blk.voice}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                        {blk.contentHash.slice(0, 12)}
                      </td>
                      <td
                        className={`max-w-md truncate px-4 py-2.5 ${
                          isDark ? "text-slate-300" : "text-slate-700"
                        }`}
                      >
                        {blk.plainText}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
