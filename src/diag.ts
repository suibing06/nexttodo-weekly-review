// Formats the latest statistics diagnostic for the feedback export. No task titles are included.
import { currentLogInfo, saveDiagnostic } from "./log.ts";
import type { DiagSample, ReportDiagnostics } from "./week.ts";

const ref = (s: DiagSample): string => (s.number !== undefined ? `#${s.number}` : `id:${s.id ?? "?"}`);
const extra = (s: DiagSample): string => {
  const parts = [s.date ? `date=${s.date}` : "", s.due ? `due=${s.due}` : "", s.reason ? `reason=${s.reason}` : "", s.source ? `source=${s.source}` : ""].filter(Boolean);
  return parts.length ? ` ${parts.join(" ")}` : "";
};
const samples = (title: string, list: readonly DiagSample[]): string[] =>
  list.length ? [`${title}（最多列前 ${list.length} 条）:`, ...list.map((s) => `  - ${ref(s)}${extra(s)}`)] : [`${title}: 无`];

/** Human-readable diagnostic text (also appended to the copied error log). */
export function formatDiagnostics(d: ReportDiagnostics): string {
  const lines: string[] = [
    "统计诊断（标题不上报，只含编号/日期/原因）",
    `触发：${d.trigger ?? "?"}`,
    `时间：${d.today}${d.timeZone ? `（时区 ${d.timeZone}）` : ""}`,
    "--- 环境 ---",
    currentLogInfo(),
    "--- 周与配置 ---",
    `周：${d.key} [${d.startKey}, ${d.endKey})`,
    `周起始：${d.config.weekStart}${d.weekStartSource ? `（${d.weekStartSource}）` : ""}${d.prefsWeekStart !== undefined ? `；NextTodo prefs.week_start=${d.prefsWeekStart ?? "未设置"}` : ""}`,
    `范围：scopeFolderId=${d.config.scopeFolderId ?? "null"}；文件夹存在=${d.config.scopeFolderExists}；实际=${d.config.scopeEffective}；提示条=${d.config.scopeEffective === "folder" ? "显示" : "不显示"}`,
    `其他：showActive=${d.config.showActive}；keepWeeks=${d.config.keepWeeks}`,
    "--- 输入 ---",
    `事项=${d.inputs.tasks}；文件夹=${d.inputs.folders}；完成记录=${d.inputs.completions}；有 done_at 的事项=${d.inputs.doneAtTasks}；放弃=${d.inputs.droppedTasks}；重复=${d.inputs.repeatingTasks}；已删除完成记录=${d.inputs.deletedCompletions}`,
    "--- 输出 ---",
    `本周完成=${d.completed.count}（完成记录 ${d.completed.byRecord} + done_at ${d.completed.byDoneAt}）`,
    `进行中=${d.active.count}（本周截止 ${d.active.dueInWeek}；逾期 ${d.active.overdue}）`,
    `下周=${d.next.count}`,
    `置顶面板：完成 ${d.progress.done} / 总计 ${d.progress.total}（本周截止未完成 ${d.progress.due}）`,
    "--- 排除原因 ---",
    `完成记录：已删除=${d.excluded.completionRecords.deleted}；不在本周=${d.excluded.completionRecords.outOfRange}；任务不存在=${d.excluded.completionRecords.missingTask}；不在范围=${d.excluded.completionRecords.outOfScope}`,
    `done_at：放弃=${d.excluded.doneAt.dropped}；结束记录去重=${d.excluded.doneAt.endingRecord}；不在本周=${d.excluded.doneAt.outOfRange}；不在范围=${d.excluded.doneAt.outOfScope}；计入=${d.excluded.doneAt.counted}`,
    `未完成：放弃=${d.excluded.unfinished.dropped}；已结束=${d.excluded.unfinished.hasDoneAt}；周末后创建=${d.excluded.unfinished.createdAfterEnd}；不在范围=${d.excluded.unfinished.outOfScope}；计入=${d.excluded.unfinished.counted}`,
    `下周：放弃=${d.excluded.nextTasks.dropped}；已结束=${d.excluded.nextTasks.hasDoneAt}；截止不在下周=${d.excluded.nextTasks.dueNotNextWeek}；不在范围=${d.excluded.nextTasks.outOfScope}；计入=${d.excluded.nextTasks.counted}`,
    "--- 样例 ---",
    ...samples("本周完成样例", d.completed.sample),
    ...samples("进行中样例", d.active.sample),
    ...samples("下周样例", d.next.sample),
    ...samples("排除样例", d.excludedSample),
  ];
  if (d.config.scopeEffective === "folder-missing") {
    lines.push("--- 注意 ---", "配置的统计文件夹已不存在，本次按所有事项统计；到设置页重新保存可清掉旧范围。");
  }
  if (d.inputs.tasks === 0 && d.inputs.completions === 0) {
    lines.push("--- 注意 ---", "nt.data() 没有返回任何事项或完成记录：检查插件是否有 read 权限/被限制了范围，或数据还没同步到这台设备。");
  }
  return lines.join("\n");
}

/** Formats and stores the latest diagnostic; errors are swallowed so stats never break. */
export async function recordDiagnostics(d: ReportDiagnostics): Promise<void> {
  try {
    await saveDiagnostic(formatDiagnostics(d));
  } catch {
    // Optional diagnostics must not affect the report.
  }
}
