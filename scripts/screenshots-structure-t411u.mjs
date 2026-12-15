import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://127.0.0.1:4177/';
const OUT = '/workspace/structure-island-preview/screenshots-t411u';
mkdirSync(OUT, { recursive: true });

const SAVE_KEY = 'hw-adventure-save';
const SESSION_KEY = 'hw-local-session';
const save = {
  version: 2, starter: 'otter', active: 'otter',
  spirits: { otter: { quarters: 12, shownStage: 2 }, bird: { quarters: 0, shownStage: 1 }, bunny: { quarters: 0, shownStage: 1 } },
  coins: 50, ownedDecorations: [], ownedEffects: ['boom'],
  equipped: { head: null, neck: null, face: null, effect: 'boom' },
  dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 }, clearedLevels: [],
  stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
  practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
};
const session = {
  entered: true, loginRole: 'student', adultRole: null,
  child: { childId: 'preview-t411u', nickname: '試玩', avatar: 'otter' },
  pairingCode: 'ABCD-EFGH',
};

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const logs = [];

async function open(viewport) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true });
  await ctx.addInitScript(
    ([sk, sv, sessK, sessV]) => {
      localStorage.setItem(sk, sv);
      localStorage.setItem(sessK, sessV);
    },
    [SAVE_KEY, JSON.stringify(save), SESSION_KEY, JSON.stringify(session)],
  );
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push(e.message));
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(600);
  return { ctx, page };
}

async function enterDojo(page) {
  const rightBtn = page.locator('.world-map-arrow-btn-right');
  if (await rightBtn.count()) {
    await rightBtn.click();
    await page.waitForTimeout(700);
  }
  const structure = page.locator('[data-island="structure"]');
  if (await structure.count()) {
    const b = await structure.boundingBox();
    if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(700);
  }
  if (!(await page.locator('.structure-dojo').count())) {
    const cap = page.locator('.world-map-caption').filter({ hasText: '結構島' });
    if (await cap.count()) await cap.first().click({ force: true });
    await page.waitForTimeout(700);
  }
}

async function shot(name, viewport) {
  const { ctx, page } = await open(viewport);
  await enterDojo(page);
  await page.screenshot({ path: `${OUT}/${name}-map-or-levels-entry.png`, fullPage: false });
  if (await page.locator('.structure-dojo-level-btn').count()) {
    await page.screenshot({ path: `${OUT}/${name}-dojo-levels.png`, fullPage: false });
    await page.locator('.structure-dojo-level-btn').first().click();
    await page.waitForTimeout(800);
  }
  await page.screenshot({ path: `${OUT}/${name}-dojo-cut.png`, fullPage: false });

  // measure visibility
  const metrics = await page.evaluate(() => {
    const scroll = document.querySelector('.structure-dojo-scroll-stage');
    const monster = document.querySelector('.structure-dojo-monster-img');
    const hero = document.querySelector('.structure-dojo-samurai-canvas');
    const r = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return {
        top: b.top, bottom: b.bottom, left: b.left, right: b.right,
        w: b.width, h: b.height,
        inView: b.top >= 0 && b.left >= 0 && b.bottom <= window.innerHeight + 1 && b.right <= window.innerWidth + 1,
      };
    };
    return { vw: window.innerWidth, vh: window.innerHeight, scroll: r(scroll), monster: r(monster), hero: r(hero) };
  });
  logs.push(JSON.stringify({ name, metrics }));

  // try slash along vertical center of scroll for split shot
  const box = await page.locator('.structure-dojo-scroll-stage').boundingBox();
  if (box) {
    const x = box.x + box.width * 0.48;
    await page.mouse.move(x, box.y + box.height * 0.12);
    await page.mouse.down();
    await page.mouse.move(x, box.y + box.height * 0.88, { steps: 24 });
    await page.mouse.up();
    await page.waitForTimeout(180); // around frame 3
    await page.screenshot({ path: `${OUT}/${name}-dojo-split-attempt.png`, fullPage: false });
    await page.waitForTimeout(900);
  }

  await ctx.close();
}

await shot('tablet-landscape', { width: 1024, height: 768 });
await shot('tablet-portrait', { width: 768, height: 1024 });
await browser.close();
console.log(JSON.stringify({ logs, out: OUT }, null, 2));
