import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatDiagnostics } from "../src/diag.ts";
import { defaultConfig } from "../src/config.ts";
import { buildReportDetailed, weekInfo, type ReportConfig, type ReportSource } from "../src/week.ts";

const baseConfig = (over: Partial<ReportConfig> = {}): ReportConfig => ({ ...defaultConfig(), ...over });
const at = (s: string) => new Date(`${s}T12:00:00`);
const source = (over: Partial<ReportSource> = {}): ReportSource => ({ tasks: [], folders: [], completions: [], ...over });
const week = weekInfo(at("2026-12-22"));

describe("statistics diagnostics", () => {
  test("a scope pointing at a deleted folder falls back to all tasks and says so", () => {
    const folders = [{ id: "f1", name: "课程", parent_id: null }];
    const tasks = [
      { id: "a", number: 1, title: "根目录本周完成", folder_id: null, done_at: Date.parse("2026-12-22T10:00:00"), dropped: false, due: null, created_at: 1 },
      { id: "b", number: 2, title: "课程本周完成", folder_id: "f1", done_at: Date.parse("2026-12-22T10:00:00"), dropped: false, due: null, created_at: 1 },
    ];
    const { report, diagnostics } = buildReportDetailed(source({ tasks, folders }), week, baseConfig({ scopeFolderId: "deleted-folder" }), null, null, at("2026-12-22"));
    assert.equal(report.completed.length, 2);
    assert.equal(report.scopeLimited, false);
    assert.equal(diagnostics.config.scopeEffective, "folder-missing");
    assert.equal(diagnostics.config.scopeFolderExists, false);
    const text = formatDiagnostics({ ...diagnostics, trigger: "page" });
    assert.ok(text.includes("文件夹已不存在"), text);
    assert.ok(text.includes("本周完成=2"), text);
  });

  test("excluded records and tasks are counted with reasons (and no titles)", () => {
    const folders = [{ id: "f1", name: "课程", parent_id: null }];
    const tasks = [
      { id: "t-ok", number: 7, title: "秘密标题不要出现", folder_id: "f1", done_at: null, dropped: false, due: { date: "2026-12-22", repeat: { every: 1, unit: "day" } }, created_at: 1 },
      { id: "t-drop", number: 8, title: "秘密标题不要出现", folder_id: "f1", done_at: Date.parse("2026-12-22T10:00:00"), dropped: true, due: null, created_at: 1 },
      { id: "t-lastweek", number: 9, title: "秘密标题不要出现", folder_id: "f1", done_at: Date.parse("2026-12-10T10:00:00"), dropped: false, due: null, created_at: 1 },
      { id: "t-other", number: 10, title: "秘密标题不要出现", folder_id: null, done_at: Date.parse("2026-12-22T10:00:00"), dropped: false, due: null, created_at: 1 },
    ];
    const completions = [
      { task_id: "t-ok", due: "2026-12-22", done: "2026-12-22", again: 0 },
      { task_id: "t-ok", due: "2026-12-21", done: "2026-12-21", again: 0, deleted: true },
      { task_id: "t-gone", due: "2026-12-22", done: "2026-12-22", again: 0 },
      { task_id: "t-lastweek", due: "2026-12-10", done: "2026-12-10", again: 0 },
    ];
    const { report, diagnostics } = buildReportDetailed(
      source({ tasks, folders, completions }),
      week,
      baseConfig({ scopeFolderId: "f1" }),
      null,
      null,
      at("2026-12-22"),
    );
    assert.equal(report.completed.length, 1, "only #7's completion is in scope and this week");
    assert.equal(report.active.length, 1, "#7 is unfinished and due this week");
    assert.equal(diagnostics.excluded.completionRecords.deleted, 1);
    assert.equal(diagnostics.excluded.completionRecords.missingTask, 1);
    assert.equal(diagnostics.excluded.completionRecords.outOfRange, 1);
    assert.equal(diagnostics.excluded.doneAt.dropped, 1);
    assert.equal(diagnostics.excluded.doneAt.outOfRange, 1);
    assert.equal(diagnostics.excluded.doneAt.outOfScope, 1);
    assert.deepEqual(diagnostics.completed.sample.map((s) => [s.number, s.source, s.date]), [[7, "completion", "2026-12-22"]]);
    assert.deepEqual(diagnostics.excludedSample.map((s) => [s.number, s.reason]), [
      [7, "completion-deleted"],
      [undefined, "task-missing"],
      [10, "done_at-out-of-scope"],
    ]);
    const text = formatDiagnostics({ ...diagnostics, trigger: "page" });
    assert.ok(text.includes("统计诊断"));
    assert.ok(text.includes("完成记录：已删除=1；不在本周=1；任务不存在=1；不在范围=0"), text);
    assert.ok(text.includes("#7 date=2026-12-21 due=2026-12-21 reason=completion-deleted"), text);
    assert.ok(!text.includes("秘密标题"), "task titles must never appear in diagnostics");
  });

  test("an empty snapshot explains that nt.data() returned nothing", () => {
    const { diagnostics } = buildReportDetailed(source(), week, baseConfig(), null, null, at("2026-12-22"));
    const text = formatDiagnostics({ ...diagnostics, trigger: "page" });
    assert.ok(text.includes("nt.data() 没有返回任何事项或完成记录"), text);
    assert.ok(text.includes("本周完成=0"), text);
  });
});
