// Weekly reminder scheduling. The pure helpers are unit-tested; `syncReminder` talks to nt.notify
// and is shared by the background (on start/notification/context) and settings (right after save).
import type { ReportConfig } from "./week.ts";
import { logError } from "./log.ts";
import { say } from "./text.ts";

export const REMINDER_ID = "weekly-review-friday";
export const DEFAULT_REMINDER_WEEKDAY = 5; // Friday, ISO weekday (Monday = 1 … Sunday = 7)
export const DEFAULT_REMINDER_TIME = "18:00";

const pad = (n: number): string => String(n).padStart(2, "0");

/** ISO weekday: Monday = 1 … Sunday = 7. */
export function weekdayOf(date: Date): number {
  return ((date.getDay() + 6) % 7) + 1;
}

export function normalizeReminderWeekday(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 7 ? n : DEFAULT_REMINDER_WEEKDAY;
}

/** Accepts `H:MM` or `HH:MM` (00:00–23:59); falls back to 18:00. */
export function normalizeReminderTime(value: unknown): string {
  if (typeof value === "string") {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
    if (match) {
      const h = Number(match[1]);
      const m = Number(match[2]);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) return `${pad(h)}:${pad(m)}`;
    }
  }
  return DEFAULT_REMINDER_TIME;
}

/**
 * The next local occurrence of `weekday` at `time`, strictly after `now`.
 * Always within 7 days, so it stays inside the host's 30-day scheduling limit.
 */
export function nextReminderAt(now: Date, weekday: number, time: string): number {
  const target = normalizeReminderWeekday(weekday);
  const [h, m] = normalizeReminderTime(time).split(":").map(Number);
  const days = (target - weekdayOf(now) + 7) % 7;
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h, m, 0, 0);
  if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 7);
  return at.getTime();
}

/** Cancels the old schedule and, when enabled, schedules the next reminder. */
export async function syncReminder(config: Pick<ReportConfig, "autoReminder" | "reminderWeekday" | "reminderTime">): Promise<void> {
  if (!nt.context.can.notify) return;
  try {
    await nt.notify.cancel(REMINDER_ID);
  } catch {
    // Nothing scheduled under this id.
  }
  if (!config.autoReminder) return;
  const t = say();
  try {
    await nt.notify.schedule({
      id: REMINDER_ID,
      at: nextReminderAt(new Date(), config.reminderWeekday, config.reminderTime),
      title: t.title,
      body: t.reminderBody,
      card: false,
    });
  } catch (error) {
    // Rate limit or unsupported device: pages still work without notifications.
    void logError("reminder", error, "schedule");
  }
}
