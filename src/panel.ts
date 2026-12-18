// Read-only card at the top of Next: this week's completion count. The host has no API to
// open a plugin page from a panel, so this card is display-only — no tap, no toast.
import "./panel.css";
import { currentWeekReport } from "./report.ts";
import { say } from "./text.ts";

const box = document.querySelector<HTMLElement>("#panel")!;
let seq = 0;

async function draw() {
  const mine = ++seq;
  const t = say();
  const report = await currentWeekReport();
  if (mine !== seq) return;
  const row = document.createElement("div");
  row.className = "fortune";
  const label = document.createElement("span");
  const count = report ? `${report.completed.length} / ${report.completed.length + report.active.length}` : "—";
  label.textContent = `${t.panelLabel} ${count} 项`;
  row.append(label);
  box.replaceChildren(row);
}

void draw();
nt.on("data", () => void draw());
nt.on("context", () => void draw());
