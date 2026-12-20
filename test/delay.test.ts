import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { findDelayedTaskIds, type HistoryBatch, type HistoryReader } from "../src/delay.ts";

const batch = (n: number, task: string | null, kind: string, detail: string, fields?: string[]): HistoryBatch => ({
  batch: n,
  head: { kind, detail, task },
  items: fields ? [{ fields: fields.map((field) => ({ field })) }] : undefined,
});

function reader(list: HistoryBatch[], details?: Record<number, HistoryBatch[]>): HistoryReader {
  return (async (opts: { limit?: number; batch?: number }) => {
    if (opts.batch !== undefined) {
      if (details && details[opts.batch]) return details[opts.batch];
      if (details && opts.batch in details) return [];
      return list.filter((b) => b.batch === opts.batch);
    }
    return list;
  }) as HistoryReader;
}

describe("delay detection", () => {
  test("uses the structured due field, not the locale of detail text", async () => {
    const list = [
      batch(1, "t1", "task_edited", "Due date", ["due"]),
      batch(2, "t2", "task_edited", "截止", ["reminders"]),
      batch(3, "t3", "task_edited", "Tag renamed", ["tags"]),
    ];
    const ids = await findDelayedTaskIds(reader(list));
    assert.deepEqual([...ids], ["t1"]);
  });

  test("reads batch details when the list has no items", async () => {
    const list = [batch(1, "t1", "task_edited", "Due date"), batch(2, "t2", "task_edited", "Due date")];
    const details = { 1: [batch(1, "t1", "task_edited", "Due date", ["due"])], 2: [batch(2, "t2", "task_edited", "Due date", ["reminders"])] };
    const ids = await findDelayedTaskIds(reader(list, details));
    assert.deepEqual([...ids], ["t1"]);
  });

  test("falls back to head text when details are unavailable", async () => {
    const list = [batch(1, "t1", "task_edited", "Due date"), batch(2, "t2", "task_edited", "截止")];
    const ids = await findDelayedTaskIds(reader(list, {}));
    assert.deepEqual([...ids], ["t1", "t2"]);
  });

  test("skips non-edit kinds and multi-task batches", async () => {
    const list = [batch(1, "t1", "task_done", "截止", ["due"]), batch(2, null, "task_edited", "Due date", ["due"])];
    const ids = await findDelayedTaskIds(reader(list));
    assert.equal(ids.size, 0);
  });

  test("caps detail reads so a huge history cannot stall generation", async () => {
    const list = Array.from({ length: 300 }, (_, i) => batch(i + 1, `t${i}`, "task_edited", "Due date", ["due"]));
    let reads = 0;
    const bounded = (async (opts: { limit?: number; batch?: number }) => {
      if (opts.batch !== undefined) { reads++; return []; }
      return list;
    }) as HistoryReader;
    const ids = await findDelayedTaskIds(bounded);
    assert.equal(reads, 60);
    assert.equal(ids.size, 60);
  });
});
