import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { normalizeConfig, defaultConfig } from "../src/config.ts";
import { cardSummary, expireWeeks, mergeLines, needsFolderLabel, plainTitle, spanText, weekInfo, buildReport, markdownReport, type ReportConfig, type ReportSource } from "../src/week.ts";

const baseConfig = (over: Partial<ReportConfig> = {}): ReportConfig => ({ ...defaultConfig(), ...over });
const source = (over: Partial<ReportSource> = {}): ReportSource => ({
  tasks: [],
  folders: [],
  completions: [],
  delayIds: new Set(),
  ...over,
});
const at = (s: string) => new Date(`${s}T12:00:00`);

describe("week ranges", () => {
  test("Monday start, local boundaries and ISO week key", () => {
    const w = weekInfo(at("2026-12-18"));
    assert.equal(w.startKey, "2026-12-14");
    assert.equal(w.endKey, "2026-12-21");
    assert.equal(w.key, "2026-W51");
    assert.equal(w.label, "2026-W51（12/14 - 12/20）");
  });

  test("Sunday start shifts the range but keeps the ISO key", () => {
    const w = weekInfo(at("2026-12-18"), "sunday");
    assert.equal(w.startKey, "2026-12-13");
    assert.equal(w.endKey, "2026-12-20");
    assert.equal(w.key, "2026-W51");
  });

  test("year boundary uses the ISO week-year", () => {
    assert.equal(weekInfo(at("2027-01-01")).key, "2026-W53");
    assert.equal(weekInfo(at("2026-01-01")).key, "2026-W01");
  });
});

describe("report data", () => {
  const folders = [
    { id: "f1", name: "课程", parent_id: null },
    { id: "f2", name: "生活", parent_id: null },
    { id: "f3", name: "子文件夹", parent_id: "f1" },
  ];
  const tasks = [
    { id: "t1", title: "完成小组作业初稿", folder_id: "f1", done_at: null, dropped: false, due: { date: "2026-12-18" }, created_at: 1 },
    { id: "t2", title: "复习期末考试", folder_id: "f1", done_at: null, dropped: false, due: { date: "2026-12-22" }, created_at: 1 },
    { id: "t3", title: "取快递", folder_id: "f2", done_at: 0, dropped: false, due: null, created_at: 1 },
    { id: "t4", title: "根目录事项", folder_id: null, done_at: null, dropped: false, due: { date: "2026-12-24" }, created_at: 1 },
    { id: "t5", title: "下周才建", folder_id: "f1", done_at: null, dropped: false, due: null, created_at: Date.parse("2026-12-22T12:00:00") },
  ];

  test("deleted completion records are not counted; remaining ones group by folder", () => {
    const w = weekInfo(at("2026-12-18"));
    const r = buildReport(
      source({
        tasks,
        folders,
        completions: [
          { task_id: "t3", done: "2026-12-16" },
          { task_id: "gone", done: "2026-12-17", deleted: true },
          { task_id: "t1", done: "2026-12-15" },
          { task_id: "t3", done: "2026-12-10" },
        ],
      }),
      w,
      baseConfig(),
      null,
      null,
      at("2026-12-18"),
    );
    assert.deepEqual(r.completed.map((x) => [x.folder, x.title, x.date]), [
      ["课程", "完成小组作业初稿", "2026-12-15"],
      ["生活", "取快递", "2026-12-16"],
    ]);
  });

  test("active excludes completed, dropped and tasks created after the week; next week is separate", () => {
    const w = weekInfo(at("2026-12-18"));
    const r = buildReport(source({ tasks, folders }), w, baseConfig(), null, null, at("2026-12-18"));
    assert.deepEqual(r.active.map((x) => x.title), ["完成小组作业初稿", "复习期末考试", "根目录事项", "下周才建"].filter((t) => t !== "下周才建"));
    assert.deepEqual(r.next.map((x) => x.title), ["复习期末考试", "根目录事项"]);
    assert.equal(r.active.find((x) => x.title === "复习期末考试")?.overdueDays, undefined);
  });

  test("scope keeps descendants and marks the report incomplete", () => {
    const w = weekInfo(at("2026-12-18"));
    const withChild = [...tasks, { id: "t6", title: "子文件夹事项", folder_id: "f3", done_at: null, dropped: false, due: { date: "2026-12-24" }, created_at: 1 }];
    const r = buildReport(source({ tasks: withChild, folders }), w, baseConfig({ scopeFolderId: "f1" }));
    assert.equal(r.scopeLimited, true);
    assert.ok(r.active.some((x) => x.title === "子文件夹事项"));
    assert.ok(!r.active.some((x) => x.title === "根目录事项"));
  });

  test("empty completion data still yields a complete markdown template", () => {
    const w = weekInfo(at("2026-12-18"));
    const r = buildReport(source(), w, baseConfig());
    const md = markdownReport(r);
    for (const part of ["# 周报 | 2026-W51", "## 一、本周完成（0）", "暂无记录", "## 二、进行中（0）", "## 三、下周计划（0）", "## 四、复盘（AI 生成）", "未启用 AI 复盘"]) {
      assert.ok(md.includes(part), `missing ${part}`);
    }
  });

  test("tone changes headings, delay and overdue are rendered", () => {
    const w = weekInfo(at("2026-12-18"));
    const r = buildReport(
      source({ tasks, delayIds: new Set(["t2"]) }),
      w,
      baseConfig({ tone: "concise" }),
      null,
      null,
      at("2026-12-18"),
    );
    const md = markdownReport(r, "concise");
    assert.ok(md.includes("## 一、完成（0）"));
    assert.ok(md.includes("曾调整截止"));
  });

  test("retention keeps the newest weeks only", () => {
    assert.deepEqual(expireWeeks(["2026-W49", "2026-W50", "2026-W51", "bad"], 2), ["2026-W49"]);
  });
});

describe("the readable card", () => {
  test("repeated chores merge into one line with count and date span", () => {
    const rows = [
      { folder: "未分类", title: "清游戏日常（上午）", date: "2026-12-14" },
      { folder: "未分类", title: "清游戏日常（下午）", date: "2026-12-15" },
      { folder: "未分类", title: "清游戏日常（上午）", date: "2026-12-17" },
    ];
    const merged = mergeLines(rows);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].title, "清游戏日常");
    assert.equal(merged[0].count, 3);
    assert.equal(spanText(merged[0]), "12/14–12/17");
    assert.equal(plainTitle("做错题（复习）"), "做错题");
  });

  test("folder names are hidden when everything is uncategorized", () => {
    assert.equal(needsFolderLabel([{ folder: "未分类", title: "a" }, { folder: "未分类", title: "b" }]), false);
    assert.equal(needsFolderLabel([{ folder: "未分类", title: "a" }, { folder: "课程", title: "b" }]), true);
  });

  test("the first screen has human sentences and three numbers, no symbols", () => {
    const w = weekInfo(at("2026-12-18"));
    const r = buildReport(
      source({
        tasks: [{ id: "t3", title: "取快递", folder_id: "f2", done_at: 1, dropped: false, due: null, created_at: 1 }],
        folders: [{ id: "f2", name: "生活", parent_id: null }],
        completions: [
          { task_id: "t3", done: "2026-12-16" },
          { task_id: "t3", done: "2026-12-15" },
          { task_id: "gone", done: "2026-12-17", deleted: true },
        ],
      }),
      w,
      baseConfig(),
      null,
      null,
      at("2026-12-18"),
    );
    const card = cardSummary(r);
    assert.equal(card.completed, 2);
    assert.equal(card.overdue, 0);
    assert.ok(card.headline.includes("取快递"));
    for (const text of [card.headline, card.good, card.next]) {
      assert.ok(!/[#\-【】]/.test(text), `no markdown symbols in ${text}`);
      assert.ok(!/nt\.|API|Markdown|字段|规则|成功/.test(text), `no technical words in ${text}`);
    }
  });
});

describe("config normalization", () => {
  test("missing fields use stable defaults; notifications need device support", () => {
    assert.deepEqual(normalizeConfig({ style: "x", tone: "formal" }), baseConfig());
    assert.equal(normalizeConfig({ aiEnabled: true, autoReminder: true }, false).autoReminder, false);
    assert.equal(normalizeConfig({ keepWeeks: 24 }).keepWeeks, 24);
    assert.equal(normalizeConfig({ weekStart: "sunday", scopeFolderId: "f1" }).scopeFolderId, "f1");
  });
});
