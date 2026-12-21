// History archive: one key per week, newest kept, old weeks evicted.
// The host caps all of a plugin's storage at 1 MB, so each saved report is trimmed to a byte budget
// (full counts stay in `totals`; the page's current report in memory is never trimmed).
import type { WeeklyReport } from "./week.ts";

const PREFIX = "report:";
/** Leave headroom under the host's 1 MB limit for config and key overhead. */
export const STORAGE_BUDGET = 850 * 1024;
export const MIN_REPORT_BUDGET = 24 * 1024;
export const reportKey = (week: string): string => `${PREFIX}${week}`;

const encoder = new TextEncoder();
const bytes = (value: unknown): number => encoder.encode(JSON.stringify(value)).length;
const isWeek = (k: string): boolean => /^\d{4}-W\d{2}$/.test(k);

const isReport = (v: unknown): v is WeeklyReport =>
  v !== null && typeof v === "object" && typeof (v as WeeklyReport).key === "string" &&
  Array.isArray((v as WeeklyReport).completed);

/**
 * A copy of `report` that fits `budget` bytes: keeps full rows when they fit, otherwise keeps a
 * prefix of each list and records the real counts in `totals` + `trimmed: true`.
 */
export function trimReport(report: WeeklyReport, budget: number): WeeklyReport {
  const base = JSON.parse(JSON.stringify(report)) as WeeklyReport;
  base.totals = base.totals ?? {
    completed: base.completed.length,
    active: base.active.length,
    overdue: base.active.filter((l) => (l.overdueDays ?? 0) > 0).length,
    next: base.next.length,
  };
  delete base.trimmed;
  if (bytes(base) <= budget) return base;
  base.trimmed = true;
  const maxLen = Math.max(base.completed.length, base.active.length, base.next.length);
  const fits = (k: number): boolean =>
    bytes({ ...base, completed: base.completed.slice(0, k), active: base.active.slice(0, k), next: base.next.slice(0, k) }) <= budget;
  let lo = 0;
  let hi = maxLen;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (fits(mid)) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return {
    ...base,
    completed: base.completed.slice(0, best),
    active: base.active.slice(0, best),
    next: base.next.slice(0, best),
  };
}

export async function readHistory(): Promise<WeeklyReport[]> {
  try {
    const keys = (await nt.storage.keys()).filter((k) => k.startsWith(PREFIX));
    const reports = await Promise.all(
      keys.map(async (key) => {
        try {
          const value = await nt.storage.get(key);
          return isReport(value) ? value : null;
        } catch {
          return null;
        }
      }),
    );
    return reports.filter((r): r is WeeklyReport => r !== null).sort((a, b) => b.key.localeCompare(a.key));
  } catch {
    return [];
  }
}

/** Writes this week once (trimmed to fit the storage budget), then removes expired weeks. */
export async function saveReport(report: WeeklyReport, keepWeeks: number): Promise<void> {
  const weeksToKeep = Math.max(1, keepWeeks);
  let budget = Math.max(MIN_REPORT_BUDGET, Math.floor(STORAGE_BUDGET / weeksToKeep));
  try {
    const current = reportKey(report.key);
    const oldKeys = (await nt.storage.keys()).filter((k) => k.startsWith(PREFIX) && k !== current);
    const oldWeeks = oldKeys.map((k) => k.slice(PREFIX.length)).filter(isWeek).sort();
    const keepOld = new Set(oldWeeks.slice(-(weeksToKeep - 1)));
    for (const week of oldWeeks) {
      if (!keepOld.has(week)) await nt.storage.remove(reportKey(week));
    }
    const kept: Array<{ key: string; size: number }> = [];
    let used = 0;
    for (const week of [...keepOld].sort()) {
      try {
        const value = await nt.storage.get(reportKey(week));
        if (value !== null && value !== undefined) {
          const size = bytes(value);
          kept.push({ key: week, size });
          used += size;
        }
      } catch {
        // A broken old entry should not block saving the new report.
      }
    }
    // Existing history may have been written by an older version with no budget; drop the oldest
    // weeks until there is room for the new report.
    while (kept.length && used > STORAGE_BUDGET - MIN_REPORT_BUDGET) {
      const oldest = kept.shift()!;
      try {
        await nt.storage.remove(reportKey(oldest.key));
      } catch {
        // best-effort
      }
      used -= oldest.size;
    }
    const perWeek = Math.floor(STORAGE_BUDGET / weeksToKeep);
    budget = Math.max(MIN_REPORT_BUDGET, Math.min(perWeek, STORAGE_BUDGET - used));
  } catch {
    // Storage keys unavailable: still try to write with the per-week budget.
  }
  const clean = trimReport(report, budget);
  await nt.storage.set(reportKey(report.key), clean);
}
