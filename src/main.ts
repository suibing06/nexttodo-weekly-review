// The report page: a readable weekly card first, a copyable text second.
import "./style.css";
import { readConfig } from "./config.ts";
import { generateReport, markdownFor } from "./report.ts";
import { readHistory } from "./storage.ts";
import { langOf, say } from "./text.ts";
import {
  cardSummary,
  mergeLines,
  needsFolderLabel,
  spanText,
  type CardSummary,
  type MergedLine,
  type WeeklyReport,
} from "./week.ts";

const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const generate = $<HTMLElement>("#generate");
const copy = $<HTMLElement>("#copy");
const copyStatus = $("#copy-status");
const reportText = $<HTMLTextAreaElement>("#report-text");
const completedList = $("#completed-list");
const activeList = $("#active-list");
const showAll = $<HTMLButtonElement>("#show-all");
const showRest = $<HTMLButtonElement>("#show-rest");

let busy = false;
let current: WeeklyReport | null = null;
let summary: CardSummary | null = null;
let allDone = false;
let allActive = false;

function labels() {
  const t = say();
  document.documentElement.lang = nt.context.language;
  $("#title").textContent = t.title;
  generate.textContent = t.generate;
  copy.textContent = t.copy;
  $("#good-heading").textContent = t.goodHeading;
  $("#next-heading").textContent = t.nextHeading;
  $("#completed-heading").textContent = t.completedHeading;
  $("#active-heading").textContent = t.activeHeading;
  $("#done-label").textContent = t.metricDone;
  $("#active-label").textContent = t.metricActive;
  $("#overdue-label").textContent = t.metricOverdue;
  $("#history-heading").textContent = t.history;
}

function folderPrefix(line: MergedLine, showFolders: boolean): string {
  return showFolders && line.folders.length ? `${line.folders.join(" / ")} · ` : "";
}

function doneMeta(line: MergedLine, t: ReturnType<typeof say>): string {
  const span = spanText(line);
  const times = t === say("en") ? `${line.count}×` : `${line.count} 次`;
  return span ? `${times}（${span}）` : times;
}

function activeMeta(line: MergedLine): string {
  if (line.overdueDays > 0) return `已逾期 ${line.overdueDays} 天`;
  return line.last ? `截止 ${line.last.slice(5).replace("-", "/")}` : "";
}

function renderRows(container: HTMLElement, lines: MergedLine[], showFolders: boolean, kind: "done" | "active", t: ReturnType<typeof say>) {
  container.replaceChildren(
    ...lines.map((line) => {
      const row = document.createElement("div");
      row.className = "row";
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = `${folderPrefix(line, showFolders)}${line.title}`;
      const meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = kind === "done" ? doneMeta(line, t) : activeMeta(line);
      row.append(name, meta);
      return row;
    }),
  );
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

  const doneMerged = mergeLines(current.completed);
  const showFolders = needsFolderLabel(current.completed);
  const doneShown = allDone ? doneMerged : doneMerged.slice(0, 5);
  renderRows(completedList, doneShown, showFolders, "done", t);
  showAll.hidden = doneMerged.length <= 5;
  showAll.textContent = t.showAll(current.completed.length);

  const activeShowFolders = needsFolderLabel(current.active);
  const urgent = summary.urgent;
  const activeShown = allActive ? [...urgent, ...summary.quiet] : urgent;
  renderRows(activeList, activeShown, activeShowFolders, "active", t);
  showRest.hidden = allActive || summary.quietCount <= 0;
  showRest.textContent = t.moreActive(summary.quietCount);
}

function show(reportValue: WeeklyReport, markdown: string) {
  current = reportValue;
  summary = cardSummary(reportValue);
  reportText.value = markdown;
  renderCard();
}

async function refreshHistory() {
  const items = await readHistory();
  const t = say();
  $("#history-list").replaceChildren(
    ...items.map((item) => {
      const row = document.createElement("div");
      row.className = "history-item";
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
      row.append(name, view, again);
      return row;
    }),
  );
  if (!items.length) $("#history-list").textContent = t.noHistory;
}

async function viewHistory(item: WeeklyReport) {
  show(item, await markdownFor(item));
}

async function runGenerate(date?: Date) {
  if (busy) return;
  busy = true;
  const t = say();
  generate.textContent = t.generating;
  try {
    const result = await generateReport(await readConfig(), langOf(), date);
    show(result.report, result.markdown);
    if (!result.saved) await nt.ui.toast(t.saveFailed);
    await refreshHistory();
  } catch (error) {
    await nt.ui.toast(error instanceof Error ? error.message : String(error));
  } finally {
    busy = false;
    generate.textContent = t.generate;
  }
}

async function regenerate(item: WeeklyReport) {
  const [y, m, d] = item.startKey.split("-").map(Number);
  await runGenerate(new Date(y, m - 1, d, 12));
}

generate.addEventListener("click", () => void runGenerate());
showAll.addEventListener("click", () => {
  allDone = !allDone;
  renderCard();
});
showRest.addEventListener("click", () => {
  allActive = true;
  renderCard();
});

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

labels();
void refreshHistory();
void (async () => {
  const items = await readHistory();
  if (items.length) await viewHistory(items[0]);
})();
nt.on("context", () => labels());
