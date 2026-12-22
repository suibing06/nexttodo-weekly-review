// Read-only card at the top of Next: this week's done / total count, computed live from nt.data()
// (never from a saved report, so it always shows numbers). The host has no API to open a plugin page
// from a panel, so this card is display-only — no tap, no toast.
import "./panel.css";
import { installErrorHooks, logError } from "./log.ts";
import { currentWeekProgress } from "./report.ts";
import { say } from "./text.ts";

const box = document.querySelector<HTMLElement>("#panel")!;
let seq = 0;

async function draw() {
  const mine = ++seq;
  const t = say();
  let count = "0 / 0";
  try {
    const progress = await currentWeekProgress();
    count = `${progress.done} / ${progress.total}`;
  } catch (error) {
    // Keep a readable 0 / 0 if the host data is temporarily unavailable.
    void logError("panel", error, "draw");
  }
  if (mine !== seq) return;
  const row = document.createElement("div");
  row.className = "fortune";
  const label = document.createElement("span");
  label.textContent = t.panelCount(count);
  row.append(label);
  box.replaceChildren(row);
}

installErrorHooks("panel");
void draw();
nt.on("data", () => void draw());
nt.on("context", () => void draw());
