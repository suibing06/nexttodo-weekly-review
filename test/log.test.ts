import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { appendEntry, formatLog, sanitizeError, stamp, type LogEntry } from "../src/log.ts";

describe("error log helpers", () => {
  test("stamp uses local wall time", () => {
    const d = new Date(2026, 11, 22, 8, 5, 9);
    assert.equal(stamp(d), "2026-12-22 08:05:09");
  });

  test("sanitizeError keeps name/message and a few stack lines, clipped", () => {
    const err = new Error("boom");
    const clean = sanitizeError(err);
    assert.match(clean.message, /^Error: boom/);
    assert.ok(clean.detail?.includes("Error: boom"));
    assert.ok((clean.detail?.split("\n").length ?? 0) <= 7);
    assert.equal(sanitizeError("plain text").message, "plain text");
    assert.equal(sanitizeError(null).message, "未知错误");
    assert.ok(sanitizeError("x".repeat(1000)).message.length <= 301);
    const object = sanitizeError({ name: "Custom", message: "oops" });
    assert.equal(object.message, "Custom: oops");
  });

  test("appendEntry keeps the newest entries under both limits", () => {
    const entry = (i: number): LogEntry => ({ at: `2026-12-22 08:00:${String(i % 60).padStart(2, "0")}`, level: "error", page: "page", message: `m${i}` });
    let list: LogEntry[] = [];
    for (let i = 0; i < 40; i++) list = appendEntry(list, entry(i), 5, 1024 * 1024);
    assert.equal(list.length, 5);
    assert.equal(list[0].message, "m35");
    assert.equal(list[4].message, "m39");

    let big: LogEntry[] = [];
    for (let i = 0; i < 10; i++) {
      big = appendEntry(big, { at: "2026-12-22 08:00:00", level: "error", page: "page", message: `m${i}`, detail: "d".repeat(600) }, 30, 1800);
    }
    assert.ok(big.length >= 1 && big.length < 10);
    assert.equal(big[big.length - 1].message, "m9");
    assert.ok(new TextEncoder().encode(JSON.stringify(big)).length <= 1800);
  });

  test("formatLog includes environment, count and entries", () => {
    const entries: LogEntry[] = [
      { at: "2026-12-22 08:00:00", level: "error", page: "page/generate", message: "Error: boom", detail: "Error: boom\n    at x" },
    ];
    const text = formatLog(entries, "版本：1.4.0\n插件：suibing06/nexttodo-weekly-review", new Date(2026, 11, 22, 9, 30, 0));
    assert.ok(text.includes("复盘周报错误日志"));
    assert.ok(text.includes("导出时间：2026-12-22 09:30:00"));
    assert.ok(text.includes("版本：1.4.0"));
    assert.ok(text.includes("最近记录（1）"));
    assert.ok(text.includes("[2026-12-22 08:00:00] [error] [page/generate] Error: boom"));
    assert.ok(text.includes("    at x"));
    const empty = formatLog([], "版本：1.4.0", new Date(2026, 11, 22, 9, 30, 0));
    assert.ok(empty.includes("暂无错误记录"));
  });
});
