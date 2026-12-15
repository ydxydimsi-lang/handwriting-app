// Battle VFX screenshots → screens-vfx/ (+ copy key ones to screens-shop/)
// Usage: npx vite --port 5201 & ; node scripts/screenshots-vfx.mjs http://localhost:5201/
import { chromium } from 'playwright-core';
import { mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.argv[2] ?? 'http://localhost:5201/';
const OUT = '/workspace/game-design/screens-vfx';
const SHOP = '/workspace/game-design/screens-shop';
const PREVIEW = '/workspace/game-art/preview';
mkdirSync(OUT, { recursive: true });
mkdirSync(SHOP, { recursive: true });
const KEY = 'hw-adventure-save';

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const logs = [];

function seed(over = {}) {
  return {
    version: 2, starter: 'otter', active: 'otter',
    spirits: {
      otter: { quarters: 0, shownStage: 1 },
      bird: { quarters: 0, shownStage: 1 },
      bunny: { quarters: 0, shownStage: 1 },
    },
    coins: 999,
    ownedDecorations: [],
    ownedEffects: ['boom', 'stars', 'rainbow', 'snow', 'hearts', 'sparkle'],
    equipped: { head: null, neck: null, face: null, effect: 'stars' },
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

/** Draw a simple vertical stroke (works for 一 / many L1 targets) and attack; return mid/hit times. */
async function attackShot(page, midName, hitName, midMs = 220, hitMs = 480) {
  const canvas = page.locator('canvas.board-ink');
  if (!(await canvas.count())) throw new Error('no canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('no box');
  // L1 first target is 丨 — vertical centre stroke
  const cx = box.x + box.width * 0.5;
  await page.mouse.move(cx, box.y + box.height * 0.18);
  await page.mouse.down();
  await page.mouse.move(cx, box.y + box.height * 0.82, { steps: 18 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  await page.locator('button').filter({ hasText: /攻擊/ }).click();
  await page.waitForTimeout(midMs);
  await page.screenshot({ path: join(OUT, midName), fullPage: false });
  await page.waitForTimeout(hitMs);
  await page.screenshot({ path: join(OUT, hitName), fullPage: false });
  console.log('wrote', midName, hitName);
}

// 1) stars flight → themed sheet impact on l1-minion1 (+ hurt)
{
  const { ctx, page } = await pageWith(seed({
    equipped: { head: null, neck: null, face: null, effect: 'stars' },
    dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 },
  }));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.locator('button.tab').filter({ hasText: /怪獸大戰/ }).click();
  await page.waitForSelector('.mode.battle', { timeout: 5000 });
  await page.waitForTimeout(500);
  try {
    await attackShot(page, 'stars-flight.png', 'stars-impact-hurt.png', 200, 500);
    copyFileSync(join(OUT, 'stars-flight.png'), join(SHOP, 'battle-attack-flight.png'));
    copyFileSync(join(OUT, 'stars-impact-hurt.png'), join(SHOP, 'battle-attack-hit.png'));
  } catch (e) { logs.push(`stars: ${e}`); }
  await ctx.close();
}

// 2) normal attack → ink wash (seed effect: normal)
{
  const { ctx, page } = await pageWith(seed({
    equipped: { head: null, neck: null, face: null, effect: 'normal' },
    dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 },
  }));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.locator('button.tab').filter({ hasText: /怪獸大戰/ }).click();
  await page.waitForSelector('.mode.battle', { timeout: 5000 });
  await page.waitForTimeout(500);
  try {
    await attackShot(page, 'normal-flight.png', 'normal-ink-wash.png', 200, 500);
    copyFileSync(join(OUT, 'normal-ink-wash.png'), join(SHOP, 'battle-normal-ink-wash.png'));
  } catch (e) { logs.push(`normal: ${e}`); }
  await ctx.close();
}

// 3) hurt overlay focus — force mid-hit timing on l1-minion1 with boom
{
  const { ctx, page } = await pageWith(seed({
    equipped: { head: null, neck: null, face: null, effect: 'boom' },
    dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 },
  }));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  await page.locator('button.tab').filter({ hasText: /怪獸大戰/ }).click();
  await page.waitForSelector('.mode.battle', { timeout: 5000 });
  await page.waitForTimeout(400);
  try {
    const canvas = page.locator('canvas.board-ink');
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5, { steps: 14 });
    await page.mouse.up();
    await page.waitForTimeout(120);
    await page.locator('button').filter({ hasText: /攻擊/ }).click();
    // wait for DelayedMount (~420ms) + a couple hurt frames
    await page.waitForTimeout(520);
    const mon = page.locator('.monster');
    if (await mon.count()) {
      await mon.screenshot({ path: join(OUT, 'hurt-l1-minion1-closeup.png') });
      console.log('wrote hurt-l1-minion1-closeup.png');
    }
    await page.screenshot({ path: join(OUT, 'hurt-l1-minion1-battle.png'), fullPage: false });
  } catch (e) { logs.push(`hurt: ${e}`); }
  await ctx.close();
}

// designer refs
for (const f of ['fx-flight-review.png', 'fx-normal@4x.gif', 'fx-hurt-on-l1-minion1@4x.gif', 'hurt-review.png', 'fx-stars-flight@4x.gif']) {
  const src = join(PREVIEW, f);
  if (existsSync(src)) {
    copyFileSync(src, join(OUT, `ref-${f}`));
    console.log('copied ref', f);
  }
}

await browser.close();
if (logs.length) console.log('LOGS:\n' + logs.join('\n'));
console.log('done →', OUT);
