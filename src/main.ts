import type { Task } from "@nexttodo/plugin";
import "./style.css";

const list = document.querySelector<HTMLElement>("#list")!;

/** Today on this device, `YYYY-MM-DD`, as tasks' due dates are written. */
function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** Draws the tasks not done yet that are due today or earlier, the earliest first, as NextTodo's own rows. */
async function draw() {
  const { tasks } = await nt.data();
  const due = tasks
    .flatMap((task) => (task.status === "ready" || task.status === "waiting") && task.due && task.due.date <= today() ? [{ task, at: `${task.due.date} ${task.due.time ?? ""}` }] : [])
    .sort((a, b) => a.at.localeCompare(b.at));
  list.replaceChildren(...(due.length ? due.map(({ task }) => row(task)) : [empty()]));
  drawAtMidnight();
}

/** Draws again at midnight: today moves on with no data changing, so no `data` comes. */
let midnight = 0;
function drawAtMidnight() {
  const now = new Date();
  clearTimeout(midnight);
  midnight = setTimeout(() => void draw(), new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime());
}

function row(task: Task) {
  const row = document.createElement("nt-task");
  row.setAttribute("task", task.id);
  return row;
}

function empty() {
  const empty = document.createElement("nt-empty");
  empty.setAttribute("icon", "circle-check");
  empty.textContent = nt.context.language === "zh" ? "今天没有要截止的事项" : "Nothing due today";
  return empty;
}

nt.on("data", () => void draw());
nt.on("context", () => void draw());
void draw();
