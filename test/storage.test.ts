import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { trimReport } from "../src/storage.ts";
import { markdownReport, type WeeklyReport } from "../src/week.ts";

const bytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length;

const bigReport = (): WeeklyReport => {
  const rows = Array.from({ length: 4000 }, (_, i) => ({
    folder: i % 3 === 0 ? "课程" : "未分类",
    title: `事项标题 ${i} 这是一段比较长的标题，用来模拟真实的事项内容`,
    date: "2026-12-21",
  }));
  return {
    key: "2026-W52",
    label: "2026-W52（12/21 - 12/27）",
    startKey: "2026-12-21",
    endKey: "2026-12-28",
    completed: rows,
    active: rows.slice(0, 2000).map((r) => ({ ...r, date: "2026-12-27" })),
    next: rows.slice(0, 500).map((r) => ({ ...r, date: "2026-12-29" })),
    scopeLimited: false,
    ai: null,
    aiError: null,
    generatedAt: 1,
    progress: { done: 4000, due: 2000, total: 6000 },
    totals: { completed: 4000, active: 2000, overdue: 0, next: 500 },
  };
};

describe("history storage budget", () => {
  test("a normal report is stored whole", () => {
    const report = {
      ...bigReport(),
      completed: [{ folder: "未分类", title: "清理饮水机水槽", date: "2026-12-21" }],
      active: [{ folder: "未分类", title: "买牙膏", date: "2026-12-23" }],
      next: [],
      progress: { done: 1, due: 1, total: 2 },
      totals: { completed: 1, active: 1, overdue: 0, next: 0 },
    };
    const kept = trimReport(report, 70 * 1024);
    assert.equal(kept.trimmed, undefined);
    assert.equal(kept.completed.length, 1);
    assert.equal(kept.totals?.completed, 1);
  });

  test("4000-row report is trimmed under budget without losing full counts", () => {
    const report = bigReport();
    assert.ok(bytes(report) > 400 * 1024, "fixture should exceed the budget");
    const budget = 70 * 1024;
    const kept = trimReport(report, budget);
    assert.equal(kept.trimmed, true);
    assert.ok(bytes(kept) <= budget, `trimmed size ${bytes(kept)} exceeds ${budget}`);
    assert.deepEqual(kept.totals, { completed: 4000, active: 2000, overdue: 0, next: 500 });
    assert.ok(kept.completed.length > 0 && kept.completed.length < 4000);
    assert.equal(kept.completed.length, kept.active.length);
    assert.equal(kept.completed.length, kept.next.length);
    assert.deepEqual(kept.progress, { done: 4000, due: 2000, total: 6000 });
    // The original report in memory is untouched (the page still shows all rows).
    assert.equal(report.completed.length, 4000);
    assert.equal(report.trimmed, undefined);
    // The copied Markdown keeps full counts and says it is a trimmed history copy.
    const md = markdownReport(kept);
    assert.ok(md.includes("## 一、本周完成（4000）"), md.slice(0, 200));
    assert.ok(md.includes("历史存档只保留了部分条目"), md.slice(0, 200));
  });

  test("a tiny budget keeps totals even when no rows fit", () => {
    const kept = trimReport(bigReport(), 1024);
    assert.equal(kept.trimmed, true);
    assert.ok(kept.completed.length <= 1, `kept ${kept.completed.length} rows`);
    assert.equal(kept.totals?.completed, 4000);
    assert.ok(bytes(kept) <= 1024, `trimmed size ${bytes(kept)}`);
  });
});
