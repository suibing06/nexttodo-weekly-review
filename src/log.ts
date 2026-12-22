// Error log for feedback: a small ring buffer in nt.storage plus pure formatting helpers.
// Nothing is sent over the network; the user copies it or opens the feedback page themselves.
import { PLUGIN_VERSION } from "./version.ts";

export type LogLevel = "error" | "warn";
export type LogEntry = {
  /** Local time, `YYYY-MM-DD HH:MM:SS`. */
  at: string;
  level: LogLevel;
  /** Page/area and optional action, e.g. `page/generate`, `background`, `settings`. */
  page: string;
  message: string;
  detail?: string;
};

export const LOG_KEY = "errorLog";
/** Last statistics diagnostic text (overwritten on each calculation). */
export const DIAG_KEY = "statsDiag";
export const MAX_LOG_ENTRIES = 30;
export const MAX_LOG_BYTES = 10 * 1024;

const encoder = new TextEncoder();
const byteSize = (value: unknown): number => encoder.encode(JSON.stringify(value)).length;
const pad = (n: number): string => String(n).padStart(2, "0");

/** Local timestamp; never `toISOString()` (that is UTC). */
export function stamp(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max)}…` : text);

/** Turns anything thrown into a short, log-safe message plus a few stack lines. */
export function sanitizeError(error: unknown): { message: string; detail?: string } {
  let message = "未知错误";
  let detail: string | undefined;
  if (error instanceof Error) {
    message = `${error.name}: ${error.message}`;
    if (error.stack) detail = error.stack.split("\n").slice(0, 7).map((l) => l.trim()).join("\n");
  } else if (error !== null && typeof error === "object") {
    const e = error as { name?: unknown; message?: unknown; stack?: unknown };
    const name = typeof e.name === "string" && e.name ? e.name : "Error";
    const msg = typeof e.message === "string" ? e.message : (() => { try { return JSON.stringify(error); } catch { return "未知错误"; } })();
    message = `${name}: ${msg}`;
    if (typeof e.stack === "string" && e.stack) detail = e.stack.split("\n").slice(0, 7).map((l) => l.trim()).join("\n");
  } else if (typeof error === "string") {
    message = error;
  } else if (error !== null && error !== undefined) {
    message = String(error);
  }
  return { message: clip(message, 300), ...(detail ? { detail: clip(detail, 700) } : {}) };
}

/** Appends one entry, keeping the newest entries under the entry and byte limits. */
export function appendEntry(list: readonly LogEntry[], entry: LogEntry, maxEntries = MAX_LOG_ENTRIES, maxBytes = MAX_LOG_BYTES): LogEntry[] {
  const out = [...list, entry];
  while (out.length > maxEntries) out.shift();
  while (out.length > 1 && byteSize(out) > maxBytes) out.shift();
  return out;
}

/** Human-readable export text; also pasted into a GitHub issue by the user. */
export function formatLog(entries: readonly LogEntry[], info: string, now: Date = new Date()): string {
  const lines = [
    "复盘周报错误日志",
    `导出时间：${stamp(now)}`,
    "--- 环境 ---",
    info,
    `--- 最近记录（${entries.length}）---`,
  ];
  if (!entries.length) lines.push("（暂无错误记录）");
  for (const entry of entries) {
    lines.push(`[${entry.at}] [${entry.level}] [${entry.page}] ${entry.message}`);
    if (entry.detail) lines.push(entry.detail.split("\n").map((line) => `    ${line}`).join("\n"));
  }
  return lines.join("\n");
}

/** Environment block: plugin id/version and UI facts only; never the user's task data. */
export function currentLogInfo(): string {
  try {
    const c = nt.context;
    const ua = typeof navigator !== "undefined" && typeof navigator.userAgent === "string" ? navigator.userAgent : "";
    const dark = c.theme?.dark ? "深色" : "浅色";
    return [
      `版本：${PLUGIN_VERSION}`,
      `插件：${c.plugin ?? "?"}`,
      `位置：${c.place ?? "?"}${c.id ? `/${c.id}` : ""}`,
      `语言：${c.language}`,
      `主题：${c.theme?.base ?? "?"}（${dark}）`,
      `布局：${c.layout}`,
      `UA：${clip(ua, 180)}`,
    ].join("\n");
  } catch {
    return `版本：${PLUGIN_VERSION}`;
  }
}

async function readRaw(): Promise<LogEntry[]> {
  try {
    const value = await nt.storage.get(LOG_KEY);
    if (!Array.isArray(value)) return [];
    return value.filter((v): v is LogEntry =>
      v !== null && typeof v === "object" && typeof (v as LogEntry).at === "string" &&
      typeof (v as LogEntry).message === "string" && typeof (v as LogEntry).page === "string");
  } catch {
    return [];
  }
}

export async function readLog(): Promise<LogEntry[]> {
  return readRaw();
}

export async function clearLog(): Promise<void> {
  try {
    await nt.storage.remove(LOG_KEY);
  } catch {
    // Best effort; a missing log is equivalent to an empty one.
  }
  try {
    await nt.storage.remove(DIAG_KEY);
  } catch {
    // Best effort.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event("weekly-review-log"));
}

let lastDiagText = "";

/** Stores the latest statistics diagnostic text; identical repeats are skipped. */
export async function saveDiagnostic(text: string): Promise<void> {
  if (!text || text === lastDiagText) return;
  try {
    await nt.storage.set(DIAG_KEY, text);
    lastDiagText = text;
    if (typeof window !== "undefined") window.dispatchEvent(new Event("weekly-review-log"));
  } catch {
    // The diagnostic is optional; never let it break statistics.
  }
}

export async function readDiagnosticText(): Promise<string> {
  try {
    const value = await nt.storage.get(DIAG_KEY);
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

/** Records one line; failures to write the log are swallowed so logging never breaks the plugin. */
export async function logEvent(level: LogLevel, page: string, message: string, detail?: string): Promise<void> {
  try {
    const entry: LogEntry = { at: stamp(), level, page, message: clip(message, 300), ...(detail ? { detail: clip(detail, 700) } : {}) };
    const next = appendEntry(await readRaw(), entry);
    await nt.storage.set(LOG_KEY, next);
    if (typeof window !== "undefined") window.dispatchEvent(new Event("weekly-review-log"));
  } catch {
    // Never let the logger cause a second error.
  }
}

export async function logError(page: string, error: unknown, action?: string): Promise<void> {
  const { message, detail } = sanitizeError(error);
  await logEvent("error", action ? `${page}/${action}` : page, message, detail);
}

/** Installs window-level hooks for uncaught errors and unhandled promise rejections. */
export function installErrorHooks(page: string): void {
  if (typeof window === "undefined") return;
  window.addEventListener("error", (event) => {
    void logError(page, event.error ?? event.message, "uncaught");
  });
  window.addEventListener("unhandledrejection", (event) => {
    void logError(page, event.reason, "unhandledrejection");
  });
}

/** The complete export text: errors + latest statistics diagnostic, if any. */
export async function logText(): Promise<string> {
  const errors = formatLog(await readRaw(), currentLogInfo());
  const diag = await readDiagnosticText();
  return diag ? `${errors}\n\n${diag}` : errors;
}
