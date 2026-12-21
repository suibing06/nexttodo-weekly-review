// Pure weekly-report engine: local-week ranges, grouping, Markdown and retention.
// No `nt`, no DOM, no writes — safe to unit test.
import type { Lang } from "./text.ts";

export type WeekStart = "monday" | "sunday";
export type Tone = "formal" | "concise" | "casual";

export type ReportConfig = {
  weekStart: WeekStart;
  scopeFolderId: string | null;
  tone: Tone;
  aiEnabled: boolean;
  autoReminder: boolean;
  /** Show the "currently doable" card on the report page; off by default. */
  showNow: boolean;
  /** Show the unfinished-tasks card on the report page; off by default. */
  showActive: boolean;
  /** Prefix uncategorized tasks with 【未分类】 in copied Markdown; off by default. */
  showUncategorized: boolean;
  keepWeeks: 4 | 12 | 24;
};

export type TaskLike = {
  id: string;
  title: string;
  folder_id: string | null;
  done_at: number | null;
  dropped: boolean;
  /** Earliest day the task can be worked on; null or absent means no restriction. */
  start?: string | null;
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
  /** Task id, used to mark lines that also appear in the "do now" card. */
  taskId?: string;
};
export type AiReview = {
  summary: string;
  highlights: string[];
  risks: string[];
  next_focus: string[];
};
export type WeeklyReport = {
  key: string;
  label: string;
  startKey: string;
  endKey: string;
  completed: ReportLine[];
  /** Unfinished tasks with a start date set, regardless of whether it has arrived. */
  now: ReportLine[];
  /** Unfinished tasks without a start date. */
  unfinished: ReportLine[];
  active: ReportLine[];
  next: ReportLine[];
  scopeLimited: boolean;
  ai: AiReview | null;
  aiError: string | null;
  generatedAt: number;
};

export type WeekInfo = { key: string; label: string; startKey: string; endKey: string; nextKey: string };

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

/** Builds the structured report. All dates are local `YYYY-MM-DD` strings. */
export function buildReport(
  source: ReportSource,
  info: WeekInfo,
  config: ReportConfig,
  ai: AiReview | null = null,
  aiError: string | null = null,
  now: Date = new Date(),
): WeeklyReport {
  const names = new Map(source.folders.map((f) => [f.id, f.name] as const));
  const scope = config.scopeFolderId ? descendants(source.folders, config.scopeFolderId) : null;
  const tasks = new Map(source.tasks.map((t) => [t.id, t] as const));
  const delayIds = source.delayIds ?? new Set<string>();
  const today = dateKey(now);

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

  for (const c of source.completions) {
    // Deleted completion records are kept by the host so the next occurrence keeps its number;
    // they are not counted as finished work (official API semantics).
    if (c.deleted === true) continue;
    if (c.done < info.startKey || c.done >= info.endKey) continue;
    const t = tasks.get(c.task_id);
    // A record of a deleted task cannot be attributed to a folder or to this week's work.
    if (!t) continue;
    if (!inScope(t, scope)) continue;
    completed.push({ folder: folderOf(t.folder_id, names), title: t.title, date: c.done });
  }
  for (const task of source.tasks) {
    if (task.dropped || task.done_at === null || endingRecord(task)) continue;
    const done = dateKey(new Date(task.done_at));
    if (done < info.startKey || done >= info.endKey) continue;
    if (!inScope(task, scope)) continue;
    completed.push({ folder: folderOf(task.folder_id, names), title: task.title, date: done });
  }
  completed.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || a.title.localeCompare(b.title));

  const active: ReportLine[] = source.tasks
    .filter((t) => !t.dropped && t.done_at === null && t.created_at < localDate(info.endKey).getTime())
    .filter((t) => inScope(t, scope))
    .map((t) => {
      const due = t.due?.date;
      const overdue = due && due < today ? daysBetween(due, today) : undefined;
      return {
        folder: folderOf(t.folder_id, names),
        title: t.title,
        date: due,
        overdueDays: overdue,
        delayed: delayIds.has(t.id),
        taskId: t.id,
      };
    })
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.title.localeCompare(b.title));

  // Two mutually exclusive views of the unfinished tasks: with vs without a start date.
  // Whether the start date has arrived is deliberately ignored — that is the host's "next" rule.
  const activeIds = new Set(active.map((line) => line.taskId));
  const doNow: ReportLine[] = source.tasks
    .filter((t) => activeIds.has(t.id))
    .filter((t) => Boolean(t.start))
    .map((t) => ({
      folder: folderOf(t.folder_id, names),
      title: t.title,
      date: t.due?.date,
      delayed: delayIds.has(t.id),
      taskId: t.id,
    }))
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.title.localeCompare(b.title));

  const noStart: ReportLine[] = source.tasks
    .filter((t) => activeIds.has(t.id))
    .filter((t) => !t.start)
    .map((t) => ({
      folder: folderOf(t.folder_id, names),
      title: t.title,
      date: t.due?.date,
      overdueDays: t.due && t.due.date < today ? daysBetween(t.due.date, today) : undefined,
      delayed: delayIds.has(t.id),
      taskId: t.id,
    }))
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.title.localeCompare(b.title));

  const next: ReportLine[] = source.tasks
    .filter((t) => !t.dropped && t.done_at === null)
    .filter((t) => t.due && t.due.date >= info.endKey && t.due.date < info.nextKey)
    .filter((t) => inScope(t, scope))
    .map((t) => ({
      folder: folderOf(t.folder_id, names),
      title: t.title,
      date: t.due!.date,
    }))
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "") || a.title.localeCompare(b.title));

  return {
    key: info.key,
    label: info.label,
    startKey: info.startKey,
    endKey: info.endKey,
    completed,
    now: doNow,
    unfinished: noStart,
    active,
    next,
    scopeLimited: scope !== null,
    ai,
    aiError,
    generatedAt: now.getTime(),
  };
}

const HEADINGS: Record<Tone, [string, string, string, string]> = {
  formal: ["本周完成", "进行中", "下周计划", "复盘（AI 生成）"],
  concise: ["完成", "进行中", "下周", "复盘"],
  casual: ["这周做完了", "还在做", "下周要做", "AI 复盘"],
};

/** Renders the exact four-section Markdown template from the spec. */
export function markdownReport(r: WeeklyReport, tone: Tone = "formal", showUncategorized: boolean = false): string {
  const [done, doing, planning, review] = HEADINGS[tone] ?? HEADINGS.formal;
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
  return [
    `# 周报 | ${r.label}`,
    "",
    `## 一、${done}（${r.completed.length}）`,
    ...(r.completed.length ? r.completed.map((x) => line(x, "done")) : ["暂无记录"]),
    "",
    `## 二、${doing}（${r.active.length}）`,
    ...(r.active.length ? r.active.map((x) => line(x, "active")) : ["暂无"]),
    "",
    `## 三、${planning}（${r.next.length}）`,
    ...(r.next.length ? r.next.map((x) => line(x, "next")) : ["暂无"]),
    "",
    `## 四、${review}`,
    ai,
  ].join("\n");
}

/** Keeps only the newest `keepWeeks` week keys, oldest first for removal. */
export function expireWeeks(keys: string[], keep: number): string[] {
  const weekKeys = keys.filter((k) => /^\d{4}-W\d{2}$/.test(k)).sort().reverse();
  return weekKeys.slice(keep);
}

// ---------------------------------------------------------------------------
// Human-facing card data. No Markdown symbols, no field names, no API words.
// ---------------------------------------------------------------------------

export type MergedLine = {
  title: string;
  count: number;
  first: string;
  last: string;
  folders: string[];
  overdueDays: number;
};

/** Drops trailing qualifiers such as （上午）/（下午） so repeated chores become one line. */
export const plainTitle = (title: string): string =>
  title.replace(/[（(][^）)]*[）)]\s*$/g, "").trim() || title;

/** Groups identical things together, keeping the date span and how often they happened. */
export function mergeLines(lines: readonly ReportLine[]): MergedLine[] {
  const map = new Map<string, MergedLine>();
  for (const line of lines) {
    const title = plainTitle(line.title);
    const found = map.get(title);
    if (!found) {
      map.set(title, {
        title,
        count: 1,
        first: line.date ?? "",
        last: line.date ?? "",
        folders: line.folder && line.folder !== "未分类" ? [line.folder] : [],
        overdueDays: line.overdueDays ?? 0,
      });
      continue;
    }
    found.count += 1;
    if (line.date && (!found.first || line.date < found.first)) found.first = line.date;
    if (line.date && (!found.last || line.date > found.last)) found.last = line.date;
    if (line.folder && line.folder !== "未分类" && !found.folders.includes(line.folder)) found.folders.push(line.folder);
    found.overdueDays = Math.max(found.overdueDays, line.overdueDays ?? 0);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
}

export function spanText(line: MergedLine): string {
  if (!line.first) return "";
  return line.first === line.last ? short(line.first) : `${short(line.first)}–${short(line.last)}`;
}

/** Folder names are noise when everything lives in one place. */
export function needsFolderLabel(lines: readonly ReportLine[]): boolean {
  return new Set(lines.map((l) => l.folder)).size > 1;
}

export type CardSummary = {
  headline: string;
  good: string;
  next: string;
  completed: number;
  active: number;
  overdue: number;
  urgent: MergedLine[];
  quiet: MergedLine[];
  quietCount: number;
};

/** Turns the structured week into three short, human sentences, in the interface language. */
export function cardSummary(report: WeeklyReport, lang: Lang = "zh"): CardSummary {
  const completed = report.completed.length;
  const active = report.active.length;
  const today = dateKey(new Date(report.generatedAt));
  const overdue = report.active.filter((l) => (l.overdueDays ?? 0) > 0).length;
  const urgent = report.active
    .filter((l) => {
      if (!l.date) return false;
      const due = l.overdueDays ?? 0;
      return due > 0 || (l.date >= today && daysBetween(today, l.date) <= 3);
    })
    .sort((a, b) => (b.overdueDays ?? 0) - (a.overdueDays ?? 0) || (a.date ?? "").localeCompare(b.date ?? ""));
  const mergedDone = mergeLines(report.completed);
  const top = mergedDone[0];
  const second = mergedDone[1];
  const urgentMerged = mergeLines(urgent);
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

  const focus = urgentMerged[0]?.title ?? top?.title ?? (en ? "the nearest task at hand" : "手头最近的一件事");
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

  const quietMerged = mergeLines(report.active.filter((l) => !urgent.includes(l)));
  return { headline, good, next, completed, active, overdue, urgent: urgentMerged, quiet: quietMerged, quietCount };
}
