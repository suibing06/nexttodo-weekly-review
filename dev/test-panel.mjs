// Next panel: shows this week's live X / Y count (no saved report needed) and reacts to events.
import { open, reporter } from "./smoke.mjs";

const { check, done } = reporter();

{
  const { browser, page, errors } = await open("next");
  check("panel renders without page errors", errors.length === 0, errors.join(" | "));
  const label = (await page.locator(".fortune").textContent()) || "";
  check("panel shows a completion fraction without a saved report", /本周已完成 10 \/ \d+ 项/.test(label), label);

  await page.evaluate(() => window.__handlers.data && window.__handlers.data());
  await page.waitForTimeout(120);
  check("panel reacts to data events without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

{
  const { browser, page, errors } = await open("next", "lang=en");
  const label = (await page.locator(".fortune").textContent()) || "";
  check("English panel label is translated", /Done this week 10 \/ \d+ items/.test(label), label);
  check("English panel renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

process.exit(done() ? 1 : 0);
