// Phase1 tablet evidence: 768 / 1024 battle + mid-write + hit
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.argv[2] ?? 'http://127.0.0.1:5200/';
const OUT = '/workspace/game-design/playtest/phase1-2026-11-09';
mkdirSync(OUT, { recursive: true });

const SAVE_KEY = 'hw-adventure-save';
const SESSION_KEY = 'hw-local-session';

function save() {
  return {
    version: 2,
    starter: 'otter',
    active: 'otter',
    spirits: { otter: { quarters: 0, shownStage: 1 }, bird: { quarters: 0, shownStage: 1 }, bunny: { quarters: 0, shownStage: 1 } },
    coins: 50,
    ownedDecorations: [],
    ownedEffects: ['normal', 'boom'],
    equipped: { head: null, neck: null, face: null, effect: 'normal' },
    dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 },
    clearedLevels: [],
    stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
    practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
  };
}

function session() {
  return {
    entered: true,
    loginRole: 'student',
    adultRole: null,
    child: { nickname: '試玩', avatar: '🦦' },
    pairingCode: 'AB12-CD34',
  };
}

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

async function open(viewport) {
  const layout = viewport.width >= viewport.height ? 'landscape' : 'portrait';
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true });
  await ctx.addInitScript(
    ([sk, sv, kk, kv, layoutVal]) => {
      localStorage.clear();
      localStorage.setItem(sk, sv);
      localStorage.setItem(kk, kv);
      localStorage.setItem('hw-child-id', 'phase1-shot');
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hong_Kong' });
      localStorage.setItem('preplayTipHideUntil', today);
      localStorage.setItem('hw-battle-layout', layoutVal);
    },
    [SESSION_KEY, JSON.stringify(session()), SAVE_KEY, JSON.stringify(save()), layout],
  );
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  return { ctx, page };
}

async function enterL1Battle(page) {
  await page.getByRole('button', { name: '選關卡' }).click();
  await page.waitForTimeout(400);
  // first unlocked stage enter
  await page.locator('button.level-map-enter').first().click();
  await page.waitForTimeout(400);
  const tip = page.getByRole('button', { name: '明白了' });
  if (await tip.count()) await tip.click().catch(() => {});
  await page.locator('canvas.board-ink').first().waitFor({ timeout: 12000 });
  await page.waitForTimeout(250);
}

async function drawVertical(page) {
  const box = await page.locator('canvas.board-ink').boundingBox();
  const cx = box.x + box.width * 0.5;
  await page.mouse.move(cx, box.y + box.height * 0.18);
  await page.mouse.down();
  await page.mouse.move(cx, box.y + box.height * 0.82, { steps: 22 });
  await page.mouse.up();
}

async function shoot(name, viewport) {
  const { ctx, page } = await open(viewport);
  try {
    await enterL1Battle(page);
    await page.screenshot({ path: join(OUT, `${name}-battle.png`), fullPage: false });
    await drawVertical(page);
    await page.waitForTimeout(180);
    await page.screenshot({ path: join(OUT, `${name}-midwrite.png`), fullPage: false });
    await page.locator('button').filter({ hasText: /^攻擊$/ }).first().click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(OUT, `${name}-hit.png`), fullPage: false });
    await page.waitForTimeout(400);
    const cls = await page.locator('.arena-field').getAttribute('class');
    console.log('OK', name, cls);
  } catch (e) {
    console.error('FAIL', name, e.message);
    await page.screenshot({ path: join(OUT, `${name}-error.png`), fullPage: true }).catch(() => {});
    throw e;
  } finally {
    await ctx.close();
  }
}

await shoot('tablet-768-portrait', { width: 768, height: 1024 });
await shoot('tablet-1024-landscape', { width: 1024, height: 768 });
await shoot('tablet-768-landscape', { width: 1100, height: 700 });

await browser.close();
console.log('shots written to', OUT);
