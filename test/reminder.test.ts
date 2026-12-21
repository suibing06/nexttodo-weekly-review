import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { defaultConfig, normalizeConfig } from "../src/config.ts";
import { nextReminderAt, normalizeReminderTime, normalizeReminderWeekday, weekdayOf } from "../src/reminder.ts";

const at = (s: string) => new Date(`${s}T12:00:00`);
const asLocal = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

describe("reminder time", () => {
  test("weekdayOf is ISO: Monday 1 … Sunday 7", () => {
    assert.equal(weekdayOf(at("2026-12-21")), 1); // Monday
    assert.equal(weekdayOf(at("2026-12-20")), 7); // Sunday
    assert.equal(weekdayOf(at("2026-12-18")), 5); // Friday
  });

  test("normalizes weekday and HH:MM with safe fallback", () => {
    assert.equal(normalizeReminderWeekday(5), 5);
    assert.equal(normalizeReminderWeekday("7"), 7);
    assert.equal(normalizeReminderWeekday(0), 5);
    assert.equal(normalizeReminderWeekday(8), 5);
    assert.equal(normalizeReminderWeekday("x"), 5);
    assert.equal(normalizeReminderTime("9:05"), "09:05");
    assert.equal(normalizeReminderTime("23:59"), "23:59");
    assert.equal(normalizeReminderTime("24:00"), "18:00");
    assert.equal(normalizeReminderTime("12:60"), "18:00");
    assert.equal(normalizeReminderTime(""), "18:00");
    assert.equal(normalizeReminderTime(undefined), "18:00");
  });

  test("same weekday later today stays today; at or after the time goes to next week", () => {
    const friday = new Date("2026-12-18T12:00:00");
    assert.equal(asLocal(nextReminderAt(friday, 5, "18:00")), "2026-12-18 18:00");
    assert.equal(asLocal(nextReminderAt(new Date("2026-12-18T18:00:00"), 5, "18:00")), "2026-12-25 18:00");
    assert.equal(asLocal(nextReminderAt(new Date("2026-12-18T18:01:00"), 5, "18:00")), "2026-12-25 18:00");
  });

  test("picks the next matching weekday across the week", () => {
    // Saturday 12/19 10:00 → next Friday 12/25 18:00
    assert.equal(asLocal(nextReminderAt(new Date("2026-12-19T10:00:00"), 5, "18:00")), "2026-12-25 18:00");
    // Sunday 12/20 10:00 → Monday 12/21 09:30
    assert.equal(asLocal(nextReminderAt(new Date("2026-12-20T10:00:00"), 1, "09:30")), "2026-12-21 09:30");
    // Monday 12/21 10:00 → Sunday 12/27 23:59
    assert.equal(asLocal(nextReminderAt(new Date("2026-12-21T10:00:00"), 7, "23:59")), "2026-12-27 23:59");
    // Monday 12/21 08:00 with Monday 09:30 → today 09:30
    assert.equal(asLocal(nextReminderAt(new Date("2026-12-21T08:00:00"), 1, "09:30")), "2026-12-21 09:30");
  });

  test("config carries both fields and falls back cleanly", () => {
    assert.equal(defaultConfig().reminderWeekday, 5);
    assert.equal(defaultConfig().reminderTime, "18:00");
    const c = normalizeConfig({ reminderWeekday: 1, reminderTime: "07:15" });
    assert.equal(c.reminderWeekday, 1);
    assert.equal(c.reminderTime, "07:15");
    const bad = normalizeConfig({ reminderWeekday: 99, reminderTime: "25:00" });
    assert.equal(bad.reminderWeekday, 5);
    assert.equal(bad.reminderTime, "18:00");
  });
});
