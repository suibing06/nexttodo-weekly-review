// Glue between nt and the pure engine: one read of data, one history probe, one storage write.
import { requestAiReview } from "./ai.ts";
import { readConfig } from "./config.ts";
import { findDelayedTaskIds, type HistoryReader } from "./delay.ts";
import { readHistory, saveReport } from "./storage.ts";
import type { Lang } from "./text.ts";
import {
  buildReport,
  markdownReport,
  weekInfo,
  type CompletionLike,
  type FolderLike,
  type ReportConfig,
  type ReportSource,
  type TaskLike,
  type WeekInfo,
  type WeeklyReport,
} from "./week.ts";

export async function loadSource(config: ReportConfig): Promise<{ source: ReportSource; scopeLimited: boolean }> {
  const data = await nt.data();
  let scopeLimited = config.scopeFolderId !== null;
  const delayIds = new Set<string>();
  if (!scopeLimited) {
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
    scopeLimited,
  };
}

/** Generates, optionally asks AI once, saves once, and returns both the report and its Markdown. */
export async function generateReport(
  config: ReportConfig,
  lang: Lang,
  date: Date = new Date(),
  range?: WeekInfo,
): Promise<{ report: WeeklyReport; markdown: string; saved: boolean; saveError: string }> {
  // An explicit range is used when regenerating a stored report, so the exact week is preserved.
  const info = range ?? weekInfo(date, config.weekStart);
  const { source, scopeLimited } = await loadSource(config);
  const base = buildReport(source, info, config, null, null, date);
  let report = base;
  if (config.aiEnabled) {
    const input = JSON.stringify({
      week: info.label,
      completed: base.completed.map((x) => ({ folder: x.folder, title: x.title, date: x.date })),
      active: base.active.map((x) => ({ folder: x.folder, title: x.title, due: x.date, overdueDays: x.overdueDays })),
      next: base.next.map((x) => ({ folder: x.folder, title: x.title, due: x.date })),
    });
    const result = await requestAiReview(input, lang);
    report = result.ok
      ? buildReport(source, info, config, result.review, null, date)
      : buildReport(source, info, config, null, result.message, date);
    report.scopeLimited = scopeLimited;
  } else {
    report.scopeLimited = scopeLimited;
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
  return { report, markdown: markdownReport(report, config.tone, config.showUncategorized), saved, saveError };
}

export async function markdownFor(report: WeeklyReport): Promise<string> {
  const config = await readConfig();
  return markdownReport(report, config.tone, config.showUncategorized);
}

export async function currentWeekReport(): Promise<WeeklyReport | null> {
  const history = await readHistory();
  const info = weekInfo(new Date(), (await readConfig()).weekStart);
  return history.find((r) => r.key === info.key) ?? null;
}
