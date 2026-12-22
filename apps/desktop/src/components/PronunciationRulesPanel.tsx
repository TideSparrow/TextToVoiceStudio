import { useEffect, useMemo, useState } from "react";
import { BookOpenCheck, Plus, Sparkles, Trash2 } from "lucide-react";
import type { LocaleCode } from "../i18n/locales";
import {
  getPronunciationRulesBridge,
  savePronunciationRulesBridge,
} from "../lib/localVoiceBridge";
import type { PronunciationRule } from "../lib/types";

interface PronunciationRulesPanelProps {
  inTauri: boolean;
  locale: LocaleCode;
  isDark: boolean;
  onRulesChanged?: () => void;
}

const PRESET_DIGITS_AND_SYMBOLS: Array<{
  pattern: string;
  replacement: string;
  caseSensitive?: boolean;
}> = [
  { pattern: "0", replacement: "零" },
  { pattern: "1", replacement: "一" },
  { pattern: "2", replacement: "二" },
  { pattern: "3", replacement: "三" },
  { pattern: "4", replacement: "四" },
  { pattern: "5", replacement: "五" },
  { pattern: "6", replacement: "六" },
  { pattern: "7", replacement: "七" },
  { pattern: "8", replacement: "八" },
  { pattern: "9", replacement: "九" },
  { pattern: "℃", replacement: "摄氏度" },
  { pattern: "¥", replacement: "人民币" },
  { pattern: "$", replacement: "美元" },
  { pattern: "～", replacement: "到" },
];

const PRESET_TECH_TERMS: Array<{
  pattern: string;
  replacement: string;
  caseSensitive?: boolean;
}> = [
  { pattern: "SaaS", replacement: "萨斯", caseSensitive: false },
  { pattern: "Stripe", replacement: "斯揣普", caseSensitive: false },
  { pattern: "AdSense", replacement: "谷歌广告", caseSensitive: false },
  { pattern: "GitHub", replacement: "盖特哈布", caseSensitive: false },
  { pattern: "API", replacement: "A P I", caseSensitive: true },
  { pattern: "SEO", replacement: "S E O", caseSensitive: true },
];

function applyPreviewRules(text: string, rules: PronunciationRule[]): string {
  let out = text;
  for (const r of rules) {
    if (!r.enabled || !r.pattern) continue;
    if (r.caseSensitive) {
      out = out.split(r.pattern).join(r.replacement);
    } else {
      const escaped = r.pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(escaped, "gi"), r.replacement);
    }
  }
  return out;
}

export function PronunciationRulesPanel({
  inTauri,
  locale,
  isDark,
  onRulesChanged,
}: PronunciationRulesPanelProps) {
  const isZh = locale === "zh-CN";
  const [rules, setRules] = useState<PronunciationRule[]>([]);
  const [pattern, setPattern] = useState("");
  const [replacement, setReplacement] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [testInput, setTestInput] = useState(
    isZh
      ? "2025年用 Stripe 收了 $100，增长 15%，今天 28℃。"
      : "Using Stripe API with 100% uptime in 2026."
  );

  useEffect(() => {
    if (!inTauri) return;
    void getPronunciationRulesBridge()
      .then(setRules)
      .catch(() => {});
  }, [inTauri]);

  const persist = async (next: PronunciationRule[]) => {
    setRules(next);
    if (!inTauri) return;
    await savePronunciationRulesBridge(next);
    onRulesChanged?.();
  };

  const handleAddRule = async () => {
    const p = pattern.trim();
    if (!p) return;
    const nextRule: PronunciationRule = {
      id: `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      pattern: p,
      replacement: replacement.trim(),
      enabled: true,
      caseSensitive,
    };
    setPattern("");
    setReplacement("");
    await persist([nextRule, ...rules]);
  };

  const handleImportPreset = async (
    preset: Array<{ pattern: string; replacement: string; caseSensitive?: boolean }>
  ) => {
    const existingKeys = new Set(
      rules.map((r) => `${r.pattern.toLowerCase()}::${r.caseSensitive ? 1 : 0}`)
    );
    const toAdd: PronunciationRule[] = [];
    for (const item of preset) {
      const key = `${item.pattern.toLowerCase()}::${item.caseSensitive ? 1 : 0}`;
      if (existingKeys.has(key)) continue;
      toAdd.push({
        id: `r-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        pattern: item.pattern,
        replacement: item.replacement,
        enabled: true,
        caseSensitive: Boolean(item.caseSensitive),
      });
    }
    if (toAdd.length === 0) return;
    await persist([...rules, ...toAdd]);
  };

  const previewOutput = useMemo(
    () => applyPreviewRules(testInput, rules),
    [testInput, rules]
  );

  const cardCls = isDark
    ? "rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-article)]/80"
    : "rounded-xl border border-slate-200/90 bg-slate-50/75";

  const subtleBtnCls = isDark
    ? "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-teal-500/50 hover:text-[var(--text-primary)]"
    : "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition hover:border-teal-500/50 hover:text-slate-900";

  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
        {isZh
          ? "自定义朗读替换规则（支持微软 Edge TTS 与本地克隆音色）。仅影响实际朗读发音，不改动原文和字幕显示；修改后自动刷新缓存生效。"
          : "Define custom spoken pronunciation rules (works for both Microsoft Edge TTS and local cloned voices). Original Markdown and subtitles stay unchanged."}
      </p>

      {/* Preset Packs */}
      <div className={`${cardCls} p-3.5 flex flex-wrap items-center justify-between gap-2`}>
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
          <Sparkles className="h-3.5 w-3.5 text-teal-400" />
          <span>{isZh ? "一键导入常用规则包" : "Quick Preset Packs"}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleImportPreset(PRESET_DIGITS_AND_SYMBOLS)}
            className={subtleBtnCls}
          >
            {isZh ? "+ 逐位数字 0~9 与符号" : "+ Chinese Digits 0–9 & Symbols"}
          </button>
          <button
            type="button"
            onClick={() => void handleImportPreset(PRESET_TECH_TERMS)}
            className={subtleBtnCls}
          >
            {isZh ? "+ 常见英文词/品牌" : "+ Common Tech Terms"}
          </button>
        </div>
      </div>

      {/* Add New Rule Form */}
      <div className={`${cardCls} p-4 space-y-3`}>
        <div className="text-xs font-semibold text-[var(--text-primary)]">
          {isZh ? "新增发音规则" : "Add Pronunciation Rule"}
        </div>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input
            type="text"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleAddRule();
            }}
            placeholder={isZh ? "原词或字符（如：Stripe / 0 / 重庆）" : "Match text (e.g. Stripe, API)"}
            className="rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-teal-500/60"
          />
          <input
            type="text"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void handleAddRule();
            }}
            placeholder={isZh ? "实际读音（如：斯揣普 / 零 / 虫庆）" : "Spoken as (e.g. A P I)"}
            className="rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none focus:border-teal-500/60"
          />
          <button
            type="button"
            disabled={!pattern.trim()}
            onClick={() => void handleAddRule()}
            className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-500 disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            {isZh ? "添加" : "Add"}
          </button>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <input
            type="checkbox"
            checked={caseSensitive}
            onChange={(e) => setCaseSensitive(e.target.checked)}
            className="h-3.5 w-3.5 accent-teal-500"
          />
          <span>{isZh ? "区分英文字母大小写" : "Case sensitive"}</span>
        </label>
      </div>

      {/* Rules List */}
      <div className={`${cardCls} overflow-hidden`}>
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <BookOpenCheck className="h-3.5 w-3.5 text-teal-400" />
            {isZh ? `已配置规则 (${rules.length})` : `Active Rules (${rules.length})`}
          </span>
          {rules.length > 0 && (
            <button
              type="button"
              onClick={() => void persist([])}
              className="cursor-pointer text-[11px] text-rose-400 hover:underline"
            >
              {isZh ? "全部清空" : "Clear All"}
            </button>
          )}
        </div>

        {rules.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">
            {isZh
              ? "暂无自定义规则。本地克隆引擎已内置中文日期、年份、百分比与整数规范化；如需额外微调多音字、0~9 或专有名词，可在上方添加。"
              : "No custom rules yet. Built-in Chinese date/number normalization is already active for local voice cloning; add custom rules above anytime."}
          </div>
        ) : (
          <div className="max-h-56 divide-y divide-[var(--border-subtle)] overflow-y-auto">
            {rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-3 px-4 py-2 text-xs"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={r.enabled}
                    onChange={(e) =>
                      void persist(
                        rules.map((item) =>
                          item.id === r.id
                            ? { ...item, enabled: e.target.checked }
                            : item
                        )
                      )
                    }
                    className="h-3.5 w-3.5 shrink-0 accent-teal-500"
                  />
                  <span
                    className={`truncate font-mono ${
                      r.enabled
                        ? "text-[var(--text-primary)]"
                        : "line-through text-[var(--text-muted)]"
                    }`}
                  >
                    {r.pattern}
                  </span>
                  <span className="text-[var(--text-muted)]">→</span>
                  <span
                    className={`truncate font-medium ${
                      r.enabled ? "text-teal-400" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {r.replacement || (isZh ? "(静音忽略)" : "(omit)")}
                  </span>
                  {r.caseSensitive && (
                    <span className="rounded bg-[var(--bg-ctrl)] px-1.5 py-0.5 text-[9px] text-[var(--text-muted)]">
                      Aa
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void persist(rules.filter((item) => item.id !== r.id))
                  }
                  className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-rose-400"
                  title={isZh ? "删除" : "Delete"}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Preview */}
      <div className={`${cardCls} p-4 space-y-2`}>
        <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
          {isZh ? "实时效果测试（仅预览自定义规则替换）" : "Live Rule Preview"}
        </div>
        <input
          type="text"
          value={testInput}
          onChange={(e) => setTestInput(e.target.value)}
          className="w-full rounded-lg border border-[var(--border-ctrl)] bg-[var(--bg-ctrl)] px-3 py-1.5 text-xs text-[var(--text-primary)] outline-none"
        />
        <div className="rounded-lg border border-teal-500/25 bg-teal-500/5 px-3 py-2 text-xs text-[var(--text-primary)]">
          <span className="mr-1.5 text-[10px] font-medium text-teal-400">
            {isZh ? "实际朗读:" : "Spoken:"}
          </span>
          {previewOutput}
        </div>
      </div>
    </div>
  );
}
