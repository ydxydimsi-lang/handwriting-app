// 用法：node scripts/seams/screenshot.mjs [輸出.png] [--only=英智高京算]
// 將 game-design/seam-audit/audit.html 截圖，方便目測核對（Windows Chrome / Edge 自動搵）。
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? join(root, 'game-design', 'seam-audit', 'audit.png');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const exe = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.goto(pathToFileURL(join(root, 'game-design', 'seam-audit', 'audit.html')).href);
if (only) {
  await page.evaluate((chars) => {
    for (const card of document.querySelectorAll('.card')) {
      const c = card.querySelector('h3')?.firstChild?.textContent?.trim() ?? '';
      if (!chars.includes(c)) card.remove();
    }
  }, only);
}
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log('saved', out);
