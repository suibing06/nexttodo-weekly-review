// Pure weekly-report engine: local-week ranges, grouping, Markdown and retention.
// No `nt`, no DOM, no writes — safe to unit test.
export type WeekStart = "monday" | "sunday";
export type Tone = "formal" | "concise" | "casual";

export type ReportConfig = {
  weekStart: WeekStart;
  scopeFolderId: string | null;
  tone: Tone;
  aiEnabled: boolean;
  autoReminder: boolean;
  keepWeeks: 4 | 12 | 24;
};

export type TaskLike = {
  id: string;
  title: string;
  folder_id: string | null;
  done_at: number | null;
  dropped: boolean;
  due: { date: string } | null;
  created_at: number;
};
export type FolderLike = { id: string; name: string; parent_id: string | null };
export type CompletionLike = { task_id: string; done: string; deleted?: boolean };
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
  const back = (today.getDay() + 6) % 7; // Monday = 0
  const monday = new Date(today);
  monday.setDate(monday.getDate() - back);
  const mondayKey = dateKey(monday);
  const startKey = weekStart === "sunday" ? addDays(mondayKey, -1) : mondayKey;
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
  for (const c of source.completions) {
    if (c.done < info.startKey || c.done >= info.endKey) continue;
    const t = tasks.get(c.task_id);
    if (t && !inScope(t, scope)) continue;
    completed.push({
      folder: t ? folderOf(t.folder_id, names) : "未分类",
      title: t?.title ?? "已删除的事项",
      date: c.done,
    });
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
      };
    })
    .sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.title.localeCompare(b.title));

  const next: ReportLine[] = source.tasks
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
export function markdownReport(r: WeeklyReport, tone: Tone = "formal"): string {
  const [done, doing, planning, review] = HEADINGS[tone] ?? HEADINGS.formal;
  const line = (item: ReportLine, kind: "done" | "active" | "next"): string => {
    const tag = `【${item.folder}】${item.title}`;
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
