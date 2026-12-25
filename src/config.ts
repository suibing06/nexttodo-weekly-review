// Settings for the weekly report, stored under one key.
import { normalizeReminderTime, normalizeReminderWeekday } from "./reminder.ts";
import type { ReportConfig } from "./week.ts";

export const CONFIG_KEY = "reviewConfig";

export const defaultConfig = (): ReportConfig => ({
  weekStart: "follow",
  scopeFolderId: null,
  tone: "formal",
  aiEnabled: false,
  autoReminder: false,
  reminderWeekday: 5,
  reminderTime: "18:00",
  showActive: false,
  showUncategorized: false,
  showFeedback: false,
  keepWeeks: 12,
});

/** Old or broken values fall back to the defaults; notifications are disabled where unsupported. */
export function normalizeConfig(raw: unknown, canNotify = true): ReportConfig {
  const fallback = defaultConfig();
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return fallback;
  const v = raw as Record<string, unknown>;
  const keep = v.keepWeeks === 4 || v.keepWeeks === 24 ? v.keepWeeks : 12;
  return {
    weekStart: v.weekStart === "monday" || v.weekStart === "sunday" ? v.weekStart : "follow",
    scopeFolderId: typeof v.scopeFolderId === "string" && v.scopeFolderId ? v.scopeFolderId : null,
    tone: v.tone === "concise" || v.tone === "casual" ? v.tone : "formal",
    aiEnabled: v.aiEnabled === true,
    autoReminder: canNotify && v.autoReminder === true,
    reminderWeekday: normalizeReminderWeekday(v.reminderWeekday),
    reminderTime: normalizeReminderTime(v.reminderTime),
    showActive: v.showActive === true,
    showUncategorized: v.showUncategorized === true,
    showFeedback: v.showFeedback === true,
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
