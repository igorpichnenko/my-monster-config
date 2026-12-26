#!/usr/bin/env node
// web-check — скриншот страницы + ошибки консоли/сети для агентов.
// Использование:
//   node web-check.mjs <url> [--out <файл.png>] [--width 1280] [--height 900]
//                 [--full] [--wait <мс>] [--selector <css>] [--timeout <мс>]
// Вывод: JSON { screenshot, consoleErrors, pageErrors, failedRequests, title, url }
import puppeteer from "puppeteer";

const args = process.argv.slice(2);
const get = (name, dflt) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : dflt; };
const has = (name) => args.includes(`--${name}`);

const url = args.find((a, i) => !a.startsWith("--") && (i === 0 || !args[i - 1].startsWith("--")));
if (!url) { console.error("usage: web-check.mjs <url> [opts]"); process.exit(2); }

const out = get("out", `/tmp/web-check-${Date.now()}.png`);
const width = +get("width", 1280), height = +get("height", 900);
const waitMs = +get("wait", 1500), timeout = +get("timeout", 30000);
const selector = get("selector", null);

const consoleErrors = [], pageErrors = [], failedRequests = [];
const browser = await puppeteer.launch({ headless: "new", args: ["--no-sandbox", "--disable-dev-shm-usage"] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") consoleErrors.push(`[${m.type()}] ${m.text()}`); });
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("requestfailed", (r) => failedRequests.push(`${r.method()} ${r.url()} — ${r.failure()?.errorText}`));
  page.on("response", (r) => { if (r.status() >= 400) failedRequests.push(`HTTP ${r.status()} ${r.url()}`); });

  await page.goto(url, { waitUntil: "networkidle2", timeout });
  if (selector) await page.waitForSelector(selector, { timeout }).catch(() => consoleErrors.push(`[selector] не найден: ${selector}`));
  await new Promise((r) => setTimeout(r, waitMs));

  const title = await page.title();
  await page.screenshot({ path: out, fullPage: has("full") });
  console.log(JSON.stringify({ url, screenshot: out, title, consoleErrors, pageErrors, failedRequests }, null, 2));
} catch (e) {
  console.log(JSON.stringify({ url, error: String(e), consoleErrors, pageErrors, failedRequests }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}