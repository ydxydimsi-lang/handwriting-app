import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://127.0.0.1:4177/';
const OUT = '/workspace/structure-island-preview/screenshots-t413u-landscape';
mkdirSync(OUT, { recursive: true });

const seamsRaw = JSON.parse(readFileSync('/workspace/handwriting-app/src/structure-island/seams.json', 'utf8'));
const charsMap = seamsRaw.characters || {};
function seamFracFor(ch) {
  const g = charsMap[ch];
  if (!g?.tasks?.[0]?.line?.length) return 0.32;
  const line = g.tasks[0].line;
  const avgX = line.reduce((s, p) => s + p.x, 0) / line.length;
  return avgX / 1000;
}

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
  child: { childId: 'preview-t413u', nickname: '試玩', avatar: 'otter' },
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
    ([sk, sv, sessK, sessV]) => { localStorage.setItem(sk, sv); localStorage.setItem(sessK, sessV); },
    [SAVE_KEY, JSON.stringify(save), SESSION_KEY, JSON.stringify(session)],
  );
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push('pageerror:' + e.message));
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(700);
  return { ctx, page };
}

async function enterDojo(page) {
  const rightBtn = page.locator('.world-map-arrow-btn-right');
  if (await rightBtn.count()) { await rightBtn.click(); await page.waitForTimeout(800); }
  const structure = page.locator('[data-island="structure"]');
  if (await structure.count()) {
    const b = await structure.boundingBox();
    if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(800);
  }
  if (!(await page.locator('.structure-dojo').count())) {
    const cap = page.locator('.world-map-caption').filter({ hasText: '結構島' });
    if (await cap.count()) await cap.first().click({ force: true });
    await page.waitForTimeout(800);
  }
}

async function metrics(page, tag) {
  const m = await page.evaluate((tag) => {
    const q = (sel) => document.querySelector(sel);
    const r = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) };
    };
    const title = q('.structure-dojo-ui-title');
    const hint = q('.structure-dojo-ui-hint');
    const progress = q('.structure-dojo-ui-progress');
    const mute = q('.audio-mute-fab');
    const fs = q('.shell-chrome-tr');
    const overlap = (a, b) => {
      if (!a || !b) return false;
      const A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
      return !(A.right < B.left || A.left > B.right || A.bottom < B.top || A.top > B.bottom);
    };
    const scrollImg = q('.structure-dojo-scroll-img');
    const scrollBox = q('.structure-dojo-scroll-stage');
    let aspect = null;
    if (scrollBox) { const b = scrollBox.getBoundingClientRect(); aspect = +(b.width / b.height).toFixed(3); }
    return {
      tag,
      title: r(title), hint: r(hint), progress: r(progress),
      muteOverlapsTitle: overlap(title, mute),
      fsOverlapsProgress: overlap(progress, fs),
      hudRowOk: !!(title && hint && progress && Math.abs(title.getBoundingClientRect().top - hint.getBoundingClientRect().top) < 20),
      scroll: r(scrollBox), scrollAspect: aspect,
      hero: r(q('.structure-dojo-samurai-canvas')),
      monster: r(q('.structure-dojo-monster-img')),
      bannerText: q('.structure-dojo-ui-banner span')?.textContent?.trim() ?? '',
      nameplates: document.querySelectorAll('.structure-dojo-nameplate').length,
      split: !!q('.structure-dojo-scroll-split'),
      halfCount: document.querySelectorAll('.structure-dojo-scroll-half').length,
      char: q('.structure-dojo-scroll-char')?.getAttribute('aria-label') || q('.structure-dojo-ui-progress-char')?.textContent?.trim() || '',
      hasScrollImg: !!scrollImg,
    };
  }, tag);
  logs.push(m);
  return m;
}

async function slashAlong(page, box, frac) {
  const x = box.x + box.width * frac;
  const y0 = box.y + box.height * 0.06;
  const y1 = box.y + box.height * 0.94;
  const stage = page.locator('.structure-dojo-scroll-stage');
  await stage.dispatchEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y0, button: 0, buttons: 1 });
  for (let i = 1; i <= 40; i++) {
    const y = y0 + ((y1 - y0) * i) / 40;
    await stage.dispatchEvent('pointermove', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: 0, buttons: 1 });
  }
  await stage.dispatchEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y1, button: 0, buttons: 0 });
}

const { ctx, page } = await open({ width: 1024, height: 768 });
await enterDojo(page);
await page.screenshot({ path: OUT + '/01-entry.png', fullPage: false });
if (await page.locator('.structure-dojo-level-btn').count()) {
  await page.screenshot({ path: OUT + '/02-levels.png', fullPage: false });
  await page.locator('.structure-dojo-level-btn').first().click();
  await page.waitForTimeout(900);
}
await page.screenshot({ path: OUT + '/03-cut-ready.png', fullPage: false });
const before = await metrics(page, 'cut-ready');
const box = await page.locator('.structure-dojo-scroll-stage').boundingBox();
const char = before.char || '';
const seamFrac = seamFracFor(char);
logs.push({ seamFrac, char });

if (box) {
  await slashAlong(page, box, seamFrac);
  let gotSplit = false;
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(40);
    if ((await page.locator('.structure-dojo-scroll-split').count()) > 0) { gotSplit = true; break; }
  }
  if (gotSplit) {
    // wait for halves to separate (~18% of 750ms)
    await page.waitForTimeout(90);
    await page.screenshot({ path: OUT + '/04-mid-split.png', fullPage: false });
    await metrics(page, 'mid-split');
  } else {
    await page.screenshot({ path: OUT + '/04-slash-no-split-yet.png', fullPage: false });
  }
  // wait past advance (1100ms) for next full scroll
  const firstChar = char;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(80);
    const c = await page.locator('.structure-dojo-ui-progress-char').first().textContent().catch(() => '');
    const splitGone = (await page.locator('.structure-dojo-scroll-split').count()) === 0;
    const hasFull = (await page.locator('.structure-dojo-scroll-full').count()) > 0;
    if (splitGone && hasFull && c && c.trim() && c.trim() !== firstChar) break;
  }
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT + '/05-after-slash.png', fullPage: false });
  await metrics(page, 'after-slash');
}

writeFileSync(OUT + '/metrics.json', JSON.stringify({ logs }, null, 2));
await ctx.close();
await browser.close();
console.log(JSON.stringify({ out: OUT, logs }, null, 2));
