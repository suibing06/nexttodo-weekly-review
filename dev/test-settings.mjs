// Settings page: every select opens through nt.ui.choose with valid options, values round-trip.
// This is the exact surface that used to crash with "plugin error" on phones (empty option value).
import { open, reporter } from "./smoke.mjs";

const { check, done } = reporter();

{
  const { browser, page, errors } = await open("settings");
  check("settings page renders without page errors", errors.length === 0, errors.join(" | "));
  check("error log & feedback block is never rendered on settings", (await page.locator("#feedback").count()) === 0 && (await page.locator("#feedback .feedback-copy").count()) === 0);

  for (const id of ["week-start", "scope", "tone", "keep"]) {
    const opts = await page.locator(`#${id}`).evaluate((el) => [...el.options].map((o) => ({ value: o.value, label: o.textContent })));
    check(`${id} has non-empty, unique option values`, opts.length > 0 && opts.every((o) => o.value && o.label) && new Set(opts.map((o) => o.value)).size === opts.length, JSON.stringify(opts));
  }

  // Week start: default follows NextTodo, with explicit Monday/Sunday overrides.
  const weekOpts = await page.locator("#week-start").evaluate((el) => [...el.options].map((o) => o.value));
  check("week-start lists follow/monday/sunday", JSON.stringify(weekOpts) === JSON.stringify(["follow", "monday", "sunday"]), JSON.stringify(weekOpts));
  check("week-start defaults to follow", (await page.locator("#week-start").evaluate((el) => el.value)) === "follow");

  // The old do-now / unfinished display switches are gone (#show-active is now "In progress / overdue").
  check("removed do-now switch is gone", (await page.locator("#show-now").count()) === 0 && (await page.locator("#show-unfinished").count()) === 0);

  // Reminder day/time: 7 weekdays, default Friday 18:00.
  const dayOpts = await page.locator("#reminder-day").evaluate((el) => [...el.options].map((o) => o.value));
  check("reminder-day lists ISO weekdays 1..7", JSON.stringify(dayOpts) === JSON.stringify(["1", "2", "3", "4", "5", "6", "7"]), JSON.stringify(dayOpts));
  check("reminder defaults to Friday 18:00", (await page.locator("#reminder-day").evaluate((el) => el.value)) === "5" && (await page.locator("#reminder-time").inputValue()) === "18:00");

  // scope must list the sentinel plus both folders (subfolder included).
  const scopeOpts = await page.locator("#scope").evaluate((el) => [...el.options].map((o) => o.value));
  check("scope lists all-tasks sentinel + folders including subfolder", scopeOpts.includes("__all__") && scopeOpts.includes("f1") && scopeOpts.includes("f3"), JSON.stringify(scopeOpts));

  // Clicking each select goes through nt.ui.choose and must not throw (the v1.1.1 regression).
  for (const id of ["week-start", "scope", "tone", "keep"]) {
    await page.locator(`#${id}`).click();
    await page.waitForTimeout(60);
  }
  check("clicking every select raises no validation error", ((await page.evaluate(() => window.__errors || []))).length === 0, JSON.stringify(await page.evaluate(() => window.__errors || [])));

  // Choose a folder and save; the stored config must carry the real folder id, not the sentinel.
  await page.locator("#scope").evaluate((el) => { el.value = "f3"; });
  await page.locator("#week-start").evaluate((el) => { el.value = "sunday"; });
  await page.locator("#tone").evaluate((el) => { el.value = "concise"; });
  await page.locator("#keep").evaluate((el) => { el.value = "24"; });
  await page.locator("#reminder-day").evaluate((el) => { el.value = "7"; });
  await page.locator("#reminder-time").fill("09:30");
  await page.locator("#ai").click();
  await page.locator("#reminder").click();
  check("show-in-progress switch defaults off", (await page.locator("#show-active").evaluate((el) => el.checked)) === false);
  await page.locator("#show-active").click();
  check("show-uncategorized switch defaults off", (await page.locator("#show-uncategorized").evaluate((el) => el.checked)) === false);
  await page.locator("#show-uncategorized").click();
  check("show-feedback switch defaults off", (await page.locator("#show-feedback").evaluate((el) => el.checked)) === false);
  await page.locator("#show-feedback").click();
  await page.locator("#save").click();
  await page.waitForTimeout(200);
  const saved = await page.evaluate(() => (window.__written || []).filter(([k]) => k === "reviewConfig").pop()?.[1]);
  check("saved config round-trips the chosen values", saved && saved.scopeFolderId === "f3" && saved.weekStart === "sunday" && saved.tone === "concise" && saved.keepWeeks === 24 && saved.aiEnabled === true && saved.showActive === true && saved.showUncategorized === true && saved.showFeedback === true, JSON.stringify(saved));
  check("saved config has custom reminder day/time", saved && saved.reminderWeekday === 7 && saved.reminderTime === "09:30" && saved.autoReminder === true, JSON.stringify(saved));
  check("saved config has no removed do-now flag", saved && !("showNow" in saved), JSON.stringify(saved));
  const scheduled = await page.evaluate(() => window.__scheduled || null);
  const when = scheduled ? new Date(scheduled.at) : null;
  check("saving an enabled reminder schedules Sunday 09:30", scheduled && scheduled.id === "weekly-review-friday" && when !== null && when.getDay() === 0 && when.getHours() === 9 && when.getMinutes() === 30 && scheduled.at > Date.now(), JSON.stringify(scheduled));
  check("save shows a success toast", (await page.evaluate(() => window.__toasts || [])).some((t) => /已保存|Saved/.test(t)));

  await browser.close();
}

{
  // Choosing "follow" stores follow; choosing "all tasks" stores null, not the sentinel string.
  const { browser, page } = await open("settings");
  await page.locator("#week-start").evaluate((el) => { el.value = "follow"; });
  await page.locator("#scope").evaluate((el) => { el.value = "__all__"; });
  await page.locator("#save").click();
  await page.waitForTimeout(120);
  const saved = await page.evaluate(() => (window.__written || []).filter(([k]) => k === "reviewConfig").pop()?.[1]);
  check("follow and all-tasks sentinel save as follow / null", saved && saved.weekStart === "follow" && saved.scopeFolderId === null, JSON.stringify(saved));
  check("show-in-progress stays off by default", saved && saved.showActive === false, JSON.stringify(saved));
  const cancelled = await page.evaluate(() => window.__cancelled || []);
  check("saving with the reminder off cancels any old schedule", cancelled.includes("weekly-review-friday"), JSON.stringify(cancelled));
  await browser.close();
}

{
  // English interface: labels translate, option values stay stable.
  const { browser, page, errors } = await open("settings", "lang=en");
  const title = await page.locator("#settings-title").textContent();
  check("English settings translates the title", /settings/i.test(title || ""), title);
  check("English settings renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

process.exit(done() ? 1 : 0);
