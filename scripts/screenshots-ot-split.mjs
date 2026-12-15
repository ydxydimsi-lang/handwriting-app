// ot-split + hit-and-style-a + t124u screenshots
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.argv[2] ?? 'http://127.0.0.1:4179/';
const OUT = '/workspace/game-design/screens-ot-split';
mkdirSync(OUT, { recursive: true });

const SAVE_KEY = 'hw-adventure-save';
const SESSION_KEY = 'hw-local-session';
const CHILD_ID = 'demo-child-ot-split';

function saveSeed(over = {}) {
  return {
    version: 2,
    starter: 'otter',
    active: 'otter',
    spirits: {
      otter: { quarters: 8, shownStage: 6 },
      bird: { quarters: 0, shownStage: 1 },
      bunny: { quarters: 0, shownStage: 1 },
    },
    coins: 999,
    ownedDecorations: [],
    ownedEffects: ['boom', 'stars', 'rainbow', 'snow', 'hearts', 'sparkle'],
    equipped: { head: null, neck: null, face: null, effect: 'stars' },
    dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 },
    clearedLevels: [0, 1, 2],
    stats: { minionsDefeated: 3, bossesDefeated: 1, coinsEarned: 40 },
    practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
    ...over,
  };
}

function sessionSeed() {
  return {
    entered: true,
    loginRole: 'admin',
    adultRole: 'admin',
    child: { childId: CHILD_ID, nickname: '測試仔', avatar: '🦦' },
    pairingCode: 'ABCD-1234',
  };
}

function settingsSeed(demoSize = 'lg', gridSize = 'lg') {
  return {
    difficulty: 'normal',
    heartsMax: 3,
    demoSize,
    gridSize,
    updatedAt: new Date().toISOString(),
    updatedByRole: 'adult',
  };
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox'],
});
const logs = [];

async function openPage(settings, viewport = { width: 420, height: 900 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true });
  await ctx.addInitScript(([saveK, saveV, sessK, sessV, childId, settingsV]) => {
    localStorage.setItem(saveK, saveV);
    localStorage.setItem(sessK, sessV);
    localStorage.setItem('hw-child-id', childId);
    localStorage.setItem(`hw-child-settings:${childId}`, settingsV);
    localStorage.setItem('preplayTipHideUntil', '2099-12-31');
    sessionStorage.setItem('seeded', '1');
  }, [
    SAVE_KEY,
    JSON.stringify(saveSeed()),
    SESSION_KEY,
    JSON.stringify(sessionSeed()),
    CHILD_ID,
    JSON.stringify(settings),
  ]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push(`PAGEERROR ${e.message}`));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  return { ctx, page };
}

async function dismissTip(page) {
  const tip = page.locator('.preplay-tip-card');
  if (await tip.count()) {
    const btn = page.getByRole('button', { name: /明白了|今日不再/ });
    if (await btn.count()) await btn.first().click();
    await page.waitForTimeout(300);
  }
}

async function drawVertical(page) {
  const canvas = page.locator('canvas.board-ink').first();
  await canvas.waitFor({ timeout: 8000 });
  const box = await canvas.boundingBox();
  const cx = box.x + box.width * 0.5;
  await page.mouse.move(cx, box.y + box.height * 0.18);
  await page.mouse.down();
  await page.mouse.move(cx, box.y + box.height * 0.82, { steps: 20 });
  await page.mouse.up();
}

async function drawHorizontal(page) {
  const canvas = page.locator('canvas.board-ink').first();
  await canvas.waitFor({ timeout: 8000 });
  const box = await canvas.boundingBox();
  const cy = box.y + box.height * 0.5;
  await page.mouse.move(box.x + box.width * 0.18, cy);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.82, cy, { steps: 20 });
  await page.mouse.up();
}

// 1) Adult settings: two size controls
{
  const { ctx, page } = await openPage(settingsSeed('md', 'md'), { width: 1024, height: 900 });
  // profile → adult (admin instant gate)
  const adultBtn = page.getByRole('button', { name: '大人專區' });
  if (await adultBtn.count()) {
    await adultBtn.click();
  } else {
    // long-press gate on play screens; from profile hub nav
    await page.getByText('大人專區').click();
  }
  await page.waitForSelector('.adult-hub, .adult-settings-embed, .adult-page', { timeout: 8000 });
  // pick OT role if chooser shown
  const otPick = page.getByRole('button', { name: /職業治療師|OT/ });
  if (await otPick.count()) {
    await otPick.first().click();
    await page.waitForTimeout(300);
  }
  const settingsTab = page.getByRole('tab', { name: /設定/ });
  if (await settingsTab.count()) await settingsTab.click();
  await page.waitForTimeout(400);
  const demoLegend = page.getByText('示範字大小');
  await demoLegend.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(OUT, 'adult-size-controls.png'), fullPage: false });
  logs.push('adult-size-controls');
  await ctx.close();
}

// 2) Practice large demo (lg)
{
  const { ctx, page } = await openPage(settingsSeed('lg', 'md'), { width: 420, height: 920 });
  await page.getByRole('button', { name: '書寫練習' }).click();
  await dismissTip(page);
  await page.waitForSelector('.mode.practice', { timeout: 8000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, 'practice-demo-lg.png'), fullPage: false });
  logs.push('practice-demo-lg');
  // parchment chrome visible
  await page.screenshot({ path: join(OUT, 'practice-parchment-chrome.png'), fullPage: true });
  logs.push('practice-parchment-chrome');
  await ctx.close();
}

// 3) Battle large target + hit VFX particles
{
  const { ctx, page } = await openPage(settingsSeed('lg', 'lg'), { width: 420, height: 920 });
  await page.getByRole('button', { name: '選關卡' }).click();
  await page.waitForSelector('.level-map-enter, .level-map-card', { timeout: 8000 });
  await page.waitForTimeout(300);
  // levelIdx 0 = battle (stagePlayMode: only idx 3 is practice)
  const enterBtn = page.locator('.level-map-enter').first();
  await enterBtn.click();
  await page.waitForTimeout(500);
  await dismissTip(page);
  await page.waitForSelector('.mode.battle', { timeout: 10000 });
  if (await page.locator('.mode.battle').count()) {
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, 'battle-target-lg.png'), fullPage: false });
    logs.push('battle-target-lg');
    // L1 first target is 一 — horizontal stroke for good/okay hit VFX
    const targetText = await page.locator('.big-target .glyph, .big-target').first().innerText().catch(() => '');
    logs.push(`battle target snippet: ${targetText.slice(0, 40)}`);
    await drawHorizontal(page);
    const atk = page.getByRole('button', { name: /攻擊/ });
    await atk.click();
    // capture mid-flight (~200ms) and impact+particles (~500–560ms after click)
    await page.waitForTimeout(200);
    await page.screenshot({ path: join(OUT, 'battle-hit-flight.png'), fullPage: false });
    await page.waitForTimeout(320);
    await page.screenshot({ path: join(OUT, 'battle-hit-particles.png'), fullPage: false });
    const fb = await page.locator('.feedback').first().innerText().catch(() => '');
    logs.push(`battle-hit-flight + particles; feedback=${fb}`);
    const arena = page.locator('.arena-field, .arena').first();
    if (await arena.count()) {
      await arena.screenshot({ path: join(OUT, 'battle-hit-arena-closeup.png') });
      logs.push('battle-hit-arena-closeup');
    }
    // second hit with stars effect still equipped — capture again at peak
    await page.waitForTimeout(900);
    if (await page.locator('canvas.board-ink').count()) {
      await drawHorizontal(page);
      await atk.click();
      await page.waitForTimeout(520);
      await page.screenshot({ path: join(OUT, 'battle-hit-particles-peak.png'), fullPage: false });
      const arena2 = page.locator('.arena-field, .arena').first();
      if (await arena2.count()) await arena2.screenshot({ path: join(OUT, 'battle-hit-arena-peak.png') });
      logs.push('battle-hit-particles-peak');
    }
  } else {
    logs.push('WARN: no battle mode; got practice instead');
    await page.screenshot({ path: join(OUT, 'fallback-not-battle.png'), fullPage: true });
  }
  await ctx.close();
}

// 4) Practice md for comparison
{
  const { ctx, page } = await openPage(settingsSeed('md', 'sm'), { width: 420, height: 920 });
  await page.getByRole('button', { name: '書寫練習' }).click();
  await dismissTip(page);
  await page.waitForSelector('.mode.practice', { timeout: 8000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(OUT, 'practice-demo-md-grid-sm.png'), fullPage: false });
  logs.push('practice-demo-md-grid-sm');
  await ctx.close();
}

await browser.close();
console.log(logs.join('\n'));
console.log('done →', OUT);
