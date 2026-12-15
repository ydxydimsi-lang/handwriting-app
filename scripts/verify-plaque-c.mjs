import { chromium } from 'playwright-core';
import fs from 'fs';

const URL = 'http://127.0.0.1:4173/';
const OUT = '/workspace/game-design/playtest/layout-ot-plaque-c';
fs.mkdirSync(`${OUT}/shots`, { recursive: true });

const KEY = 'hw-adventure-save';
const save = {
  version: 2, starter: 'otter', active: 'otter',
  spirits: { otter: { quarters: 0, shownStage: 1 } }, coins: 9999,
  ownedDecorations: [], ownedEffects: ['boom'],
  equipped: { head: null, neck: null, face: null, effect: 'boom' },
  dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 },
  clearedLevels: [], stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
  practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
};

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

async function dismissTips(page) {
  for (const name of [/明白了/, /知道了/, /今日不再顯示/, /開始/, /好的/, /繼續/]) {
    const b = page.getByRole('button', { name });
    if (await b.count()) {
      try { await b.first().click({ timeout: 400 }); await page.waitForTimeout(120); } catch {}
    }
  }
}

async function enterBattle(page) {
  await page.getByRole('button', { name: /管理員/ }).click();
  await page.getByRole('button', { name: /開始冒險/ }).click();
  await page.waitForTimeout(500);
  await dismissTips(page);
  await page.getByRole('button', { name: '選關卡' }).click();
  await page.waitForTimeout(450);
  const enter = page.locator('button').filter({ hasText: /^進入$/ }).first();
  if (await enter.count()) await enter.click();
  else await page.locator('button').filter({ hasText: /進入|挑戰|開始/ }).first().click();
  await page.waitForTimeout(800);
  await dismissTips(page);
}

async function measure(page) {
  return page.evaluate(() => {
    const plaque = document.querySelector('.char-plaque');
    const panel = document.querySelector('.writing-panel');
    const inner = document.querySelector('.writing-frame-inner');
    const row = document.querySelector('.write-row');
    const frame = document.querySelector('.writing-frame');
    const board = document.querySelector('.board') || document.querySelector('.board-wrap canvas') || document.querySelector('.board-lock');
    const tray = document.querySelector('.write-btn-tray');
    const r = (el) => el ? (() => { const x = el.getBoundingClientRect(); return { x:+x.x.toFixed(2), y:+x.y.toFixed(2), w:+x.width.toFixed(2), h:+x.height.toFixed(2) }; })() : null;
    const pr = r(plaque), pan = r(panel), inn = r(inner), rr = r(row), fr = r(frame), br = r(board), tr = r(tray);
    // wood frame lip ≈ frame padding; content must stay inside inner
    const host = inn || pan;
    const inside = pr && host
      ? pr.x >= host.x - 0.5 && pr.y >= host.y - 0.5
        && (pr.x + pr.w) <= (host.x + host.w) + 0.5
        && (pr.y + pr.h) <= (host.y + host.h) + 0.5
      : false;
    const midDelta = (() => {
      if (!tr || !pan) return null;
      const trayMid = tr.x + tr.w / 2;
      const panMid = pan.x + pan.w / 2;
      return +(trayMid - panMid).toFixed(2);
    })();
    return {
      plaque: pr, panel: pan, inner: inn, row: rr, frame: fr, board: br, tray: tr,
      leftGapToInner: pr && inn ? +(pr.x - inn.x).toFixed(2) : null,
      topGapToInner: pr && inn ? +(pr.y - inn.y).toFixed(2) : null,
      plaqueInsideInner: inside,
      midDelta,
      scrollY: window.scrollY,
      bodyH: document.body.scrollHeight,
      viewH: window.innerHeight,
      zeroScroll: window.scrollY === 0 && document.body.scrollHeight <= window.innerHeight + 1,
      battleClass: document.querySelector('.mode.battle')?.className || null,
      layoutClass: document.querySelector('.battle-layout')?.className || null,
      ratio: (() => {
        const top = document.querySelector('.dungeon-top')?.getBoundingClientRect();
        const bot = document.querySelector('.dungeon-bottom')?.getBoundingClientRect();
        if (!top || !bot) return null;
        const sum = top.height + bot.height;
        return { topPct: +((top.height / sum) * 100).toFixed(1), botPct: +((bot.height / sum) * 100).toFixed(1) };
      })(),
    };
  });
}

const results = {};

for (const [name, size, layout] of [
  ['393', { width: 393, height: 852 }, 'portrait'],
  ['768', { width: 768, height: 1024 }, 'portrait'],
  ['1024', { width: 1024, height: 768 }, 'landscape'],
]) {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, hasTouch: true });
  await ctx.addInitScript(([k, v, layoutPref]) => {
    localStorage.clear();
    localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('preplayTipHideUntil', '2099-12-31');
    sessionStorage.clear();
    sessionStorage.setItem('hw-battle-layout', layoutPref);
  }, [KEY, save, layout]);
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {});
  await enterBattle(page);
  if (layout === 'landscape') {
    const btn = page.getByRole('button', { name: /轉橫向/ });
    if (await btn.count()) {
      await btn.click().catch(() => {});
      await page.waitForTimeout(500);
    }
  }
  await page.locator('.write-btn-tray, .char-plaque').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
  results[name] = await measure(page);
  console.log(name, JSON.stringify(results[name], null, 2));
  await page.screenshot({ path: `${OUT}/shots/layout-ot-plaque-c-${name}.png`, fullPage: false });
  if (results[name].plaque) {
    const p = results[name].plaque;
    await page.screenshot({
      path: `${OUT}/shots/layout-ot-plaque-c-label-${name}.png`,
      clip: {
        x: Math.max(0, p.x - 12),
        y: Math.max(0, p.y - 12),
        width: Math.min(size.width - Math.max(0, p.x - 12), Math.max(80, p.w + 28)),
        height: Math.min(size.height - Math.max(0, p.y - 12), Math.max(80, p.h + 28)),
      },
    }).catch(() => {});
    // OT critical: wood lip → label ink clearance (include frame left edge)
    if (name === '393') {
      await page.screenshot({
        path: `${OUT}/shots/port-393-plaquezoom.png`,
        clip: {
          x: 0,
          y: Math.max(0, Math.floor(p.y - 40)),
          width: Math.min(size.width, Math.ceil(p.x + p.w + 40)),
          height: Math.min(size.height - Math.max(0, Math.floor(p.y - 40)), Math.ceil(p.h + 60)),
        },
      }).catch(() => {});
    }
  }
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/measure.json`, JSON.stringify(results, null, 2));
console.log('SUMMARY', JSON.stringify({
  '393_inside': results['393']?.plaqueInsideInner,
  '393_leftGap': results['393']?.leftGapToInner,
  '393_topGap': results['393']?.topGapToInner,
  '393_plaque': results['393']?.plaque,
  '393_board': results['393']?.board?.w,
  '393_trayH': results['393']?.tray?.h,
  '393_midΔ': results['393']?.midDelta,
  '393_ratio': results['393']?.ratio,
  '393_zeroScroll': results['393']?.zeroScroll,
  '768_board': results['768']?.board?.w,
  '768_inside': results['768']?.plaqueInsideInner,
  '1024_board': results['1024']?.board?.w,
  '1024_layout': results['1024']?.layoutClass,
}, null, 2));
