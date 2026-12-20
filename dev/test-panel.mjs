// Next panel: shows this week's completion count and reacts to data/context events.
import { open, reporter } from "./smoke.mjs";

const { check, done } = reporter();

{
  const { browser, page, errors } = await open("next");
  check("panel renders without page errors", errors.length === 0, errors.join(" | "));
  const label = (await page.locator(".fortune").textContent()) || "";
  check("panel shows a completion fraction", /\d+\s*\/\s*\d+/.test(label), label);

  // A data event after a generated report refreshes the count.
  await page.evaluate(() => window.__handlers.data && window.__handlers.data());
  await page.waitForTimeout(120);
  check("panel reacts to data events without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

{
  const { browser, page, errors } = await open("next", "lang=en");
  const label = (await page.locator(".fortune").textContent()) || "";
  check("English panel label is translated", /Done this week/i.test(label), label);
  check("English panel renders without errors", errors.length === 0, errors.join(" | "));
  await browser.close();
}

process.exit(done() ? 1 : 0);
