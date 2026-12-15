// 玩前提示截圖 → /workspace/game-design/screens-preplay/
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://localhost:4177/';
const OUT = '/workspace/game-design/screens-preplay/';
mkdirSync(OUT, { recursive: true });
const KEY = 'hw-adventure-save';

function seed(over = {}) {
  return {
    version: 2,
    starter: 'otter',
    active: 'otter',
    spirits: { otter: { quarters: 0, shownStage: 1 } },
    coins: 0,
    ownedDecorations: [],
    ownedEffects: ['boom'],
    equipped: { head: null, neck: null, face: null, effect: 'boom' },
    dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 },
    clearedLevels: [],
    stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
    practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
    ...over,
  };
}

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const logs = [];

async function newPage(save, clearTipKeys = true) {
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, hasTouch: true });
  await ctx.addInitScript(([k, v, clearTip]) => {
    localStorage.setItem(k, v);
    if (clearTip) {
      localStorage.removeItem('preplayTipHideUntil');
      localStorage.removeItem('preplayTipForceAlwaysShow');
    }
  }, [KEY, JSON.stringify(save), clearTipKeys]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push(`PAGEERROR ${e.message}`));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}

{
  const { ctx, page } = await newPage(seed());
  await page.locator('.preplay-tip-card').waitFor({ timeout: 5000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}1-modal-practice.png`, fullPage: false });
  await page.screenshot({ path: `${OUT}5-realistic-sit-grip.png`, fullPage: false });
  logs.push('shot modal');
  logs.push('shot 5-realistic-sit-grip');
  await page.getByRole('button', { name: '明白了' }).click();
  await page.waitForTimeout(400);
  await page.locator('.mode.practice').waitFor({ timeout: 3000 });
  await page.screenshot({ path: `${OUT}2-after-dismiss-practice.png`, fullPage: false });
  logs.push('shot after dismiss');
  // 入地下城再彈
  await page.getByRole('tab', { name: /怪獸大戰/ }).click();
  await page.locator('.preplay-tip-card').waitFor({ timeout: 5000 });
  await page.screenshot({ path: `${OUT}3-modal-battle.png`, fullPage: false });
  logs.push('shot battle tip');
  await page.getByRole('button', { name: '今日不再顯示' }).click();
  await page.waitForTimeout(300);
  const hide = await page.evaluate(() => localStorage.getItem('preplayTipHideUntil'));
  logs.push(`hideUntil=${hide}`);
  // 商店唔彈
  await page.getByRole('tab', { name: /商店/ }).click();
  await page.waitForTimeout(400);
  const shopTip = await page.locator('.preplay-tip-card').count();
  logs.push(`shop tip count=${shopTip}`);
  await page.screenshot({ path: `${OUT}4-shop-no-tip.png`, fullPage: false });
  await ctx.close();
}

console.log(logs.join('\n'));
await browser.close();
