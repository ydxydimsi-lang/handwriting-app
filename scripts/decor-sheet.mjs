// 裝飾錨點比較圖：npm run dev (port 5173) 之後 node scripts/decor-sheet.mjs [url]
import { chromium } from 'playwright-core';
const BASE = process.argv[2] ?? 'http://localhost:5173/';
const OUT = new URL('../screenshots/', import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 2 });
await page.goto(`${BASE}decor-sheet.html`, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.locator('.decor-sheet').screenshot({ path: `${OUT}decor-anchors-sheet.png` });
console.log(`wrote ${OUT}decor-anchors-sheet.png`);
await browser.close();
