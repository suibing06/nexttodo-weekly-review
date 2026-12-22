// "Error log & feedback" section shared by the report page and the settings page.
// The log is only exported when the user copies it or opens the feedback page; nothing is uploaded.
import "./feedback.css";
import { clearLog, logText, readDiagnosticText, readLog } from "./log.ts";
import { say } from "./text.ts";
import { PLUGIN_VERSION } from "./version.ts";

const FEEDBACK_URL = "https://github.com/suibing06/nexttodo-weekly-review/issues/new";

function copyText(text: string, fallback: HTMLTextAreaElement): Promise<boolean> {
  const device = nt.device;
  if (device && typeof device.copy === "function") {
    return device
      .copy(text)
      .then(() => true)
      .catch(() => {
        selectFallback(text, fallback);
        return false;
      });
  }
  selectFallback(text, fallback);
  return Promise.resolve(false);
}

function selectFallback(text: string, fallback: HTMLTextAreaElement): void {
  try {
    fallback.hidden = false;
    fallback.value = text;
    fallback.focus();
    fallback.select();
  } catch {
    // The user can still scroll to the textarea and copy by hand.
  }
}

/** Mounts the feedback block into `root`; safe to call once per page. */
export function mountFeedback(root: HTMLElement): void {
  const section = document.createElement("section");
  section.className = "feedback";
  const heading = document.createElement("h2");
  const sub = document.createElement("p");
  sub.className = "feedback-sub";
  const count = document.createElement("p");
  count.className = "feedback-count";
  const actions = document.createElement("div");
  actions.className = "feedback-actions";
  const copyBtn = document.createElement("nt-button");
  copyBtn.className = "feedback-copy";
  copyBtn.setAttribute("variant", "tonal");
  const openBtn = document.createElement("nt-button");
  openBtn.className = "feedback-open";
  openBtn.setAttribute("variant", "tonal");
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "feedback-clear";
  const logView = document.createElement("textarea");
  logView.className = "feedback-log";
  logView.readOnly = true;
  logView.hidden = true;
  logView.setAttribute("aria-label", "error log");
  actions.append(copyBtn, openBtn, clearBtn);
  section.append(heading, sub, count, actions, logView);
  root.replaceChildren(section);

  let entries = 0;

  async function refresh(): Promise<void> {
    const t = say();
    heading.textContent = t.feedbackHeading;
    sub.textContent = t.feedbackSub;
    copyBtn.textContent = t.copyLog;
    openBtn.textContent = t.openFeedback;
    clearBtn.textContent = t.clearLog;
    try {
      const [list, diag] = await Promise.all([readLog(), readDiagnosticText()]);
      entries = list.length;
      count.textContent = (entries ? t.feedbackCount(entries) : t.noLog) + (diag ? ` · ${t.diagIncluded}` : "");
      if (entries || diag) {
        logView.value = await logText();
        logView.hidden = false;
      } else {
        logView.value = "";
        logView.hidden = true;
      }
    } catch {
      entries = 0;
      count.textContent = t.noLog;
      logView.hidden = true;
    }
  }

  copyBtn.addEventListener("click", () => {
    void (async () => {
      const t = say();
      const text = await logText();
      const ok = await copyText(text, logView);
      await nt.ui.toast(ok ? t.logCopied : t.logCopyFailed);
    })();
  });

  openBtn.addEventListener("click", () => {
    void (async () => {
      const t = say();
      const text = await logText();
      const copied = await copyText(text, logView);
      if (copied) await nt.ui.toast(t.logCopied);
      const url = `${FEEDBACK_URL}?title=${encodeURIComponent(`${t.issueTitle} v${PLUGIN_VERSION}`)}&body=${encodeURIComponent(t.issueBody)}`;
      try {
        if (typeof nt.ui.openUrl === "function") await nt.ui.openUrl(url);
        else await nt.ui.toast(t.openFeedbackFailed);
      } catch {
        await nt.ui.toast(t.openFeedbackFailed);
      }
    })();
  });

  clearBtn.addEventListener("click", () => {
    void (async () => {
      const t = say();
      let ok = true;
      try {
        if (typeof nt.ui.confirm === "function") ok = await nt.ui.confirm(t.confirmClear);
      } catch {
        // Treat a failed confirmation as cancel.
        ok = false;
      }
      if (!ok) return;
      await clearLog();
      await refresh();
      await nt.ui.toast(t.logCleared);
    })();
  });

  nt.on("context", () => void refresh());
  if (typeof window !== "undefined") window.addEventListener("weekly-review-log", () => void refresh());
  void refresh();
}
