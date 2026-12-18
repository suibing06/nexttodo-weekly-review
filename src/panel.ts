// Read-only card at the top of Next. A tap tries to open the plugin page; if this client
// doesn't support opening a page from a panel, it shows a toast instead.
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
  const open = document.createElement("button");
  open.type = "button";
  open.textContent = t.panelOpen;
  open.addEventListener("click", () => {
    void nt.ui
      .open(nt.context.plugin)
      .catch(() => void nt.ui.toast(t.panelOpen));
  });
  row.append(label, open);
  box.replaceChildren(row);
}

void draw();
nt.on("data", () => void draw());
nt.on("context", () => void draw());
