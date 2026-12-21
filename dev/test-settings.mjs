// Settings page: every select opens through nt.ui.choose with valid options, values round-trip.
// This is the exact surface that used to crash with "plugin error" on phones (empty option value).
import { open, reporter } from "./smoke.mjs";

const { check, done } = reporter();

{
  const { browser, page, errors } = await open("settings");
  check("settings page renders without page errors", errors.length === 0, errors.join(" | "));

  for (const id of ["week-start", "scope", "tone", "keep"]) {
    const opts = await page.locator(`#${id}`).evaluate((el) => [...el.options].map((o) => ({ value: o.value, label: o.textContent })));
    check(`${id} has non-empty, unique option values`, opts.length > 0 && opts.every((o) => o.value && o.label) && new Set(opts.map((o) => o.value)).size === opts.length, JSON.stringify(opts));
  }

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
  await page.locator("#ai").click();
  // Both display switches are off by default and can be turned on.
  check("show-in-progress switch defaults off", (await page.locator("#show-active").evaluate((el) => el.checked)) === false);
  check("show-do-now switch defaults off", (await page.locator("#show-now").evaluate((el) => el.checked)) === false);
  check("switch sub copy is the simple wording", ((await page.locator("#show-now-sub").textContent()) || "").includes("已设开始时间") && ((await page.locator("#show-active-sub").textContent()) || "").includes("未设开始时间"));
  await page.locator("#show-now").click();
  check("show-uncategorized switch defaults off", (await page.locator("#show-uncategorized").evaluate((el) => el.checked)) === false);
  await page.locator("#show-active").click();
  await page.locator("#show-uncategorized").click();
  await page.locator("#save").click();
  await page.waitForTimeout(150);
  const saved = await page.evaluate(() => (window.__written || []).filter(([k]) => k === "reviewConfig").pop()?.[1]);
  check("saved config round-trips the chosen values", saved && saved.scopeFolderId === "f3" && saved.weekStart === "sunday" && saved.tone === "concise" && saved.keepWeeks === 24 && saved.aiEnabled === true && saved.showNow === true && saved.showActive === true && saved.showUncategorized === true, JSON.stringify(saved));
  check("save shows a success toast", (await page.evaluate(() => window.__toasts || [])).some((t) => /已保存|Saved/.test(t)));

  await browser.close();
}

{
  // Choosing "all tasks" stores null, not the sentinel string.
  const { browser, page } = await open("settings");
  await page.locator("#scope").evaluate((el) => { el.value = "__all__"; });
  await page.locator("#save").click();
  await page.waitForTimeout(120);
  const saved = await page.evaluate(() => (window.__written || []).filter(([k]) => k === "reviewConfig").pop()?.[1]);
  check("all-tasks sentinel saves as null scopeFolderId", saved && saved.scopeFolderId === null, JSON.stringify(saved));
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
