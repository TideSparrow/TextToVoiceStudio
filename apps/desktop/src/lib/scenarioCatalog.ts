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
export const SCENARIO_CATALOG: ScenarioDefinition[] = [];

export function getReadyScenarios(): ScenarioDefinition[] {
  return SCENARIO_CATALOG.filter((s) => s.ready);
}

export function getScenarioDefinition(kind: string): ScenarioDefinition | undefined {
  return SCENARIO_CATALOG.find((s) => s.kind === kind && s.ready);
}
