// The report page: generate, copy and browse past weeks.
import "./style.css";
import { readConfig } from "./config.ts";
import { generateReport, markdownFor } from "./report.ts";
import { readHistory } from "./storage.ts";
import { langOf, say } from "./text.ts";
import type { WeeklyReport } from "./week.ts";

const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const generate = $<HTMLElement>("#generate");
const copy = $<HTMLElement>("#copy");
const report = $("#report");
const reportText = $<HTMLTextAreaElement>("#report-text");
const status = $("#scope-note");
const copyStatus = $("#copy-status");
const historyList = $("#history-list");

let busy = false;

function labels() {
  const t = say();
  document.documentElement.lang = nt.context.language;
  $("#title").textContent = t.title;
  $("#subtitle").textContent = t.subtitle;
  generate.textContent = t.generate;
  copy.textContent = t.copy;
  $("#copy-hint").textContent = t.copyHint;
  $("#history-heading").textContent = t.history;
}

function show(reportValue: WeeklyReport, markdown: string) {
  report.textContent = markdown;
  reportText.value = markdown;
  status.hidden = !reportValue.scopeLimited;
  if (reportValue.scopeLimited) status.textContent = say().scopeNote;
}

async function refreshHistory() {
  const items = await readHistory();
  const t = say();
  historyList.replaceChildren(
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
  if (!items.length) historyList.textContent = t.noHistory;
}

async function viewHistory(item: WeeklyReport) {
  show(item, await markdownFor(item));
}

async function regenerate(item: WeeklyReport) {
  if (busy) return;
  busy = true;
  const t = say();
  generate.textContent = t.generating;
  try {
    const [y, m, d] = item.startKey.split("-").map(Number);
    const result = await generateReport(await readConfig(), langOf(), new Date(y, m - 1, d, 12));
    show(result.report, result.markdown);
    if (!result.saved) await nt.ui.toast(`${t.saveFailed}${result.saveError ? `（${result.saveError}）` : ""}`);
    if (result.report.aiError) await nt.ui.toast(result.report.aiError);
    await refreshHistory();
  } catch (error) {
    await nt.ui.toast(error instanceof Error ? error.message : String(error));
  } finally {
    busy = false;
    generate.textContent = t.generate;
  }
}

generate.addEventListener("click", () => {
  if (busy) return;
  busy = true;
  const t = say();
  generate.textContent = t.generating;
  void (async () => {
    try {
      const result = await generateReport(await readConfig(), langOf());
      show(result.report, result.markdown);
      if (!result.saved) await nt.ui.toast(`${t.saveFailed}${result.saveError ? `（${result.saveError}）` : ""}`);
      if (result.report.aiError) await nt.ui.toast(result.report.aiError);
      await refreshHistory();
    } catch (error) {
      await nt.ui.toast(error instanceof Error ? error.message : String(error));
    } finally {
      busy = false;
      generate.textContent = t.generate;
    }
  })();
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
  // Show this week's saved report immediately when it exists; never auto-call AI on page load.
  const items = await readHistory();
  if (items.length) await viewHistory(items[0]);
})();
nt.on("context", () => labels());
