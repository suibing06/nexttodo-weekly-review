// Friday 18:00 reminder. No polling: one notification is scheduled, and the page can always
// compute a missing report on demand.
import { readConfig } from "./config.ts";
import { generateReport } from "./report.ts";
import { langOf, say } from "./text.ts";

const ID = "weekly-review-friday";

function nextFriday(): number {
  const now = new Date();
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0, 0, 0);
  const days = (5 - now.getDay() + 7) % 7;
  if (days === 0 && at.getTime() <= now.getTime()) at.setDate(at.getDate() + 7);
  else at.setDate(at.getDate() + days);
  return at.getTime();
}

async function schedule() {
  const config = await readConfig();
  if (!config.autoReminder || !nt.context.can.notify) return;
  const t = say();
  await nt.notify.schedule({
    id: ID,
    at: nextFriday(),
    title: t.title,
    body: t.reminderSub,
    card: false,
  });
}

nt.on("notification", ({ id }) => {
  if (id !== ID) return;
  void (async () => {
    const config = await readConfig();
    if (!config.autoReminder) return;
    try {
      await generateReport(config, langOf());
    } catch {
      // The page recomputes on demand; a missed background run must never block the user.
    }
    await schedule();
  })();
});

nt.on("context", () => void schedule());
void schedule();
