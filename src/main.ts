// The report page: a readable weekly card first, a copyable text second.
import "./style.css";
import { readConfig } from "./config.ts";
import { mountFeedback } from "./feedback.ts";
import { installErrorHooks, logError } from "./log.ts";
import { generateReport, markdownFor } from "./report.ts";
import { readHistory } from "./storage.ts";
import { langOf, say } from "./text.ts";
import {
  cardSummary,
  resolveWeekStart,
  weekInfo,
  weekInfoFromReport,
  type CardSummary,
  type ReportLine,
  type WeekInfo,
  type WeeklyReport,
} from "./week.ts";

const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const generate = $<HTMLElement>("#generate");
const copy = $<HTMLElement>("#copy");
const copyStatus = $("#copy-status");
const reportText = $<HTMLTextAreaElement>("#report-text");
const completedList = $("#completed-list");
const nextTodoList = $("#next-todo-list");
const activeList = $("#active-list");
const nextTodoCard = $("#next-todo-card");
const activeCard = $("#active-card");
const scopeNote = $("#scope-note");
const trimmedNote = $("#trimmed-note");

let busy = false;
let current: WeeklyReport | null = null;
let summary: CardSummary | null = null;
let showActive = false;

function labels() {
  const t = say();
  document.documentElement.lang = nt.context.language;
  $("#title").textContent = t.title;
  generate.textContent = t.generate;
  copy.textContent = t.copy;
  $("#good-heading").textContent = t.goodHeading;
  $("#next-heading").textContent = t.nextHeading;
  $("#completed-heading").textContent = t.completedHeading;
  $("#next-todo-heading").textContent = t.nextTodoHeading;
  $("#active-heading").textContent = t.activeHeading;
  $("#done-label").textContent = t.metricDone;
  $("#active-label").textContent = t.metricActive;
  $("#overdue-label").textContent = t.metricOverdue;
  $("#history-heading").textContent = t.history;
  scopeNote.textContent = t.scopeNote;
}

const needsFolders = (lines: readonly ReportLine[]): boolean => new Set(lines.map((l) => l.folder)).size > 1;
const folderPrefix = (name: string, showFolders: boolean): string =>
  showFolders && name && name !== "未分类" ? `${name} · ` : "";
const shortDate = (key: string | undefined): string => (key ? `${Number(key.slice(5, 7))}/${Number(key.slice(8, 10))}` : "");

function row(name: string, meta: string): HTMLElement {
  const el = document.createElement("div");
  el.className = "row";
  const title = document.createElement("span");
  title.className = "name";
  title.textContent = name;
  const right = document.createElement("span");
  right.className = "meta";
  right.textContent = meta;
  el.append(title, right);
  return el;
}

/** Completed items: one row per completion, grouped by day, all groups expanded. Never merged. */
function renderCompleted(lines: readonly ReportLine[], t: ReturnType<typeof say>) {
  if (!lines.length) {
    completedList.replaceChildren(row(t.noCompleted, ""));
    completedList.firstElementChild?.classList.add("empty-row");
    return;
  }
  const folders = needsFolders(lines);
  const groups = new Map<string, ReportLine[]>();
  for (const line of lines) {
    const key = line.date ?? "";
    const list = groups.get(key);
    if (list) list.push(line);
    else groups.set(key, [line]);
  }
  const nodes: HTMLElement[] = [];
  for (const [date, items] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    if (date) {
      const head = document.createElement("div");
      head.className = "day-head";
      head.textContent = `${shortDate(date)} · ${t.dayCount(items.length)}`;
      nodes.push(head);
    }
    for (const item of items) {
      nodes.push(row(`${folderPrefix(item.folder, folders)}${item.title}`, ""));
    }
  }
  completedList.replaceChildren(...nodes);
}

function activeMeta(line: ReportLine): string {
  if (line.overdueDays && line.overdueDays > 0) return `已逾期 ${line.overdueDays} 天`;
  return line.date ? `截止 ${shortDate(line.date)}` : "";
}

/** Unfinished / next-week rows: one row per task, no merging. */
function renderRows(container: HTMLElement, lines: readonly ReportLine[], kind: "active" | "next") {
  const folders = needsFolders(lines);
  container.replaceChildren(
    ...lines.map((line) => {
      const meta = kind === "active" ? activeMeta(line) : `截止 ${shortDate(line.date)}`;
      return row(`${folderPrefix(line.folder, folders)}${line.title}`, meta);
    }),
  );
}

function emptyRow(container: HTMLElement, text: string) {
  const empty = row(text, "");
  empty.classList.add("empty-row");
  container.replaceChildren(empty);
}

function renderCard() {
  const t = say();
  if (!current || !summary) {
    $("#headline").textContent = "";
    return;
  }
  $("#headline").textContent = summary.headline;
  $("#done-count").textContent = String(summary.completed);
  $("#active-count").textContent = String(summary.active);
  $("#overdue-count").textContent = String(summary.overdue);
  $("#good-text").textContent = summary.good;
  $("#next-text").textContent = summary.next;
  scopeNote.hidden = !current.scopeLimited;
  trimmedNote.hidden = !current.trimmed;
  trimmedNote.textContent = current.trimmed
    ? t.trimmedNote(current.totals?.completed ?? current.completed.length, current.totals?.active ?? current.active.length)
    : "";

  renderCompleted(current.completed, t);

  if (current.next.length) renderRows(nextTodoList, current.next, "next");
  else emptyRow(nextTodoList, t.noNextTodo);
  nextTodoCard.hidden = false;

  // The three top numbers always stay. Only the "in progress / overdue" card (and its Markdown
  // section) follows the setting, which is off by default.
  activeCard.hidden = !showActive;
  if (showActive) {
    if (current.active.length) renderRows(activeList, current.active, "active");
    else emptyRow(activeList, t.noActive);
  }
}

function show(reportValue: WeeklyReport, markdown: string) {
  current = reportValue;
  summary = cardSummary(reportValue, langOf());
  reportText.value = markdown;
  renderCard();
}

async function refreshHistory(): Promise<WeeklyReport[]> {
  const items = await readHistory();
  const t = say();
  $("#history-list").replaceChildren(
    ...items.map((item) => {
      const el = document.createElement("div");
      el.className = "history-item";
      const name = document.createElement("span");
      name.textContent = item.label;
      const view = document.createElement("button");
      view.type = "button";
      view.textContent = item.key;
      view.addEventListener("click", () => void viewHistory(item));
      const again = document.createElement("button");
      again.type = "button";
      again.textContent = t.regenerate;
      again.addEventListener("click", () => void regenerate(item));
      el.append(name, view, again);
      return el;
    }),
  );
  if (!items.length) $("#history-list").textContent = t.noHistory;
  return items;
}

async function viewHistory(item: WeeklyReport) {
  showActive = (await readConfig()).showActive;
  show(item, await markdownFor(item));
}

async function runGenerate(options: { range?: WeekInfo } = {}) {
  if (busy) return;
  busy = true;
  const t = say();
  generate.textContent = t.generating;
  try {
    const config = await readConfig();
    showActive = config.showActive;
    const result = await generateReport(config, langOf(), options);
    show(result.report, result.markdown);
    if (!result.saved) await nt.ui.toast(t.saveFailed);
    await refreshHistory();
  } catch (error) {
    void logError("page", error, "generate");
    await nt.ui.toast(error instanceof Error ? error.message : String(error));
  } finally {
    busy = false;
    generate.textContent = t.generate;
  }
}

async function regenerate(item: WeeklyReport) {
  // Use the stored range verbatim; `now` stays the real time, so historical overdue is not frozen
  // at the start of that week.
  await runGenerate({ range: weekInfoFromReport(item) });
}

generate.addEventListener("click", () => void runGenerate());
copy.addEventListener("click", () => {
  const text = reportText.value;
  const device = nt.device;
  if (device && typeof device.copy === "function") {
    void device
      .copy(text)
      .then(() => {
        copyStatus.textContent = say().copied;
      })
      .catch(() => selectText());
    return;
  }
  selectText();
});

function selectText() {
  reportText.focus();
  try {
    reportText.setSelectionRange(0, reportText.value.length);
  } catch {
    // Some embedded views don't allow selection; focus is still enough to copy manually.
  }
}

const feedbackRoot = $("#feedback");
// Error logs are still recorded in the background, but the feedback block is opt-in and
// appears on the report page only (never in settings).
function showFeedbackBlock(enabled: boolean): void {
  feedbackRoot.hidden = !enabled;
}

installErrorHooks("page");
labels();
mountFeedback(feedbackRoot);
showFeedbackBlock(false);
void (async () => {
  const items = await refreshHistory();
  try {
    // Open on this week's report; if it has not been generated yet, compute it on the spot
    // (a new device or a new week must not look empty).
    const config = await readConfig();
    showActive = config.showActive;
    showFeedbackBlock(config.showFeedback);
    const data = await nt.data();
    const weekStart = resolveWeekStart(config.weekStart, data.prefs?.week_start);
    const currentKey = weekInfo(new Date(), weekStart).key;
    const current = items.find((r) => r.key === currentKey);
    if (current) await viewHistory(current);
    else await runGenerate();
  } catch (error) {
    void logError("page", error, "initial");
    if (items.length) await viewHistory(items[0]);
  }
})();
nt.on("context", () => {
  labels();
  void (async () => {
    const config = await readConfig();
    showActive = config.showActive;
    showFeedbackBlock(config.showFeedback);
    renderCard();
  })();
});
