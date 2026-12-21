import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { normalizeConfig, defaultConfig } from "../src/config.ts";
import { cardSummary, expireWeeks, mergeLines, needsFolderLabel, plainTitle, spanText, weekInfo, weekInfoFromReport, buildReport, markdownReport, type ReportConfig, type ReportSource, type WeeklyReport } from "../src/week.ts";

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

  test("Sunday start on a Sunday contains that same day (not the previous week)", () => {
    // Bug 1: a Sunday-generated report used to cover 12/13–12/19, excluding today.
    const w = weekInfo(at("2026-12-20"), "sunday");
    assert.equal(w.startKey, "2026-12-20");
    assert.equal(w.endKey, "2026-12-27");
    assert.ok(w.startKey <= "2026-12-20" && "2026-12-20" < w.endKey);
    // ISO key still follows the ISO week, independent of the chosen start day.
    assert.equal(w.key, "2026-W51");
  });

  test("Sunday start on any day always contains that day", () => {
    for (const iso of ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"]) {
      const w = weekInfo(at(iso), "sunday");
      assert.ok(w.startKey <= iso && iso < w.endKey, `${iso} fell outside [${w.startKey}, ${w.endKey})`);
    }
  });

  test("year boundary uses the ISO week-year", () => {
    assert.equal(weekInfo(at("2027-01-01")).key, "2026-W53");
    assert.equal(weekInfo(at("2026-01-01")).key, "2026-W01");
  });

  test("weekInfoFromReport restores the exact stored range regardless of first day", () => {
    // Bug 2: regenerating a Sunday-start report under a Monday config used to shift back a week.
    const stored = weekInfo(at("2026-12-20"), "sunday");
    const asReport = { ...stored, completed: [], active: [], next: [], scopeLimited: false, ai: null, aiError: null, generatedAt: 1 } as WeeklyReport;
    const restored = weekInfoFromReport(asReport);
    assert.equal(restored.startKey, "2026-12-20");
    assert.equal(restored.endKey, "2026-12-27");
    assert.equal(restored.nextKey, stored.nextKey);
    assert.equal(restored.key, stored.key);
    assert.equal(restored.label, stored.label);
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

  test("deleted completion records are not counted; done_at finishes group by folder", () => {
    const w = weekInfo(at("2026-12-18"));
    const doneTasks = [
      { ...tasks[0], done_at: Date.parse("2026-12-15T10:00:00") },
      { ...tasks[2], done_at: Date.parse("2026-12-16T10:00:00") },
    ];
    const r = buildReport(
      source({
        tasks: doneTasks,
        folders,
        completions: [{ task_id: "gone", done: "2026-12-17", deleted: true }],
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

  test("next week excludes completed and dropped tasks (bug 3)", () => {
    const w = weekInfo(at("2026-12-18"));
    const mixed = [
      { id: "n1", title: "正常下周任务", folder_id: null, done_at: null, dropped: false, due: { date: "2026-12-22" }, created_at: 1 },
      { id: "n2", title: "本周已完成", folder_id: null, done_at: 1, dropped: false, due: { date: "2026-12-23" }, created_at: 1 },
      { id: "n3", title: "已删除", folder_id: null, done_at: null, dropped: true, due: { date: "2026-12-24" }, created_at: 1 },
    ];
    const r = buildReport(source({ tasks: mixed }), w, baseConfig(), null, null, at("2026-12-18"));
    assert.deepEqual(r.next.map((x) => x.title), ["正常下周任务"]);
  });

  test("plain tasks finished via done_at count as done; dropped ones do not", () => {
    const w = weekInfo(at("2026-12-22"));
    const plain = { id: "p1", title: "普通任务完成", folder_id: null, done_at: Date.parse("2026-12-22T10:00:00"), dropped: false, due: { date: "2026-12-22" }, created_at: 1 };
    const givenUp = { id: "p2", title: "已放弃", folder_id: null, done_at: Date.parse("2026-12-23T10:00:00"), dropped: true, due: { date: "2026-12-23" }, created_at: 1 };
    const lastWeek = { id: "p3", title: "上周完成", folder_id: null, done_at: Date.parse("2026-12-15T10:00:00"), dropped: false, due: null, created_at: 1 };
    const r = buildReport(source({ tasks: [plain, givenUp, lastWeek] }), w, baseConfig(), null, null, at("2026-12-22"));
    assert.deepEqual(r.completed.map((x) => [x.title, x.date]), [["普通任务完成", "2026-12-22"]]);
    assert.ok(!r.active.some((x) => x.title === "普通任务完成"), "a finished task is not active");
  });

  test("repeating tasks are counted from completions only, never twice via done_at", () => {
    const w = weekInfo(at("2026-12-22"));
    const repeating = {
      id: "r1", title: "每日打卡", folder_id: null,
      done_at: Date.parse("2026-12-22T10:00:00"), dropped: false,
      due: { date: "2026-12-22", repeat: { every: 1, unit: "day" } }, created_at: 1,
    };
    const r = buildReport(
      source({ tasks: [repeating], completions: [
        { task_id: "r1", due: "2026-12-22", done: "2026-12-22", again: 0 },
        { task_id: "r1", due: "2026-12-23", done: "2026-12-23", again: 1 },
      ] }),
      w, baseConfig(), null, null, at("2026-12-22"),
    );
    // Two completion records = two finishes; done_at must not add a third.
    assert.equal(r.completed.filter((x) => x.title === "每日打卡").length, 2);
  });

  test("non-repeating task with old completion records still counts from done_at (the missing-task bug)", () => {
    const w = weekInfo(at("2026-12-22"));
    const plain = {
      id: "old1", title: "曾有完成记录的普通任务", folder_id: null,
      done_at: Date.parse("2026-12-22T20:30:00"), dropped: false,
      due: { date: "2026-12-22" }, created_at: 1,
    };
    const r = buildReport(
      source({
        tasks: [plain],
        // The task used to repeat and keeps old records, but the final completion is only in done_at.
        completions: [{ task_id: "old1", done: "2026-12-01" }, { task_id: "old1", done: "2026-12-08" }],
      }),
      w, baseConfig(), null, null, at("2026-12-22"),
    );
    assert.deepEqual(r.completed.map((x) => [x.title, x.date]), [["曾有完成记录的普通任务", "2026-12-22"]]);
  });

  test("ending record: records count once each and done_at is not added again", () => {
    const w = weekInfo(at("2026-12-22"));
    const task = {
      id: "end1", title: "结束一次性完成的任务", folder_id: null,
      done_at: Date.parse("2026-12-22T21:00:00"), dropped: false,
      due: { date: "2026-12-22" }, created_at: 1,
    };
    const r = buildReport(
      source({
        tasks: [task],
        completions: [
          { task_id: "end1", due: "2026-12-21", done: "2026-12-21", again: 0 },
          { task_id: "end1", due: "2026-12-22", done: "2026-12-22", again: 0 },
        ],
      }),
      w, baseConfig(), null, null, at("2026-12-22"),
    );
    assert.deepEqual(r.completed.map((x) => x.date), ["2026-12-21", "2026-12-22"]);
  });

  test("records plus done_at both count when the task's current due has no ending record", () => {
    const w = weekInfo(at("2026-12-22"));
    const task = {
      id: "both1", title: "旧记录加一次完成的任务", folder_id: null,
      done_at: Date.parse("2026-12-22T21:00:00"), dropped: false,
      due: { date: "2026-12-23" }, created_at: 1,
    };
    const r = buildReport(
      source({
        tasks: [task],
        completions: [
          { task_id: "both1", due: "2026-12-21", done: "2026-12-21", again: 0 },
          { task_id: "both1", due: "2026-12-22", done: "2026-12-22", again: 0 },
        ],
      }),
      w, baseConfig(), null, null, at("2026-12-22"),
    );
    // Mirrors NextTodo's own recap: two records this week plus the final done_at (no ending record).
    assert.deepEqual(r.completed.map((x) => x.date), ["2026-12-21", "2026-12-22", "2026-12-22"]);
  });

  test("a task given up is not counted via done_at", () => {
    const w = weekInfo(at("2026-12-22"));
    const dropped = {
      id: "drop1", title: "已放弃的任务", folder_id: null,
      done_at: Date.parse("2026-12-22T10:00:00"), dropped: true,
      due: { date: "2026-12-22" }, created_at: 1,
    };
    const r = buildReport(
      source({ tasks: [dropped] }),
      w, baseConfig(), null, null, at("2026-12-22"),
    );
    assert.equal(r.completed.length, 0);
  });

  test("earlier completion records still count after a task is given up", () => {
    const w = weekInfo(at("2026-12-22"));
    const dropped = {
      id: "drop2", title: "做过后放弃的重复任务", folder_id: null, done_at: null, dropped: true,
      due: { date: "2026-12-22", repeat: { every: 1, unit: "day" } }, created_at: 1,
    };
    const r = buildReport(
      source({ tasks: [dropped], completions: [{ task_id: "drop2", due: "2026-12-22", done: "2026-12-22", again: 0 }] }),
      w, baseConfig(), null, null, at("2026-12-22"),
    );
    assert.deepEqual(r.completed.map((x) => [x.title, x.date]), [["做过后放弃的重复任务", "2026-12-22"]]);
  });

  test("do-now and unfinished split by whether a start date is set, ignoring whether it arrived", () => {
    const w = weekInfo(at("2026-12-22"));
    const mk = (id: string, title: string, start: string | null, due: string | null) => ({
      id, title, folder_id: null, done_at: null, dropped: false, start,
      due: due ? { date: due } : null, created_at: 1,
    });
    const tasks = [
      mk("a", "无开始日且本周截止", null, "2026-12-24"),
      mk("b", "开始日已到", "2026-12-20", "2026-12-25"),
      mk("c", "开始日在未来", "2026-12-26", "2026-12-27"),
      mk("d", "已逾期", null, "2026-12-19"),
    ];
    const r = buildReport(source({ tasks }), w, baseConfig(), null, null, at("2026-12-22"));
    assert.deepEqual(r.now.map((x) => x.title), ["开始日已到", "开始日在未来"], "start date set, regardless of arrival");
    assert.deepEqual(r.unfinished.map((x) => x.title), ["已逾期", "无开始日且本周截止"], "no start date");
    assert.equal(r.now.length + r.unfinished.length, r.active.length, "the two views partition active");
  });

  test("scope keeps descendants and marks the report incomplete", () => {
    const w = weekInfo(at("2026-12-18"));
    const withChild = [...tasks, { id: "t6", title: "子文件夹事项", folder_id: "f3", done_at: null, dropped: false, due: { date: "2026-12-24" }, created_at: 1 }];
    const r = buildReport(source({ tasks: withChild, folders }), w, baseConfig({ scopeFolderId: "f1" }));
    assert.equal(r.scopeLimited, true);
    assert.ok(r.active.some((x) => x.title === "子文件夹事项"));
    assert.ok(!r.active.some((x) => x.title === "根目录事项"));
  });

  test("completion records without a live task are not counted as finished work", () => {
    const w = weekInfo(at("2026-12-18"));
    const comps = [{ task_id: "deleted-task", done: "2026-12-16" }];
    const full = buildReport(source({ completions: comps }), w, baseConfig());
    const scoped = buildReport(source({ completions: comps }), w, baseConfig({ scopeFolderId: "f1" }));
    assert.equal(full.completed.length, 0);
    assert.equal(scoped.completed.length, 0);
  });

  test("empty completion data still yields a complete markdown template", () => {
    const w = weekInfo(at("2026-12-18"));
    const r = buildReport(source(), w, baseConfig());
    const md = markdownReport(r);
    for (const part of ["# 周报 | 2026-W51", "## 一、本周完成（0）", "暂无记录", "## 二、进行中（0）", "## 三、下周计划（0）", "## 四、复盘（AI 生成）", "未启用 AI 复盘"]) {
      assert.ok(md.includes(part), `missing ${part}`);
    }
  });

  test("uncategorized prefix is hidden in copied Markdown by default, shown when asked", () => {
    const w = weekInfo(at("2026-12-18"));
    const r = buildReport(
      source({
        tasks: [
          { id: "u1", title: "听第13集", folder_id: null, done_at: Date.parse("2026-12-16T10:00:00"), dropped: false, due: null, created_at: 1 },
          { id: "u2", title: "复习考试", folder_id: "f1", done_at: Date.parse("2026-12-17T10:00:00"), dropped: false, due: null, created_at: 1 },
        ],
        folders: [{ id: "f1", name: "课程", parent_id: null }],
        completions: [],
      }),
      w,
      baseConfig(),
      null,
      null,
      at("2026-12-18"),
    );
    const plain = markdownReport(r);
    const withPrefix = markdownReport(r, "formal", true);
    assert.ok(plain.includes("- 听第13集（12/16）"), plain);
    assert.ok(!plain.includes("【未分类】"), plain);
    assert.ok(plain.includes("【课程】复习考试"), plain, "categorized tasks keep their folder tag");
    assert.ok(withPrefix.includes("- 【未分类】听第13集（12/16）"), withPrefix);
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

  test("card sentences follow the interface language", () => {
    const w = weekInfo(at("2026-12-18"));
    const r = buildReport(
      source({
        tasks: [{ id: "t3", title: "取快递", folder_id: "f2", done_at: Date.parse("2026-12-16T10:00:00"), dropped: false, due: null, created_at: 1 }],
        completions: [],
      }),
      w,
      baseConfig(),
      null,
      null,
      at("2026-12-18"),
    );
    const zh = cardSummary(r, "zh");
    const en = cardSummary(r, "en");
    assert.ok(/这周|本周/.test(zh.headline + zh.good + zh.next));
    // The task title stays as the user wrote it; only the surrounding copy switches language.
    const enCopy = (en.headline + en.good + en.next).replace(/取快递/g, "");
    assert.ok(!/[\u4e00-\u9fa5]/.test(enCopy), en.headline);
    assert.ok(/week|items|Done/i.test(enCopy));
    assert.equal(zh.completed, en.completed);
  });

  test("the first screen has human sentences and three numbers, no symbols", () => {
    const w = weekInfo(at("2026-12-18"));
    const r = buildReport(
      source({
        tasks: [
          { id: "t3", title: "取快递", folder_id: "f2", done_at: null, dropped: false, due: { date: "2026-12-20", repeat: { every: 1, unit: "day" } }, created_at: 1 },
        ],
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
    assert.equal(normalizeConfig({}).showActive, false, "old saves keep the in-progress card hidden");
    assert.equal(normalizeConfig({ showActive: true }).showActive, true);
    assert.equal(normalizeConfig({}).showUncategorized, false, "old saves hide the uncategorized prefix");
    assert.equal(normalizeConfig({ showUncategorized: true }).showUncategorized, true);
    assert.equal(normalizeConfig({}).showNow, false, "old saves keep do-now hidden");
    assert.equal(normalizeConfig({ showNow: true }).showNow, true);
  });
});
