// Glue between nt and the pure engine: one read of data, one history probe, one storage write.
import { requestAiReview } from "./ai.ts";
import { readConfig } from "./config.ts";
import { findDelayedTaskIds, type HistoryReader } from "./delay.ts";
import { recordDiagnostics } from "./diag.ts";
import { logError, logEvent } from "./log.ts";
import { saveReport } from "./storage.ts";
import type { Lang } from "./text.ts";
import {
  buildReport,
  buildReportDetailed,
  markdownReport,
  resolveWeekStart,
  weekInfo,
  type CompletionLike,
  type FolderLike,
  type ReportConfig,
  type ReportDiagnostics,
  type ReportSource,
  type TaskLike,
  type WeekInfo,
  type WeekStart,
  type WeeklyReport,
} from "./week.ts";

export type LoadedSource = { source: ReportSource; weekStart: WeekStart; prefsWeekStart: string | null };

/** Keep the optional AI request bounded even when a week has thousands of tasks. */
export const MAX_AI_ITEMS = 200;
/** Delay analysis is optional; skip it for very large accounts and cap its wait time. */
export const MAX_DELAY_TASKS = 2000;
export const DELAY_TIMEOUT_MS = 1500;

const timeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
};

const weekStartSource = (config: ReportConfig, prefs: string | null): string => {
  if (config.weekStart === "follow") {
    return prefs === "sunday" || prefs === "monday" ? `跟随 NextTodo（${prefs === "sunday" ? "周日" : "周一"}）` : "跟随 NextTodo（未设置，按周一）";
  }
  return `设置固定（${config.weekStart === "sunday" ? "周日" : "周一"}）`;
};

const diagExtra = (
  config: ReportConfig,
  prefsWeekStart: string | null,
  trigger: string,
): Pick<ReportDiagnostics, "trigger" | "weekStartSource" | "prefsWeekStart" | "timeZone"> => ({
  trigger,
  weekStartSource: weekStartSource(config, prefsWeekStart),
  prefsWeekStart,
  timeZone: timeZone(),
});

/** Reads nt.data() once and resolves the week's first day (config override or NextTodo's own). */
export async function loadSource(config: ReportConfig, options: { delay?: boolean } = {}): Promise<LoadedSource> {
  const data = await nt.data();
  const folders = (data.folders ?? []) as unknown as FolderLike[];
  const prefsWeekStart = typeof data.prefs?.week_start === "string" ? data.prefs.week_start : null;
  const weekStart = resolveWeekStart(config.weekStart, prefsWeekStart);
  // A stale folder id should not silently skip history/delay; buildReport falls back to all tasks.
  const scopeExists = config.scopeFolderId !== null && config.scopeFolderId !== "" && folders.some((f) => f.id === config.scopeFolderId);
  let scopeLimited = scopeExists;
  const tasks = (data.tasks ?? []) as unknown as TaskLike[];
  const delayIds = new Set<string>();
  // Delay marks ("曾调整截止") are minor; never let a huge account or a slow/hung history call block
  // the whole report. The panel path already skips history entirely.
  if (options.delay !== false && !scopeLimited && tasks.length <= MAX_DELAY_TASKS) {
    try {
      const timeout = new Promise<Set<string>>((resolve) => setTimeout(() => resolve(new Set<string>()), DELAY_TIMEOUT_MS));
      const found = await Promise.race([findDelayedTaskIds(nt.history as HistoryReader), timeout]);
      for (const id of found) delayIds.add(id);
    } catch (error) {
      const code = error !== null && typeof error === "object" ? String((error as { code?: unknown }).code ?? "") : "";
      if (code === "forbidden") scopeLimited = true;
    }
  }
  return {
    source: {
      tasks,
      folders,
      completions: (data.completions ?? []) as unknown as CompletionLike[],
      delayIds,
    },
    weekStart,
    prefsWeekStart,
  };
}

/**
 * Generates, optionally asks AI once, saves once, and returns both the report and its Markdown.
 * `range` is used when regenerating a stored week; `now` is always the real generation time, so a
 * historical report's "today"/overdue never move back to the start of that week.
 */
export async function generateReport(
  config: ReportConfig,
  lang: Lang,
  options: { range?: WeekInfo; now?: Date; trigger?: "page" | "background" } = {},
): Promise<{ report: WeeklyReport; markdown: string; saved: boolean; saveError: string }> {
  const now = options.now ?? new Date();
  const { source, weekStart, prefsWeekStart } = await loadSource(config);
  const info = options.range ?? weekInfo(now, weekStart);
  const detailed = buildReportDetailed(source, info, config, null, null, now);
  const base = detailed.report;
  // Record why this calculation came out the way it did (title-free); the export includes it.
  await recordDiagnostics({ ...detailed.diagnostics, ...diagExtra(config, prefsWeekStart, options.trigger ?? "page") });
  let report = base;
  if (config.aiEnabled) {
    const input = JSON.stringify({
      week: info.label,
      totals: {
        completed: base.completed.length,
        active: base.active.length,
        next: base.next.length,
      },
      // Lists are capped; the totals above are always complete.
      completed: base.completed.slice(0, MAX_AI_ITEMS).map((x) => ({ folder: x.folder, title: x.title, date: x.date })),
      active: base.active.slice(0, MAX_AI_ITEMS).map((x) => ({ folder: x.folder, title: x.title, due: x.date, overdueDays: x.overdueDays })),
      next: base.next.slice(0, MAX_AI_ITEMS).map((x) => ({ folder: x.folder, title: x.title, due: x.date })),
    });
    const result = await requestAiReview(input, lang);
    if (!result.ok) void logEvent("warn", "ai", result.message);
    report = result.ok
      ? buildReport(source, info, config, result.review, null, now)
      : buildReport(source, info, config, null, result.message, now);
  }
  let saved = true;
  let saveError = "";
  try {
    await saveReport(report, config.keepWeeks);
  } catch (error) {
    // The caller shows "generated but not saved" via a toast, with the reason.
    saved = false;
    saveError = error instanceof Error ? error.message : String(error);
    void logError("report", error, "saveReport");
  }
  return { report, markdown: markdownReport(report, config.tone, config.showUncategorized, config.showActive), saved, saveError };
}

export async function markdownFor(report: WeeklyReport): Promise<string> {
  const config = await readConfig();
  return markdownReport(report, config.tone, config.showUncategorized, config.showActive);
}

/** Live panel numbers, independent of saved reports; also records the latest diagnostic. */
export async function currentWeekProgress(): Promise<{ done: number; total: number }> {
  const config = await readConfig();
  const { source, weekStart, prefsWeekStart } = await loadSource(config, { delay: false });
  const now = new Date();
  const detailed = buildReportDetailed(source, weekInfo(now, weekStart), config, null, null, now);
  await recordDiagnostics({ ...detailed.diagnostics, ...diagExtra(config, prefsWeekStart, "panel") });
  const report = detailed.report;
  return { done: report.progress?.done ?? report.completed.length, total: report.progress?.total ?? report.completed.length };
}
