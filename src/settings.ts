// Settings: week start, scope, tone, optional AI, optional reminder, retention.
import "./settings.css";
import { readConfig, writeConfig } from "./config.ts";
import { say } from "./text.ts";
import type { ReportConfig } from "./week.ts";

type NtSelect = HTMLElement & { value: string };
type NtSwitch = HTMLElement & { checked: boolean };
const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;

const weekStart = $<NtSelect>("#week-start");
const scope = $<NtSelect>("#scope");
const tone = $<NtSelect>("#tone");
const keep = $<NtSelect>("#keep");
const aiSwitch = $<NtSwitch>("#ai");
const reminderSwitch = $<NtSwitch>("#reminder");
const save = $<HTMLElement>("#save");

let config: ReportConfig | null = null;
let optionsLang = "";

function options(t: ReturnType<typeof say>) {
  if (optionsLang === nt.context.language) return;
  optionsLang = nt.context.language;
  weekStart.replaceChildren(new Option(t.monday, "monday"), new Option(t.sunday, "sunday"));
  tone.replaceChildren(new Option(t.formal, "formal"), new Option(t.concise, "concise"), new Option(t.casual, "casual"));
  keep.replaceChildren(new Option("4", "4"), new Option("12", "12"), new Option("24", "24"));
}

async function scopeOptions() {
  const t = say();
  const current = scope.value;
  const items = [new Option(t.allTasks, "")];
  try {
    const { folders } = await nt.data();
    for (const folder of folders) items.push(new Option(folder.name, folder.id));
  } catch {
    // Scope stays usable with just "all tasks" when data is unavailable.
  }
  scope.replaceChildren(...items);
  scope.value = current || "";
}

function render() {
  const t = say();
  const c = config;
  if (!c) return;
  document.documentElement.lang = nt.context.language;
  $("#settings-title").textContent = t.settingsTitle;
  options(t);
  $("#week-start-sub").textContent = t.weekStartSub;
  $("#scope-sub").textContent = t.scopeSub;
  $("#tone-sub").textContent = t.toneSub;
  $("#keep-sub").textContent = t.keepSub;
  $("#ai-label").textContent = t.aiSwitch;
  $("#ai-sub").textContent = t.aiSwitchSub;
  $("#reminder-label").textContent = t.reminder;
  $("#reminder-sub").textContent = nt.context.can.notify ? t.reminderSub : t.reminderUnsupported;
  $("#ai-note").textContent = t.aiNote;
  save.textContent = t.save;
  weekStart.value = c.weekStart;
  scope.value = c.scopeFolderId ?? "";
  tone.value = c.tone;
  keep.value = String(c.keepWeeks);
  aiSwitch.checked = c.aiEnabled;
  reminderSwitch.checked = c.autoReminder;
  reminderSwitch.toggleAttribute("disabled", !nt.context.can.notify);
}

save.addEventListener("click", () => {
  void (async () => {
    const next: ReportConfig = {
      weekStart: weekStart.value === "sunday" ? "sunday" : "monday",
      scopeFolderId: scope.value || null,
      tone: tone.value === "concise" || tone.value === "casual" ? tone.value : "formal",
      aiEnabled: aiSwitch.checked,
      autoReminder: nt.context.can.notify && reminderSwitch.checked,
      keepWeeks: keep.value === "4" ? 4 : keep.value === "24" ? 24 : 12,
    };
    try {
      await writeConfig(next);
      config = next;
      await nt.ui.toast(say().saved);
    } catch {
      await nt.ui.toast(say().saveFailed);
    }
  })();
});

void (async () => {
  config = await readConfig();
  await scopeOptions();
  render();
})();
nt.on("context", () => {
  if (config) render();
});
