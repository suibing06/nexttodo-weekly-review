// Settings for the weekly report, stored under one key.
import type { ReportConfig } from "./week.ts";

export const CONFIG_KEY = "reviewConfig";

export const defaultConfig = (): ReportConfig => ({
  weekStart: "monday",
  scopeFolderId: null,
  tone: "formal",
  aiEnabled: false,
  autoReminder: false,
  showNow: false,
  showActive: false,
  showUncategorized: false,
  keepWeeks: 12,
});

/** Old or broken values fall back to the defaults; notifications are disabled where unsupported. */
export function normalizeConfig(raw: unknown, canNotify = true): ReportConfig {
  const fallback = defaultConfig();
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return fallback;
  const v = raw as Record<string, unknown>;
  const keep = v.keepWeeks === 4 || v.keepWeeks === 24 ? v.keepWeeks : 12;
  return {
    weekStart: v.weekStart === "sunday" ? "sunday" : "monday",
    scopeFolderId: typeof v.scopeFolderId === "string" && v.scopeFolderId ? v.scopeFolderId : null,
    tone: v.tone === "concise" || v.tone === "casual" ? v.tone : "formal",
    aiEnabled: v.aiEnabled === true,
    autoReminder: canNotify && v.autoReminder === true,
    showNow: v.showNow === true,
    showActive: v.showActive === true,
    showUncategorized: v.showUncategorized === true,
    keepWeeks: keep as 4 | 12 | 24,
  };
}

export async function readConfig(): Promise<ReportConfig> {
  try {
    return normalizeConfig(await nt.storage.get(CONFIG_KEY), nt.context.can.notify);
  } catch {
    return defaultConfig();
  }
}

export async function writeConfig(config: ReportConfig): Promise<void> {
  await nt.storage.set(CONFIG_KEY, config);
}
