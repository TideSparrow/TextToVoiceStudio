import type { LocaleCode } from "../i18n/locales";
import type { ScenarioCategory, ScenarioKind } from "./scenariosBridge";

export interface ScenarioDefinition {
  kind: ScenarioKind;
  category: Exclude<ScenarioCategory, "all">;
  tier: 1 | 2 | 3;
  exportProfile: string;
  accent: string;
  targetVersion: string;
  /** Only scenarios with a completed, user-approved Purpose-Built UI are set to true. */
  ready: boolean;
  titles: Record<LocaleCode, string>;
  subtitles: Record<LocaleCode, string>;
}

/**
 * Master registry of Route 2 scenarios.
 * Policy: A scenario only appears in Scenario Center once its dedicated studio is
 * implemented and explicitly approved by the maintainer (`ready: true`).
 */
export const SCENARIO_CATALOG: ScenarioDefinition[] = [
  {
    kind: "wechat-dialogue",
    category: "creation",
    tier: 1,
    exportProfile: "dialogue:wechat-dark",
    accent: "#2aae67",
    targetVersion: "v1.2.0",
    ready: true,
    titles: {
      en: "Chat Dialogue Studio",
      "zh-CN": "多皮肤聊天对话工坊",
      ja: "チャット対話スタジオ",
      ko: "채팅 대화 스튜디오",
      es: "Estudio de Diálogo Chat",
      fr: "Studio Dialogue Chat",
    },
    subtitles: {
      en: "WeChat / iMessage / QQ / Slack / Discord skins · Instant bubble audition",
      "zh-CN": "微信 / iMessage / QQ / Slack / Discord 6 套皮肤 · 气泡即时试听",
      ja: "WeChat / iMessage / QQ / Slack / Discord 6種スキン · 即時試聴",
      ko: "WeChat / iMessage / QQ / Slack / Discord 6종 스킨 · 즉시 미리듣기",
      es: "6 temas (WeChat / iMessage / QQ / Slack / Discord) · Audición instantánea",
      fr: "6 thèmes (WeChat / iMessage / QQ / Slack / Discord) · Écoute instantanée",
    },
  },
];

export function getReadyScenarios(): ScenarioDefinition[] {
  return SCENARIO_CATALOG.filter((s) => s.ready);
}

export function getScenarioDefinition(kind: string): ScenarioDefinition | undefined {
  return SCENARIO_CATALOG.find((s) => s.kind === kind && s.ready);
}
