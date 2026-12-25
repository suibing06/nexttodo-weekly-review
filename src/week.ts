// Pure weekly-report engine: local-week ranges, completion stats, Markdown and retention.
// No `nt`, no DOM, no writes — safe to unit test.
import type { Lang } from "./text.ts";

export type WeekStart = "monday" | "sunday";
/** `follow` means the same first day the NextTodo account uses. */
export type WeekStartChoice = "follow" | WeekStart;
export type Tone = "formal" | "concise" | "casual";

export type ReportConfig = {
  weekStart: WeekStartChoice;
  scopeFolderId: string | null;
  tone: Tone;
  aiEnabled: boolean;
  autoReminder: boolean;
  /** ISO weekday of the weekly reminder: Monday = 1 … Sunday = 7 (Friday by default). */
  reminderWeekday: number;
  /** Local `HH:MM` of the weekly reminder (18:00 by default). */
  reminderTime: string;
  /** Show the "in progress / overdue" card, its two top numbers and its Markdown section; off by default. */
  showActive: boolean;
  /** Prefix uncategorized tasks with 【未分类】 in copied Markdown; off by default. */
  showUncategorized: boolean;
  /** Show the "Error log & feedback" block on the report page only; off by default. */
  showFeedback: boolean;
  keepWeeks: 4 | 12 | 24;
};

export type TaskLike = {
  id: string;
  /** NextTodo's task number, when present; only used in diagnostics. */
  number?: number;
  title: string;
  folder_id: string | null;
  done_at: number | null;
  dropped: boolean;
  /** `repeat` is present while the task currently repeats; `date` is always set. */
  due: { date: string; repeat?: unknown } | null;
  created_at: number;
};
export type FolderLike = { id: string; name: string; parent_id: string | null };
export type CompletionLike = {
  task_id: string;
  done: string;
  /** The occurrence's due date; with `again` it identifies the completion that ended a repeat. */
  due?: string;
  again?: number;
  deleted?: boolean;
};
export type ReportSource = {
  tasks: TaskLike[];
  folders: FolderLike[];
  completions: CompletionLike[];
  /** Task ids whose deadline was changed, from nt.history(); empty when history is unavailable. */
  delayIds?: ReadonlySet<string>;
};

export type ReportLine = {
  folder: string;
  title: string;
  date?: string;
  overdueDays?: number;
  delayed?: boolean;
  /** Task id, used for the AI payload and delay marks. */
  taskId?: string;
};
export type AiReview = {
  summary: string;
  highlights: string[];
  risks: string[];
  next_focus: string[];
};
/** The pinned panel's numbers: `done` / `total`. */
export type WeekProgress = {
  /** Completion records (or plain done_at finishes) inside this week. */
  done: number;
  /** Unfinished tasks whose current due date falls inside this week. */
  due: number;
  /** done + due. */
  total: number;
};
/** Full counts before any history-storage trimming. */
export type ReportTotals = {
  completed: number;
  active: number;
  overdue: number;
  next: number;
};
export type WeeklyReport = {
  key: string;
  label: string;
  startKey: string;
  endKey: string;
  /** Every completion in the week, one row per completion; never merged. */
  completed: ReportLine[];
  /** Every unfinished task (not dropped) created before the week ends. */
  active: ReportLine[];
  /** Unfinished tasks due next week. */
  next: ReportLine[];
  scopeLimited: boolean;
  ai: AiReview | null;
  aiError: string | null;
  generatedAt: number;
  /** Panel fraction; old saved reports may not have it. */
  progress?: WeekProgress;
  /** Full counts; old saved reports may not have it. */
  totals?: ReportTotals;
  /** True when a history copy kept only part of the rows to stay under the storage budget. */
  trimmed?: boolean;
};

export type WeekInfo = { key: string; label: string; startKey: string; endKey: string; nextKey: string };

/** A small, title-free diagnostic sample (task numbers/dates/reasons only). */
export type DiagSample = {
  number?: number;
  id?: string;
  date?: string;
  due?: string;
  reason?: string;
  source?: string;
};
/** Why the counts came out the way they did; exported for bug reports, never sent automatically. */
export type ReportDiagnostics = {
  key: string;
  startKey: string;
  endKey: string;
  today: string;
  config: {
    weekStart: string;
    scopeFolderId: string | null;
    scopeFolderExists: boolean;
    scopeEffective: "all" | "folder" | "folder-missing";
    showActive: boolean;
    keepWeeks: number;
  };
  inputs: {
    tasks: number;
    folders: number;
    completions: number;
    doneAtTasks: number;
    droppedTasks: number;
    repeatingTasks: number;
    deletedCompletions: number;
  };
  completed: { count: number; byRecord: number; byDoneAt: number; sample: DiagSample[] };
  active: { count: number; dueInWeek: number; overdue: number; sample: DiagSample[] };
  next: { count: number; sample: DiagSample[] };
  progress: { done: number; due: number; total: number };
  excluded: {
    completionRecords: { deleted: number; outOfRange: number; missingTask: number; outOfScope: number };
    doneAt: { dropped: number; endingRecord: number; outOfRange: number; outOfScope: number; counted: number };
    unfinished: { dropped: number; hasDoneAt: number; createdAfterEnd: number; outOfScope: number; counted: number };
    nextTasks: { dropped: number; hasDoneAt: number; dueNotNextWeek: number; outOfScope: number; counted: number };
  };
  excludedSample: DiagSample[];
  /** Added by report.ts when recording. */
  trigger?: string;
  weekStartSource?: string;
  prefsWeekStart?: string | null;
  timeZone?: string;
};

const pad = (n: number): string => String(n).padStart(2, "0");
export const dateKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localDate = (key: string): Date => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
};
const addDays = (key: string, days: number): string => {
  const d = localDate(key);
  d.setDate(d.getDate() + days);
  return dateKey(d);
};
const short = (key: string): string => {
  const [, m, d] = key.split("-");
  return `${Number(m)}/${Number(d)}`;
};

/** The week's first day: an explicit setting wins; `follow` takes NextTodo's own first day. */
export function resolveWeekStart(choice: WeekStartChoice, nextTodoWeekStart?: string | null): WeekStart {
  if (choice === "monday" || choice === "sunday") return choice;
  return nextTodoWeekStart === "sunday" ? "sunday" : "monday";
}

/** ISO week key (2026-W51) plus a local range starting on Monday or Sunday. */
export function weekInfo(date: Date, weekStart: WeekStart = "monday"): WeekInfo {
  const today = localDate(dateKey(date));
  const mondayBack = (today.getDay() + 6) % 7; // Monday = 0
  const monday = new Date(today);
  monday.setDate(monday.getDate() - mondayBack);
  const mondayKey = dateKey(monday);
  // The range start follows the chosen first day and always contains today.
  const back = weekStart === "sunday" ? today.getDay() : mondayBack;
  const start = new Date(today);
  start.setDate(start.getDate() - back);
  const startKey = dateKey(start);
  const endKey = addDays(startKey, 7);
  // ISO year/week come from the Thursday of the ISO week, independent of the chosen start day.
  const thursday = localDate(addDays(mondayKey, 3));
  const jan1 = new Date(thursday.getFullYear(), 0, 1, 12);
  const week = 1 + Math.floor((thursday.getTime() - jan1.getTime()) / 604800000);
  const year = thursday.getFullYear();
  return {
    key: `${year}-W${pad(week)}`,
    label: `${year}-W${pad(week)}（${short(startKey)} - ${short(addDays(endKey, -1))}）`,
    startKey,
    endKey,
    nextKey: addDays(endKey, 7),
  };
}

/** Rebuilds a saved report's exact range, so "regenerate" never drifts into the neighbouring week. */
export function weekInfoFromReport(report: WeeklyReport): WeekInfo {
  return {
    key: report.key,
    label: report.label,
    startKey: report.startKey,
    endKey: report.endKey,
    nextKey: addDays(report.endKey, 7),
  };
}

function descendants(folders: FolderLike[], root: string): Set<string> {
  const ids = new Set([root]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of folders) {
      if (f.parent_id && ids.has(f.parent_id) && !ids.has(f.id)) {
        ids.add(f.id);
        changed = true;
      }
    }
  }
  return ids;
}

const inScope = (task: TaskLike, scope: Set<string> | null): boolean =>
  scope === null || (task.folder_id !== null && scope.has(task.folder_id));

function folderOf(id: string | null, names: Map<string, string>): string {
  return id ? names.get(id) ?? "未分类" : "未分类";
}

const daysBetween = (fromKey: string, toKey: string): number =>
  Math.round((localDate(toKey).getTime() - localDate(fromKey).getTime()) / 86400000);

const SAMPLE_LIMIT = 30;

/** Builds the structured report. All dates are local `YYYY-MM-DD` strings. */
export function buildReport(
  source: ReportSource,
  info: WeekInfo,
  config: ReportConfig,
  ai: AiReview | null = null,
  aiError: string | null = null,
  now: Date = new Date(),
): WeeklyReport {
  return buildReportDetailed(source, info, config, ai, aiError, now).report;
}

/**
 * Builds the report plus a title-free diagnostics snapshot explaining the counting:
 * config/scope, input totals, output counts and why records/tasks were excluded.
 */
export function buildReportDetailed(
  source: ReportSource,
  info: WeekInfo,
  config: ReportConfig,
  ai: AiReview | null = null,
  aiError: string | null = null,
  now: Date = new Date(),
): { report: WeeklyReport; diagnostics: ReportDiagnostics } {
  const names = new Map(source.folders.map((f) => [f.id, f.name] as const));
  const tasks = new Map(source.tasks.map((t) => [t.id, t] as const));
  const delayIds = source.delayIds ?? new Set<string>();
  const today = dateKey(now);
  const endMs = localDate(info.endKey).getTime();

  // A folder scope pointing at a deleted folder used to exclude every task (0 / 0, nothing counted).
  // Fall back to all tasks in that case, and say so in the diagnostics.
  const scopeConfigured = config.scopeFolderId !== null && config.scopeFolderId !== "";
  const scopeFolderExists = scopeConfigured && source.folders.some((f) => f.id === config.scopeFolderId);
  const scope = scopeFolderExists && config.scopeFolderId ? descendants(source.folders, config.scopeFolderId) : null;
  const scopeEffective: ReportDiagnostics["config"]["scopeEffective"] = scopeFolderExists
    ? "folder"
    : scopeConfigured
      ? "folder-missing"
      : "all";

  const excluded: ReportDiagnostics["excluded"] = {
    completionRecords: { deleted: 0, outOfRange: 0, missingTask: 0, outOfScope: 0 },
    doneAt: { dropped: 0, endingRecord: 0, outOfRange: 0, outOfScope: 0, counted: 0 },
    unfinished: { dropped: 0, hasDoneAt: 0, createdAfterEnd: 0, outOfScope: 0, counted: 0 },
    nextTasks: { dropped: 0, hasDoneAt: 0, dueNotNextWeek: 0, outOfScope: 0, counted: 0 },
  };
  const completedSample: DiagSample[] = [];
  const activeSample: DiagSample[] = [];
  const nextSample: DiagSample[] = [];
  const excludedSample: DiagSample[] = [];
  const sample = (list: DiagSample[], item: DiagSample): void => {
    if (list.length < SAMPLE_LIMIT) list.push(item);
  };
  const taskRef = (t: TaskLike): { number?: number; id: string } => (t.number !== undefined ? { number: t.number, id: t.id.slice(0, 8) } : { id: t.id.slice(0, 8) });
  const excludedRef = (reason: string, task: TaskLike, extra: Partial<DiagSample> = {}): DiagSample =>
    ({ ...taskRef(task), reason, ...extra });

  const completed: ReportLine[] = [];
  // Mirrors NextTodo's own recap (apps/web/src/domain/recap.ts, crates/core/src/recap.rs):
  // 1) every non-deleted completion record of a live, in-scope task counts on its `done` day;
  // 2) a task's `done_at` also counts once unless its final completion is already represented by
  //    its ending record — the latest-`again` completion whose `due` equals the task's current due
  //    date. That is how a task that ended a repeat is counted once per occurrence, not twice.
  const byTask = new Map<string, CompletionLike[]>();
  for (const c of source.completions) {
    const list = byTask.get(c.task_id);
    if (list) list.push(c);
    else byTask.set(c.task_id, [c]);
  }
  const endingRecord = (task: TaskLike): CompletionLike | undefined => {
    if (task.done_at === null || task.dropped) return undefined;
    const due = task.due?.date;
    if (!due) return undefined;
    let best: CompletionLike | undefined;
    for (const r of byTask.get(task.id) ?? []) {
      if (r.due === due && (!best || (r.again ?? 0) > (best.again ?? 0))) best = r;
    }
    return best?.deleted === true ? undefined : best;
  };

  let byRecord = 0;
  for (const c of source.completions) {
    // Deleted completion records are kept by the host so the next occurrence keeps its number;
    // they are not counted as finished work.
    if (c.deleted === true) {
      excluded.completionRecords.deleted++;
      const owner = tasks.get(c.task_id);
      sample(excludedSample, {
        ...(owner ? taskRef(owner) : { id: c.task_id.slice(0, 8) }),
        date: c.done,
        due: c.due,
        reason: "completion-deleted",
      });
      continue;
    }
    if (c.done < info.startKey || c.done >= info.endKey) {
      excluded.completionRecords.outOfRange++;
      continue;
    }
    const t = tasks.get(c.task_id);
    // A record of a deleted task is not part of the current data.
    if (!t) {
      excluded.completionRecords.missingTask++;
      sample(excludedSample, { id: c.task_id.slice(0, 8), date: c.done, due: c.due, reason: "task-missing" });
      continue;
    }
    if (!inScope(t, scope)) {
      excluded.completionRecords.outOfScope++;
      sample(excludedSample, excludedRef("completion-out-of-scope", t, { date: c.done, due: c.due }));
      continue;
    }
    byRecord++;
    completed.push({ folder: folderOf(t.folder_id, names), title: t.title, date: c.done });
    sample(completedSample, { ...taskRef(t), date: c.done, source: "completion" });
  }
  for (const task of source.tasks) {
    if (task.done_at === null) continue;
    if (task.dropped) {
      excluded.doneAt.dropped++;
      continue;
    }
    if (endingRecord(task)) {
      excluded.doneAt.endingRecord++;
      sample(excludedSample, excludedRef("ending-record-dedupe", task, { date: dateKey(new Date(task.done_at)), due: task.due?.date }));
      continue;
    }
    const done = dateKey(new Date(task.done_at));
    if (done < info.startKey || done >= info.endKey) {
      excluded.doneAt.outOfRange++;
      continue;
    }
    if (!inScope(task, scope)) {
      excluded.doneAt.outOfScope++;
      sample(excludedSample, excludedRef("done_at-out-of-scope", task, { date: done, due: task.due?.date }));
      continue;
    }
    excluded.doneAt.counted++;
    completed.push({ folder: folderOf(task.folder_id, names), title: task.title, date: done });
    sample(completedSample, { ...taskRef(task), date: done, source: "done_at" });
  }
  completed.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || a.title.localeCompare(b.title));

  const active: ReportLine[] = [];
  for (const task of source.tasks) {
    if (task.dropped) {
      excluded.unfinished.dropped++;
      continue;
    }
    if (task.done_at !== null) {
      excluded.unfinished.hasDoneAt++;
      continue;
    }
    if (!(task.created_at < endMs)) {
      excluded.unfinished.createdAfterEnd++;
      continue;
    }
    if (!inScope(task, scope)) {
      excluded.unfinished.outOfScope++;
      sample(excludedSample, excludedRef("unfinished-out-of-scope", task, { date: task.due?.date }));
      continue;
    }
    excluded.unfinished.counted++;
    const due = task.due?.date;
    const overdue = due && due < today ? daysBetween(due, today) : undefined;
    active.push({
      folder: folderOf(task.folder_id, names),
      title: task.title,
      date: due,
      overdueDays: overdue,
      delayed: delayIds.has(task.id),
      taskId: task.id,
    });
    sample(activeSample, {
      ...taskRef(task),
      date: due,
      reason: overdue ? "overdue" : due && due >= info.startKey && due < info.endKey ? "due-this-week" : due ? "due-later" : "no-due",
    });
  }
  active.sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.title.localeCompare(b.title));

  const next: ReportLine[] = [];
  for (const task of source.tasks) {
    if (task.dropped) {
      excluded.nextTasks.dropped++;
      continue;
    }
    if (task.done_at !== null) {
      excluded.nextTasks.hasDoneAt++;
      continue;
    }
    const due = task.due?.date;
    if (!(due && due >= info.endKey && due < info.nextKey)) {
      excluded.nextTasks.dueNotNextWeek++;
      continue;
    }
    if (!inScope(task, scope)) {
      excluded.nextTasks.outOfScope++;
      continue;
    }
    excluded.nextTasks.counted++;
    next.push({ folder: folderOf(task.folder_id, names), title: task.title, date: due });
    sample(nextSample, { ...taskRef(task), date: due });
  }
  next.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || a.title.localeCompare(b.title));

  // Panel denominator: completions this week + unfinished tasks whose current due date falls in
  // this week. Overdue items from earlier weeks are left out; they live in the unfinished card.
  const dueThisWeek = active.filter((l) => l.date && l.date >= info.startKey && l.date < info.endKey).length;
  const progress: WeekProgress = { done: completed.length, due: dueThisWeek, total: completed.length + dueThisWeek };
  const totals: ReportTotals = {
    completed: completed.length,
    active: active.length,
    overdue: active.filter((l) => (l.overdueDays ?? 0) > 0).length,
    next: next.length,
  };

  const report: WeeklyReport = {
    key: info.key,
    label: info.label,
    startKey: info.startKey,
    endKey: info.endKey,
    completed,
    active,
    next,
    scopeLimited: scope !== null,
    ai,
    aiError,
    generatedAt: now.getTime(),
    progress,
    totals,
  };
  const diagnostics: ReportDiagnostics = {
    key: info.key,
    startKey: info.startKey,
    endKey: info.endKey,
    today,
    config: {
      weekStart: config.weekStart,
      scopeFolderId: config.scopeFolderId,
      scopeFolderExists,
      scopeEffective,
      showActive: config.showActive,
      keepWeeks: config.keepWeeks,
    },
    inputs: {
      tasks: source.tasks.length,
      folders: source.folders.length,
      completions: source.completions.length,
      doneAtTasks: source.tasks.filter((t) => t.done_at !== null).length,
      droppedTasks: source.tasks.filter((t) => t.dropped).length,
      repeatingTasks: source.tasks.filter((t) => Boolean(t.due?.repeat)).length,
      deletedCompletions: source.completions.filter((c) => c.deleted === true).length,
    },
    completed: { count: completed.length, byRecord, byDoneAt: excluded.doneAt.counted, sample: completedSample },
    active: { count: active.length, dueInWeek: dueThisWeek, overdue: totals.overdue, sample: activeSample },
    next: { count: next.length, sample: nextSample },
    progress,
    excluded,
    excludedSample,
  };
  return { report, diagnostics };
}

const HEADINGS: Record<Tone, [string, string, string, string]> = {
  formal: ["本周完成", "进行中", "下周计划", "复盘（AI 生成）"],
  concise: ["完成", "进行中", "下周", "复盘"],
  casual: ["这周做完了", "还在做", "下周要做", "AI 复盘"],
};

const NUMERALS = ["", "一", "二", "三", "四", "五"];

/**
 * Renders the Markdown report. Without `showActive` the "in progress / overdue" section is left
 * out and the remaining sections are renumbered (本周完成 / 下周计划 / 复盘).
 */
export function markdownReport(
  r: WeeklyReport,
  tone: Tone = "formal",
  showUncategorized: boolean = false,
  showActive: boolean = false,
): string {
  const [done, doing, planning, review] = HEADINGS[tone] ?? HEADINGS.formal;
  const doneCount = r.totals?.completed ?? r.completed.length;
  const doingCount = r.totals?.active ?? r.active.length;
  const nextCount = r.totals?.next ?? r.next.length;
  const line = (item: ReportLine, kind: "done" | "active" | "next"): string => {
    // Uncategorized is noise in copied text; only add its folder tag when explicitly asked.
    const tag = item.folder === "未分类" && !showUncategorized ? item.title : `【${item.folder}】${item.title}`;
    if (kind === "done") return `- ${tag}（${short(item.date ?? r.endKey)}）`;
    if (kind === "next") return `- ${tag}（截止 ${short(item.date ?? r.endKey)}）`;
    const parts = [`截止 ${short(item.date ?? r.endKey)}`];
    if (item.overdueDays) parts.push(`逾期 ${item.overdueDays} 天`);
    if (item.delayed) parts.push("曾调整截止");
    return `- ${tag}（${parts.join("，")}）`;
  };
  let ai = "（未启用 AI 复盘）";
  if (r.aiError) ai = `（AI 复盘失败：${r.aiError}，已保留模板）`;
  else if (r.ai) {
    ai = [
      r.ai.summary,
      ...(r.ai.highlights.length ? ["", "亮点", ...r.ai.highlights.map((x) => `- ${x}`)] : []),
      ...(r.ai.risks.length ? ["", "风险", ...r.ai.risks.map((x) => `- ${x}`)] : []),
      ...(r.ai.next_focus.length ? ["", "下周重点", ...r.ai.next_focus.map((x) => `- ${x}`)] : []),
    ].join("\n");
  }
  const trimParts = [`完成 ${doneCount} 条`, ...(showActive ? [`进行中 ${doingCount} 条`] : []), `下周 ${nextCount} 条`];
  const trimNote = r.trimmed
    ? [`> 历史存档只保留了部分条目（${trimParts.join("、")}）；点「重新生成」可得到完整内容。`, ""]
    : [];
  const out: string[] = [`# 周报 | ${r.label}`, "", ...trimNote];
  let n = 1;
  out.push(`## ${NUMERALS[n++]}、${done}（${doneCount}）`);
  out.push(...(r.completed.length ? r.completed.map((x) => line(x, "done")) : ["暂无记录"]));
  if (showActive) {
    out.push("", `## ${NUMERALS[n++]}、${doing}（${doingCount}）`);
    out.push(...(r.active.length ? r.active.map((x) => line(x, "active")) : ["暂无"]));
  }
  out.push("", `## ${NUMERALS[n++]}、${planning}（${nextCount}）`);
  out.push(...(r.next.length ? r.next.map((x) => line(x, "next")) : ["暂无"]));
  out.push("", `## ${NUMERALS[n++]}、${review}`, ai);
  return out.join("\n");
}

/** Keeps only the newest `keepWeeks` week keys, oldest first for removal. */
export function expireWeeks(keys: string[], keep: number): string[] {
  const weekKeys = keys.filter((k) => /^\d{4}-W\d{2}$/.test(k)).sort().reverse();
  return weekKeys.slice(keep);
}

// ---------------------------------------------------------------------------
// Human-facing card data. No Markdown symbols, no field names, no API words.
// ---------------------------------------------------------------------------

export type CardSummary = {
  headline: string;
  good: string;
  next: string;
  completed: number;
  active: number;
  overdue: number;
};

type TitleCount = { title: string; count: number };

/** Exact titles only — never strips brackets or merges different tasks. */
function countTitles(lines: readonly ReportLine[]): TitleCount[] {
  const map = new Map<string, number>();
  for (const line of lines) map.set(line.title, (map.get(line.title) ?? 0) + 1);
  return [...map].map(([title, count]) => ({ title, count })).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
}

/** Turns the structured week into three short, human sentences, in the interface language. */
export function cardSummary(report: WeeklyReport, lang: Lang = "zh"): CardSummary {
  const completed = report.totals?.completed ?? report.completed.length;
  const active = report.totals?.active ?? report.active.length;
  const today = dateKey(new Date(report.generatedAt));
  const overdue = report.totals?.overdue ?? report.active.filter((l) => (l.overdueDays ?? 0) > 0).length;
  const urgent = report.active
    .filter((l) => {
      if (!l.date) return false;
      const due = l.overdueDays ?? 0;
      return due > 0 || (l.date >= today && daysBetween(today, l.date) <= 3);
    })
    .sort((a, b) => (b.overdueDays ?? 0) - (a.overdueDays ?? 0) || (a.date ?? "").localeCompare(b.date ?? ""));
  const counts = countTitles(report.completed);
  const top = counts[0];
  const second = counts[1];
  const quietCount = active - urgent.length;
  const en = lang === "en";

  const headline = top
    ? en
      ? overdue > 0
        ? `Most of this week went to "${top.title}". The pace held, but a few things are still open.`
        : `Most of this week went to "${top.title}", and things moved along smoothly.`
      : overdue > 0
        ? `这周主要花在「${top.title}」上，节奏还在，但有几件事一直没收口。`
        : `这周主要花在「${top.title}」上，事情推进得比较顺。`
    : en
      ? "Not much was recorded this week. Sort out the few things in front of you first."
      : "这周记录不多，先把眼前几件事理顺就好。";

  const good = top
    ? en
      ? `${completed} items were completed this week, and "${top.title}" took ${top.count} ${top.count === 1 ? "time" : "times"} — the biggest chunk of time.${second ? ` "${second.title}" kept up too.` : ""} Nothing got stuck; things moved forward one by one.`
      : `本周完成 ${completed} 项，其中「${top.title}」做了 ${top.count} 次，是最花时间的一块。${second ? `「${second.title}」也一直没落下。` : ""}整体没有卡住，事情是一件件往前走的。`
    : en
      ? "Few completions were recorded this week; the work may still be in progress. Finish the most important one and the rhythm will come back."
      : "这周没有留下多少完成记录，可能是事情都还压在进行中。先把最要紧的那件做完，节奏就会回来。";

  const focus = urgent[0]?.title ?? top?.title ?? (en ? "the nearest task at hand" : "手头最近的一件事");
  const nextParts = en
    ? [
        `Start with the ${overdue} overdue items and the ones due soon, so they stop weighing on you.`,
        `If "${focus}" continues, set aside a fixed block of time for it.`,
        quietCount > 0
          ? `${quietCount} more items are in progress. Don't spread them all out — pick the two most urgent first.`
          : "The rest can follow your own pace.",
      ]
    : [
        `下周先把逾期的 ${overdue} 件和快到期的几件处理掉，别让它们继续占着心思。`,
        `「${focus}」如果还要接着做，最好提前留出一段固定时间。`,
        quietCount > 0 ? `另外还有 ${quietCount} 项在做，不必一次全铺开，挑两件最紧的先排进去。` : "其余的事按自己的节奏走就好。",
      ];
  const next = nextParts.join("");

  return { headline, good, next, completed, active, overdue };
}
