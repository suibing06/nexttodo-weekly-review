// Report page: generate a card, copy Markdown, view history, regenerate, and show the card text.
import { open, reporter } from "./smoke.mjs";

const { check, done } = reporter();

{
  const { browser, page, errors } = await open("index");
  check("report page renders without page errors", errors.length === 0, errors.join(" | "));
  check("history list is pre-populated from storage", (await page.locator(".history-item").count()) >= 1);
  check("in-progress card is hidden by default", (await page.locator("#active-card").isVisible()) === false);
  check("do-now card is hidden by default", (await page.locator("#now-card").isVisible()) === false);
  check("cards are titled 现在能做 / 未完成事项", ((await page.locator("#now-heading").textContent()) || "").trim() === "现在能做" && ((await page.locator("#active-heading").textContent()) || "").trim() === "未完成事项");
  const nextHeading = (await page.locator("#next-todo-heading").textContent()) || "";
  check("next-todo card is titled", nextHeading.length > 0, nextHeading);

  // Generate this week's report.
  await page.locator("#generate").click();
  await page.waitForTimeout(450);
  const headline = (await page.locator("#headline").textContent()) || "";
  check("generate fills a non-empty headline", headline.length > 0, headline);
  const doneCount = (await page.locator("#done-count").textContent()) || "0";
  check("completed metric is counted", Number(doneCount) >= 2, doneCount);
  const completedText = (await page.locator("#completed-list").textContent()) || "";
  check("plain task finished via done_at appears in the done card", completedText.includes("普通完成的任务"), completedText);
  check(
    "legacy-record plain task still counts from done_at (missing-task regression)",
    completedText.includes("旧记录但今天完成的任务"),
    completedText,
  );
  check(
    "non-repeating task with several records counts once, not once per record",
    /多次完成记录的普通任务\s*1 次/.test(completedText),
    completedText,
  );
  check("repeating task counts its completion records", /每日打卡\s*2 次/.test(completedText), completedText);
  const md = await page.locator("#report-text").inputValue();
  check("Markdown text has all four sections", ["# 周报", "一、", "二、", "三、", "四、"].every((s) => md.includes(s)), md.slice(0, 120));
  check("copied Markdown omits the uncategorized prefix by default", md.includes("未分类的听书记录") && !md.includes("【未分类】"), md.slice(0, 200));

  // Next-week section must not list the completed or dropped tasks (bug 3).
  const third = md.split("## 三、")[1]?.split("## 四、")[0] || "";
  check("next-week section excludes completed/dropped tasks", !third.includes("已完成但下周截止") && !third.includes("已删但下周截止"), third.slice(0, 160));

  // The on-page "下周待办" card lists next week's tasks (report.next), and stays visible.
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
  // With the setting on, the in-progress card shows again and the next-todo card stays.
  const { browser, page, errors } = await open("index", "showactive=1");
  await page.locator("#generate").click();
  await page.waitForTimeout(400);
  check("in-progress card shows when the setting is on", (await page.locator("#active-card").isVisible()) === true);
  check("next-todo card still shows when in-progress is on", (await page.locator("#next-todo-card").isVisible()) === true);
  check("toggled page renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

{
  // With both switches on: do-now = tasks with a start date, unfinished = tasks without one.
  const { browser, page, errors } = await open("index", "shownow=1&showactive=1");
  await page.locator("#generate").click();
  await page.waitForTimeout(400);
  const nowText = (await page.locator("#now-list").textContent()) || "";
  const unfinishedText = (await page.locator("#active-list").textContent()) || "";
  check("do-now card shows when its switch is on", (await page.locator("#now-card").isVisible()) === true);
  check("unfinished card shows when its switch is on", (await page.locator("#active-card").isVisible()) === true);
  check("do-now lists tasks with a start date, even if future", nowText.includes("开始日在未来") && !nowText.includes("已逾期未完成"));
  check("unfinished lists tasks without a start date, including overdue", unfinishedText.includes("已逾期未完成") && !unfinishedText.includes("开始日在未来"));
  check("four-card page renders without errors", errors.length === 0, errors.join(" | "));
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
  // English interface: card copy is English too (after the language improvement).
  const { browser, page, errors } = await open("index", "lang=en");
  await page.locator("#generate").click();
  await page.waitForTimeout(450);
  const good = (await page.locator("#good-text").textContent()) || "";
  check("English card headline text is English", /Done|This week|week|record/i.test(good), good);
  check("English report page renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

{
  // Empty data still produces a complete template with no crash.
  const { browser, page, errors } = await open("index", "empty=1");
  await page.locator("#generate").click();
  await page.waitForTimeout(400);
  check("empty data still generates a full template", ((await page.locator("#report-text").inputValue()) || "").includes("暂无记录"));
  check("empty done card shows a readable empty state", ((await page.locator("#completed-list").textContent()) || "").includes("暂无完成记录"));
  check("next-todo card stays visible with an empty state when no tasks are due next week", (await page.locator("#next-todo-card").isVisible()) && ((await page.locator("#next-todo-list").textContent()) || "").includes("暂无下周待办"));
  check("empty data page renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

process.exit(done() ? 1 : 0);
