// Settings: week start, scope, tone, optional AI, optional reminder, retention.
import "./settings.css";
import { readConfig, writeConfig } from "./config.ts";
import { installErrorHooks, logError } from "./log.ts";
import { normalizeReminderTime, normalizeReminderWeekday, syncReminder } from "./reminder.ts";
import { ALL_SCOPE, folderIdToScopeValue, scopeChoices, scopeValueToFolderId, type ScopeFolder } from "./scope.ts";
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
const reminderDay = $<NtSelect>("#reminder-day");
const reminderTime = $<HTMLInputElement>("#reminder-time");
const showActiveSwitch = $<NtSwitch>("#show-active");
const showUncategorizedSwitch = $<NtSwitch>("#show-uncategorized");
const showFeedbackSwitch = $<NtSwitch>("#show-feedback");
const save = $<HTMLElement>("#save");

let config: ReportConfig | null = null;
let optionsLang = "";

function options(t: ReturnType<typeof say>) {
  if (optionsLang === nt.context.language) return;
  optionsLang = nt.context.language;
  weekStart.replaceChildren(
    new Option(t.followNextTodo, "follow"),
    new Option(t.monday, "monday"),
    new Option(t.sunday, "sunday"),
  );
  tone.replaceChildren(new Option(t.formal, "formal"), new Option(t.concise, "concise"), new Option(t.casual, "casual"));
  keep.replaceChildren(new Option("4", "4"), new Option("12", "12"), new Option("24", "24"));
  reminderDay.replaceChildren(...t.weekdays.map((name, index) => new Option(name, String(index + 1))));
}

async function scopeOptions(selectedId: string | null) {
  const t = say();
  let folders: ScopeFolder[] = [];
  try {
    folders = ((await nt.data()).folders ?? []) as ScopeFolder[];
  } catch {
    // Scope stays usable with just "all tasks" when data is unavailable.
  }
  const choices = scopeChoices(folders, t.allTasks, selectedId);
  scope.replaceChildren(...choices.map((c) => new Option(c.label, c.value)));
  // A folder that was deleted meanwhile falls back to "all tasks".
  scope.value = choices.some((c) => c.value === folderIdToScopeValue(selectedId)) ? folderIdToScopeValue(selectedId) : ALL_SCOPE;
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
  $("#reminder-day-label").textContent = t.reminderDay;
  $("#reminder-time-label").textContent = t.reminderTime;
  reminderDay.setAttribute("aria-label", t.reminderDay);
  $("#show-active-label").textContent = t.showActive;
  $("#show-active-sub").textContent = t.showActiveSub;
  $("#show-uncategorized-label").textContent = t.showUncategorized;
  $("#show-uncategorized-sub").textContent = t.showUncategorizedSub;
  $("#show-feedback-label").textContent = t.showFeedback;
  $("#show-feedback-sub").textContent = t.showFeedbackSub;
  $("#ai-note").textContent = t.aiNote;
  save.textContent = t.save;
  weekStart.value = c.weekStart;
  const scopeValue = folderIdToScopeValue(c.scopeFolderId);
  scope.value = [...scope.querySelectorAll("option")].some((o) => o.value === scopeValue) ? scopeValue : ALL_SCOPE;
  tone.value = c.tone;
  keep.value = String(c.keepWeeks);
  aiSwitch.checked = c.aiEnabled;
  reminderSwitch.checked = c.autoReminder;
  reminderDay.value = String(normalizeReminderWeekday(c.reminderWeekday));
  reminderTime.value = normalizeReminderTime(c.reminderTime);
  reminderDay.toggleAttribute("disabled", !nt.context.can.notify);
  reminderTime.disabled = !nt.context.can.notify;
  showActiveSwitch.checked = c.showActive;
  showUncategorizedSwitch.checked = c.showUncategorized;
  showFeedbackSwitch.checked = c.showFeedback;
  reminderSwitch.toggleAttribute("disabled", !nt.context.can.notify);
}

save.addEventListener("click", () => {
  void (async () => {
    const next: ReportConfig = {
      weekStart: weekStart.value === "monday" || weekStart.value === "sunday" ? weekStart.value : "follow",
      scopeFolderId: scopeValueToFolderId(scope.value),
      tone: tone.value === "concise" || tone.value === "casual" ? tone.value : "formal",
      aiEnabled: aiSwitch.checked,
      autoReminder: nt.context.can.notify && reminderSwitch.checked,
      reminderWeekday: normalizeReminderWeekday(reminderDay.value),
      reminderTime: normalizeReminderTime(reminderTime.value),
      showActive: showActiveSwitch.checked,
      showUncategorized: showUncategorizedSwitch.checked,
      showFeedback: showFeedbackSwitch.checked,
      keepWeeks: keep.value === "4" ? 4 : keep.value === "24" ? 24 : 12,
    };
    try {
      await writeConfig(next);
      // Reschedule (or cancel) right away; the background may not see a config-only change.
      await syncReminder(next);
      config = next;
      await nt.ui.toast(say().saved);
    } catch (error) {
      void logError("settings", error, "save");
      await nt.ui.toast(say().saveFailed);
    }
  })();
});

installErrorHooks("settings");
void (async () => {
  config = await readConfig();
  await scopeOptions(config.scopeFolderId);
  render();
})();
nt.on("context", () => {
  if (config) render();
});
