import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://127.0.0.1:4177/';
const OUT = '/workspace/structure-island-preview/screenshots';
mkdirSync(OUT, { recursive: true });

const SAVE_KEY = 'hw-adventure-save';
const SESSION_KEY = 'hw-local-session';

const save = {
  version: 2,
  starter: 'otter',
  active: 'otter',
  spirits: { otter: { quarters: 12, shownStage: 2 }, bird: { quarters: 0, shownStage: 1 }, bunny: { quarters: 0, shownStage: 1 } },
  coins: 50,
  ownedDecorations: [],
  ownedEffects: ['boom'],
  equipped: { head: null, neck: null, face: null, effect: 'boom' },
  dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 },
  clearedLevels: [],
  stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
  practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
};

const session = {
  entered: true,
  loginRole: 'student',
  adultRole: null,
  child: { childId: 'preview-structure', nickname: '試玩', avatar: 'otter' },
  pairingCode: 'ABCD-EFGH',
};

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const logs = [];

async function shot(name, viewport) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    hasTouch: true,
  });
  await ctx.addInitScript(
    ([sk, sv, sessK, sessV]) => {
      localStorage.setItem(sk, sv);
      localStorage.setItem(sessK, sessV);
    },
    [SAVE_KEY, JSON.stringify(save), SESSION_KEY, JSON.stringify(session)],
  );
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push(`PAGEERROR ${e.message}`));
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800);

  // Map: pan toward structure island via right arrow if visible
  const rightBtn = page.locator('.world-map-arrow-btn-right');
  if (await rightBtn.count()) {
    await rightBtn.click();
    await page.waitForTimeout(700);
  } else {
    // drag left to increase pan
    const fit = page.locator('.world-map-fit');
    const box = await fit.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5, { steps: 20 });
      await page.mouse.up();
      await page.waitForTimeout(400);
    }
  }
  await page.screenshot({ path: `${OUT}/${name}-map-structure.png`, fullPage: false });

  // Enter structure island by clicking caption / island area roughly on right
  const structureCap = page.locator('[data-island="structure"]');
  if (await structureCap.count()) {
    const b = await structureCap.boundingBox();
    if (b) {
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(600);
    }
  }
  // fallback: evaluate set screen not available; try click caption text
  if (!(await page.locator('.structure-dojo').count())) {
    const cap = page.locator('.world-map-caption').filter({ hasText: '結構島' });
    if (await cap.count()) {
      await cap.first().click({ force: true });
      await page.waitForTimeout(600);
    }
  }

  if (await page.locator('.structure-dojo').count()) {
    await page.screenshot({ path: `${OUT}/${name}-dojo-levels.png`, fullPage: false });
    await page.locator('.structure-dojo-level-btn').first().click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${name}-dojo-cut.png`, fullPage: false });
  } else {
    logs.push(`${name}: failed to enter structure dojo`);
  }

  await ctx.close();
}

await shot('tablet-landscape', { width: 1024, height: 768 });
await shot('tablet-portrait', { width: 768, height: 1024 });

await browser.close();
console.log(JSON.stringify({ logs, out: OUT }, null, 2));
