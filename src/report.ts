// Glue between nt and the pure engine: one read of data, one history probe, one storage write.
import { requestAiReview } from "./ai.ts";
import { readConfig } from "./config.ts";
import { findDelayedTaskIds, type HistoryReader } from "./delay.ts";
import { saveReport } from "./storage.ts";
import type { Lang } from "./text.ts";
import {
  buildReport,
  markdownReport,
  resolveWeekStart,
  weekInfo,
  type CompletionLike,
  type FolderLike,
  type ReportConfig,
  type ReportSource,
  type TaskLike,
  type WeekInfo,
  type WeekStart,
  type WeeklyReport,
} from "./week.ts";

export type LoadedSource = { source: ReportSource; weekStart: WeekStart };

/** Keep the optional AI request bounded even when a week has thousands of tasks. */
export const MAX_AI_ITEMS = 200;

/** Reads nt.data() once and resolves the week's first day (config override or NextTodo's own). */
export async function loadSource(config: ReportConfig, options: { delay?: boolean } = {}): Promise<LoadedSource> {
  const data = await nt.data();
  const weekStart = resolveWeekStart(config.weekStart, data.prefs?.week_start);
  let scopeLimited = config.scopeFolderId !== null;
  const delayIds = new Set<string>();
  if (options.delay !== false && !scopeLimited) {
    try {
      const found = await findDelayedTaskIds(nt.history as HistoryReader);
      for (const id of found) delayIds.add(id);
    } catch (error) {
      const code = error !== null && typeof error === "object" ? String((error as { code?: unknown }).code ?? "") : "";
      if (code === "forbidden") scopeLimited = true;
    }
  }
  return {
    source: {
      tasks: (data.tasks ?? []) as unknown as TaskLike[],
      folders: (data.folders ?? []) as unknown as FolderLike[],
      completions: (data.completions ?? []) as unknown as CompletionLike[],
      delayIds,
    },
    weekStart,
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
  options: { range?: WeekInfo; now?: Date } = {},
): Promise<{ report: WeeklyReport; markdown: string; saved: boolean; saveError: string }> {
  const now = options.now ?? new Date();
  const { source, weekStart } = await loadSource(config);
  const info = options.range ?? weekInfo(now, weekStart);
  const base = buildReport(source, info, config, null, null, now);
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
    report = result.ok
      ? buildReport(source, info, config, result.review, null, now)
      : buildReport(source, info, config, null, result.message, now);
    report.scopeLimited = base.scopeLimited;
  }
  let saved = true;
  let saveError = "";
  try {
    await saveReport(report, config.keepWeeks);
  } catch (error) {
    // The caller shows "generated but not saved" via a toast, with the reason.
    saved = false;
    saveError = error instanceof Error ? error.message : String(error);
  }
  return { report, markdown: markdownReport(report, config.tone, config.showUncategorized, config.showActive), saved, saveError };
}

export async function markdownFor(report: WeeklyReport): Promise<string> {
  const config = await readConfig();
  return markdownReport(report, config.tone, config.showUncategorized, config.showActive);
}

/** Live panel numbers, independent of saved reports. */
export async function currentWeekProgress(): Promise<{ done: number; total: number }> {
  const config = await readConfig();
  const { source, weekStart } = await loadSource(config, { delay: false });
  const now = new Date();
  const report = buildReport(source, weekInfo(now, weekStart), config, null, null, now);
  return { done: report.progress?.done ?? report.completed.length, total: report.progress?.total ?? report.completed.length };
}
