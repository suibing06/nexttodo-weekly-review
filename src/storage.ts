// History archive: one key per week, newest kept, old weeks evicted.
import { expireWeeks, type WeeklyReport } from "./week.ts";

const PREFIX = "report:";
export const reportKey = (week: string): string => `${PREFIX}${week}`;

const isReport = (v: unknown): v is WeeklyReport =>
  v !== null && typeof v === "object" && typeof (v as WeeklyReport).key === "string" &&
  Array.isArray((v as WeeklyReport).completed);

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

/** Writes this week once, then removes only the weeks past the configured retention. */
export async function saveReport(report: WeeklyReport, keepWeeks: number): Promise<void> {
  // The host requires plain JSON: optional undefined fields must be stripped.
  const clean = JSON.parse(JSON.stringify(report)) as WeeklyReport;
  await nt.storage.set(reportKey(report.key), clean);
  try {
    const keys = (await nt.storage.keys()).filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length));
    for (const old of expireWeeks(keys, keepWeeks)) {
      await nt.storage.remove(reportKey(old));
    }
  } catch {
    // The week is saved; pruning is best-effort and can happen on the next generation.
  }
}
