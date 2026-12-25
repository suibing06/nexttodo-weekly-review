// Report page: completed rows are all expanded (no merge/collapse), active/next are direct rows,
// copy Markdown, view history, regenerate.
import { open, reporter } from "./smoke.mjs";

const { check, done } = reporter();

{
  const { browser, page, errors } = await open("index");
  check("report page renders without page errors", errors.length === 0, errors.join(" | "));
  check("history list is pre-populated from storage", (await page.locator(".history-item").count()) >= 1);
  check("in-progress / overdue card is hidden by default", (await page.locator("#active-card").isVisible()) === false);
  check("all three top numbers always stay visible", (await page.locator("#metric-done").isVisible()) && (await page.locator("#metric-active").isVisible()) && (await page.locator("#metric-overdue").isVisible()));
  check("do-now card and its switch are gone", (await page.locator("#now-card").count()) === 0);
  check("no merge/show-all button remains", (await page.locator("#show-all").count()) === 0 && (await page.locator("#show-rest").count()) === 0);
  check("cards are titled 本周完成 / 未完成 / 逾期", ((await page.locator("#completed-heading").textContent()) || "").trim() === "本周完成" && ((await page.locator("#active-heading").textContent()) || "").trim() === "未完成 / 逾期");
  const nextHeading = (await page.locator("#next-todo-heading").textContent()) || "";
  check("next-todo card is titled", nextHeading.length > 0, nextHeading);

  // Generate this week's report.
  await page.locator("#generate").click();
  await page.waitForTimeout(450);
  const headline = (await page.locator("#headline").textContent()) || "";
  check("generate fills a non-empty headline", headline.length > 0, headline);
  const doneCount = Number((await page.locator("#done-count").textContent()) || "0");
  check("completed metric is counted", doneCount >= 2, String(doneCount));
  check("scope note stays hidden when the scope is all tasks", await page.locator("#scope-note").isHidden());

  const rows = await page.locator("#completed-list .row .name").allTextContents();
  check("completed list shows one row per completion (no collapse)", rows.length === doneCount, `${rows.length} rows vs metric ${doneCount}`);
  const completedText = rows.join("\n");
  check("plain task finished via done_at appears in the done card", completedText.includes("普通完成的任务"), completedText);
  check("legacy-record plain task still counts from done_at", completedText.includes("旧记录但今天完成的任务"), completedText);
  check("ending record: repeated records count, done_at is not added again", rows.filter((t) => t.includes("多次完成记录的普通任务")).length === 2, completedText);
  check("repeating task counts its completion records", rows.filter((t) => t.includes("每日打卡")).length === 2, completedText);
  check(
    "different tasks with bracketed suffixes stay separate",
    rows.filter((t) => t.includes("清游戏日常（上午）")).length === 1 && rows.filter((t) => t.includes("清游戏日常（下午）")).length === 1,
    completedText,
  );
  check("completed rows are grouped by day", (await page.locator("#completed-list .day-head").count()) >= 1);

  // The error log & feedback block is opt-in and hidden by default on the report page.
  check("feedback block is hidden by default", (await page.locator("#feedback").isHidden()) && (await page.locator("#feedback .feedback-copy").count()) === 1);

  const md = await page.locator("#report-text").inputValue();
  check("default Markdown has three sections (no in-progress section)", ["# 周报", "一、", "二、", "三、"].every((s) => md.includes(s)) && !md.includes("二、进行中"), md.slice(0, 200));
  check("copied Markdown omits the uncategorized prefix by default", md.includes("未分类的听书记录") && !md.includes("【未分类】"), md.slice(0, 200));
  check("Markdown lists every completion", md.split("## 二、")[0].includes("清游戏日常（上午）") && md.split("## 二、")[0].includes("清游戏日常（下午）"), md.slice(0, 400));

  // Next-week section must not list the completed or dropped tasks.
  const nextSection = md.split("## 二、")[1]?.split("## 三、")[0] || "";
  check("next-week section excludes completed/dropped tasks", !nextSection.includes("已完成但下周截止") && !nextSection.includes("已删但下周截止"), nextSection.slice(0, 160));

  // The on-page "下周待办" card lists next week's tasks.
  check("next-todo card is visible with a next-week task", (await page.locator("#next-todo-card").isVisible()) && (await page.locator("#next-todo-list").textContent()).includes("下周要交的表"), (await page.locator("#next-todo-list").textContent()) || "");

  // Copy writes the same text to the device clipboard.
  await page.locator("#copy").click();
  await page.waitForTimeout(120);
  check("copy sends the report text to the device", (await page.evaluate(() => window.__copied || "")) === md);

  // History view and regenerate both work without errors.
  const regenButtons = page.locator(".history-item button", { hasText: /重新生成/ });
  await regenButtons.first().click();
  await page.waitForTimeout(450);
  check("regenerate from history keeps the page error-free", errors.length === 0, errors.join(" | "));
  check("generate stored a report this week", (await page.evaluate(() => Object.keys(window.__store).filter((k) => k.startsWith("report:")))).length >= 2);

  await browser.close();
}

{
  // With the setting on, the card, the two top numbers and the Markdown section all come back.
  const { browser, page, errors } = await open("index", "showactive=1");
  await page.locator("#generate").click();
  await page.waitForTimeout(400);
  check("in-progress / overdue card shows when the setting is on", (await page.locator("#active-card").isVisible()) === true);
  const activeText = (await page.locator("#active-list").textContent()) || "";
  check("unfinished card includes an overdue task", activeText.includes("已逾期未完成"), activeText);
  check("unfinished card includes a future-start task", activeText.includes("开始日在未来"), activeText);
  const md = await page.locator("#report-text").inputValue();
  check("Markdown with the setting on has four sections", ["一、", "二、进行中", "三、", "四、"].every((s) => md.includes(s)), md.slice(0, 200));
  const activeSection = md.split("## 二、进行中")[1]?.split("## 三、")[0] || "";
  check("active Markdown section lists the overdue task", activeSection.includes("已逾期未完成"), activeSection.slice(0, 200));
  check("showactive page renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

{
  // Folder scope: the page must warn that the data may be incomplete.
  const { browser, page, errors } = await open("index", "scope=f1");
  await page.locator("#generate").click();
  await page.waitForTimeout(400);
  const note = (await page.locator("#scope-note").textContent()) || "";
  check("scope note is shown when a folder scope is set", (await page.locator("#scope-note").isVisible()) && note.includes("当前仅统计所选文件夹"), note);
  check("scoped page renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

{
  // With the setting on, copied Markdown keeps the 【未分类】 prefix.
  const { browser, page, errors } = await open("index", "showuncategorized=1");
  await page.locator("#generate").click();
  await page.waitForTimeout(400);
  const md = await page.locator("#report-text").inputValue();
  check("copied Markdown keeps the uncategorized prefix when the setting is on", md.includes("【未分类】未分类的听书记录"), md.slice(0, 200));
  check("prefixed page renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

{
  // English interface: card copy is English too.
  const { browser, page, errors } = await open("index", "lang=en");
  await page.locator("#generate").click();
  await page.waitForTimeout(450);
  const good = (await page.locator("#good-text").textContent()) || "";
  check("English card headline text is English", /Done|This week|week|record/i.test(good), good);
  check("English cards are titled", ((await page.locator("#active-heading").textContent()) || "").trim() === "Unfinished / overdue");
  check("English report page renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

{
  // Empty data still produces a complete template with no crash (show the optional card too).
  const { browser, page, errors } = await open("index", "empty=1&showactive=1");
  await page.locator("#generate").click();
  await page.waitForTimeout(400);
  check("empty data still generates a full template", ((await page.locator("#report-text").inputValue()) || "").includes("暂无记录"));
  check("empty done card shows a readable empty state", ((await page.locator("#completed-list").textContent()) || "").includes("暂无完成记录"));
  check("empty unfinished card shows a readable empty state", ((await page.locator("#active-list").textContent()) || "").includes("暂无未完成事项"));
  check("next-todo card stays visible with an empty state when no tasks are due next week", (await page.locator("#next-todo-card").isVisible()) && ((await page.locator("#next-todo-list").textContent()) || "").includes("暂无下周待办"));
  check("empty data page renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

{
  // With the opt-in switch on, the feedback block appears on the report page only:
  // diagnostics, uncaught-error logging, copy, open feedback page and clear.
  const { browser, page, errors } = await open("index", "showfeedback=1");
  await page.locator("#generate").click();
  await page.waitForTimeout(450);
  const doneCount = Number((await page.locator("#done-count").textContent()) || "0");
  check("feedback block appears when the switch is on", await page.locator("#feedback").isVisible());
  const diagText = (await page.locator("#feedback .feedback-log").inputValue()) || "";
  check("stats diagnostic is recorded after generate", diagText.includes("统计诊断") && diagText.includes(`本周完成=${doneCount}`) && diagText.includes("版本："), diagText.slice(0, 240));
  check("stats diagnostic never includes task titles", !diagText.includes("普通完成的任务") && !diagText.includes("每日打卡"), diagText.slice(0, 400));
  check("feedback count notes the diagnostic", ((await page.locator("#feedback .feedback-count").textContent()) || "").includes("统计诊断"));

  await page.locator("#feedback .feedback-clear").click();
  await page.waitForTimeout(150);
  check("clear asks for confirmation and empties the log", ((await page.evaluate(() => window.__confirmed || []))).length === 1 && ((await page.locator("#feedback .feedback-log").inputValue()) || "") === "" && ((await page.locator("#feedback .feedback-count").textContent()) || "").includes("暂无错误记录"));

  await page.evaluate(() => { setTimeout(() => { throw new Error("测试错误 boom"); }, 0); });
  await page.waitForTimeout(250);
  const logText = (await page.locator("#feedback .feedback-log").inputValue()) || "";
  check("uncaught errors are logged with environment info", logText.includes("测试错误 boom") && logText.includes("版本：") && logText.includes("插件："), logText.slice(0, 220));
  check("error count updates", ((await page.locator("#feedback .feedback-count").textContent()) || "").includes("1 条记录"));
  await page.locator("#feedback .feedback-copy").click();
  await page.waitForTimeout(150);
  check("copy exports the full error log", ((await page.evaluate(() => window.__copied || ""))).includes("测试错误 boom"));
  await page.locator("#feedback .feedback-open").click();
  await page.waitForTimeout(200);
  const opened = await page.evaluate(() => window.__openedUrl || "");
  check("open feedback points at GitHub issues with a prefilled title", opened.startsWith("https://github.com/suibing06/nexttodo-weekly-review/issues/new?title=") && opened.includes("issues/new"), opened);
  check("feedback page renders without unexpected errors", errors.every((e) => e.includes("测试错误 boom")), errors.join(" | "));
  await browser.close();
}

process.exit(done() ? 1 : 0);
