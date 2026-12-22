// Weekly reminder: one scheduled notification for the chosen weekday/time, no polling. When it
// fires, generate this week's report and schedule the next occurrence. The page can always compute
// a missing report on demand, so a missed background run never blocks the user.
import { readConfig } from "./config.ts";
import { installErrorHooks, logError } from "./log.ts";
import { generateReport } from "./report.ts";
import { REMINDER_ID, syncReminder } from "./reminder.ts";
import { langOf } from "./text.ts";

async function schedule() {
  try {
    await syncReminder(await readConfig());
  } catch (error) {
    // A failed schedule must never break the page; it can still generate on demand.
    void logError("background", error, "schedule");
  }
}

nt.on("notification", ({ id }) => {
  if (id !== REMINDER_ID) return;
  void (async () => {
    const config = await readConfig();
    if (config.autoReminder) {
      try {
        await generateReport(config, langOf(), { trigger: "background" });
      } catch (error) {
        // The page recomputes on demand; a missed background run must never block the user.
        void logError("background", error, "generate");
      }
    }
    await schedule();
  })();
});

installErrorHooks("background");
nt.on("context", () => void schedule());
void schedule();
