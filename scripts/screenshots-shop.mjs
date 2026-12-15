// Shop art screenshots → /workspace/game-design/screens-shop/
// Usage: npx vite --port 5199 & ; node scripts/screenshots-shop.mjs http://localhost:5199/
import { chromium } from 'playwright-core';
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.argv[2] ?? 'http://localhost:5199/';
const OUT = '/workspace/game-design/screens-shop';
const PREVIEW = '/workspace/game-art/preview';
mkdirSync(OUT, { recursive: true });
const KEY = 'hw-adventure-save';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const logs = [];

function seed(over = {}) {
  return {
    version: 2, starter: 'otter', active: 'otter',
    spirits: {
      otter: { quarters: 32, shownStage: 3 },
      bird: { quarters: 32, shownStage: 3 },
      bunny: { quarters: 32, shownStage: 3 },
    },
    coins: 999,
    ownedDecorations: ['hat-magic', 'hat-straw', 'bow-pink', 'scarf-red', 'bell-gold', 'glasses-sun'],
    ownedEffects: ['boom', 'stars', 'rainbow', 'snow', 'hearts', 'sparkle'],
    equipped: { head: 'hat-straw', neck: 'scarf-red', face: 'glasses-sun', effect: 'stars' },
    dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 },
    clearedLevels: [],
    stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
    practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
    ...over,
  };
}

async function pageWith(save, viewport = { width: 1024, height: 768 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true });
  await ctx.addInitScript(([k, v]) => {
    localStorage.setItem(k, v);
    sessionStorage.setItem('seeded', '1');
  }, [KEY, JSON.stringify(save)]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push(`PAGEERROR ${e.message}`));
  return { ctx, page };
}

// 1) Decor sheet: all stages × decorations
{
  const { ctx, page } = await pageWith(seed(), { width: 1600, height: 1200 });
  await page.goto(`${BASE}decor-sheet.html`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.locator('.decor-sheet').screenshot({ path: join(OUT, 'decor-all-stages.png') });
  console.log('wrote decor-all-stages.png');
  await ctx.close();
}

// Per-decoration grids via DecorSheet is enough; also shoot individual columns if needed
// 2) Real shop screen
{
  const { ctx, page } = await pageWith(seed());
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  // click shop tab
  await page.locator('button.tab').filter({ hasText: /商店/ }).click();
  await page.waitForSelector('.mode.shop', { timeout: 5000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, 'shop-screen.png'), fullPage: false });
  console.log('wrote shop-screen.png, shop visible=', await page.locator('.mode.shop').count());
  await ctx.close();
}

// 3) In-battle spirit with decoration
{
  const { ctx, page } = await pageWith(seed({
    equipped: { head: 'hat-magic', neck: 'bell-gold', face: 'glasses-sun', effect: 'stars' },
    spirits: { otter: { quarters: 0, shownStage: 1 }, bird: { quarters: 0, shownStage: 1 }, bunny: { quarters: 0, shownStage: 1 } },
    active: 'otter', starter: 'otter',
  }));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.locator('button.tab').filter({ hasText: /怪獸大戰/ }).click();
  await page.waitForSelector('.mode.battle', { timeout: 5000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT, 'battle-spirit-deco.png'), fullPage: false });
  console.log('wrote battle-spirit-deco.png, battle=', await page.locator('.mode.battle').count());

  // 4) Trigger attack for flight/hit if possible — draw 一 and attack
  try {
    const canvas = page.locator('canvas.board-ink');
    if (await canvas.count()) {
      const box = await canvas.boundingBox();
      if (box) {
        await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.8, { steps: 12 });
        await page.mouse.up();
        await page.waitForTimeout(200);
        await page.locator('button').filter({ hasText: /攻擊/ }).click();
        await page.waitForTimeout(280); // mid-flight
        await page.screenshot({ path: join(OUT, 'battle-attack-flight.png'), fullPage: false });
        await page.waitForTimeout(350); // hit burst
        await page.screenshot({ path: join(OUT, 'battle-attack-hit.png'), fullPage: false });
        console.log('wrote battle-attack-flight/hit.png');
      }
    }
  } catch (e) {
    logs.push(`attack shot failed: ${e}`);
  }
  await ctx.close();
}

// Copy designer review refs for side-by-side
for (const f of ['deco-review.png', 'fx-review.png', 'fx-flight-review.png']) {
  const src = join(PREVIEW, f);
  if (existsSync(src)) {
    copyFileSync(src, join(OUT, `ref-${f}`));
    console.log('copied ref', f);
  }
}

await browser.close();
if (logs.length) console.log('LOGS:\n' + logs.join('\n'));
console.log('done →', OUT);
