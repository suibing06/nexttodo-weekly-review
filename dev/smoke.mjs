// Shared helpers for the browser smoke tests.
import { chromium } from "playwright";

export const BASE = `http://127.0.0.1:${process.env.WEEKLY_PORT || "8899"}`;

export async function open(pageName, query = "") {
  const browser = await chromium.launch({ channel: "msedge" });
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/dev/test-${pageName}.html${query ? `?${query}` : ""}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(250);
  return { browser, page, errors };
}

export function reporter() {
  let failed = false;
  const check = (name, ok, detail = "") => {
    console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
    if (!ok) failed = true;
  };
  return { check, done: () => failed };
}
