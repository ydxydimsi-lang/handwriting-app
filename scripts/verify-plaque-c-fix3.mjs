import { chromium } from 'playwright-core';
import fs from 'fs';

const URL = process.argv[2] ?? 'http://127.0.0.1:4173/';
const OUT = '/workspace/game-design/playtest/layout-ot-plaque-c-fix3';
const SCREENS = '/workspace/game-design/screens-layout-ot-plaque-c-fix3';
fs.mkdirSync(`${OUT}/shots`, { recursive: true });
fs.mkdirSync(SCREENS, { recursive: true });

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
    const stack = document.querySelector('.write-stack');
    const r = (el) => el ? (() => { const x = el.getBoundingClientRect(); return { x:+x.x.toFixed(2), y:+x.y.toFixed(2), w:+x.width.toFixed(2), h:+x.height.toFixed(2), r:+(x.right).toFixed(2), b:+(x.bottom).toFixed(2) }; })() : null;
    const pr = r(plaque), pan = r(panel), inn = r(inner), rr = r(row), fr = r(frame), br = r(board), tr = r(tray), st = r(stack);
    const cs = (el) => el ? getComputedStyle(el) : null;
    const innerCs = cs(inner);
    const boardCs = cs(board);
    const frameCs = cs(frame);
    const midDelta = (() => {
      if (!tr || !pan) return null;
      return +((tr.x + tr.w / 2) - (pan.x + pan.w / 2)).toFixed(2);
    })();
    const erase = document.querySelector('.tray-slot-erase');
    const attack = document.querySelector('.tray-slot-attack');
    const slotPct = (() => {
      if (!tr || !erase || !attack) return null;
      const er = erase.getBoundingClientRect();
      const ar = attack.getBoundingClientRect();
      return {
        eraseLeftPct: +(((er.left - tr.x) / tr.w) * 100).toFixed(3),
        attackLeftPct: +(((ar.left - tr.x) / tr.w) * 100).toFixed(3),
        slotH: +er.height.toFixed(2),
      };
    })();
    const glyphEl = plaque?.querySelector('.glyph-svg, .glyph, svg, canvas');
    const gr = r(glyphEl);
    const plaqueCs = cs(plaque);
    const glyphInsidePlaque = pr && gr
      ? gr.x >= pr.x - 0.5 && (gr.x + gr.w) <= (pr.x + pr.w) + 0.5
        && gr.y >= pr.y - 0.5 && (gr.y + gr.h) <= (pr.y + pr.h) + 0.5
      : null;
    const glyphBoardOverlap = pr && gr && br
      ? +Math.max(0, (gr.x + gr.w) - br.x).toFixed(2)
      : null;
    const glyphPad = pr && gr ? {
      left: +(gr.x - pr.x).toFixed(2),
      right: +((pr.x + pr.w) - (gr.x + gr.w)).toFixed(2),
      top: +(gr.y - pr.y).toFixed(2),
      bottom: +((pr.y + pr.h) - (gr.y + gr.h)).toFixed(2),
    } : null;
    return {
      plaque: pr, panel: pan, inner: inn, row: rr, frame: fr, board: br, tray: tr, stack: st,
      glyph: gr,
      glyphInsidePlaque,
      glyphBoardOverlap,
      glyphPad,
      plaqueOverflow: plaqueCs?.overflow || null,
      plaquePad: plaqueCs ? `${plaqueCs.paddingTop} ${plaqueCs.paddingRight} ${plaqueCs.paddingBottom} ${plaqueCs.paddingLeft}` : null,
      clearInner: br && inn ? {
        left: +(br.x - inn.x).toFixed(2),
        top: +(br.y - inn.y).toFixed(2),
        right: +((inn.x + inn.w) - (br.x + br.w)).toFixed(2),
        bottom: +((inn.y + inn.h) - (br.y + br.h)).toFixed(2),
      } : null,
      clippedBottom: br && st ? +((br.y + br.h) - (st.y + st.h)).toFixed(2) : null,
      boardFits: br && st ? (br.y + br.h) <= (st.y + st.h) + 1 : null,
      leftGap: pr ? +pr.x.toFixed(2) : null,
      topGap: br && fr ? +(br.y - fr.y).toFixed(2) : null,
      boardTrayGap: br && tr ? +(tr.y - br.b).toFixed(2) : null,
      midDelta,
      slotPct,
      zeroScroll: window.scrollY === 0 && document.body.scrollHeight <= window.innerHeight + 1,
      scrollY: window.scrollY,
      bodyH: document.body.scrollHeight,
      viewH: window.innerHeight,
      battleClass: document.querySelector('.mode.battle')?.className || null,
      layoutClass: document.querySelector('.battle-layout')?.className || null,
      ratio: (() => {
        const top = document.querySelector('.dungeon-top')?.getBoundingClientRect();
        const bot = document.querySelector('.dungeon-bottom')?.getBoundingClientRect();
        if (!top || !bot) return null;
        const sum = top.height + bot.height;
        return { topPct: +((top.height / sum) * 100).toFixed(1), botPct: +((bot.height / sum) * 100).toFixed(1) };
      })(),
      framePad: frameCs?.padding || null,
      innerPad: innerCs?.padding || null,
      boardShadow: boardCs?.boxShadow || null,
      trayH: tr?.h ?? null,
    };
  });
}

/** Sample board edge pixels for red (#c43c3c-ish) — inset 1–2px inside board */
async function sampleRedEdges(page, board) {
  if (!board) return null;
  return page.evaluate((b) => {
    const canvas = document.createElement('canvas');
    const w = Math.ceil(b.w), h = Math.ceil(b.h);
    canvas.width = w; canvas.height = h;
    // Use html2canvas-less approach: read from screenshot is external; here approximate via DOM board bg + computed
    // Fallback: paint check using getImageData from a draw of the element via foreignObject is heavy.
    // Instead return sample coordinates for the Node side to use from PNG.
    const inset = 1.5;
    return {
      top: { x: b.x + b.w / 2, y: b.y + inset },
      bottom: { x: b.x + b.w / 2, y: b.y + b.h - inset },
      left: { x: b.x + inset, y: b.y + b.h / 2 },
      right: { x: b.x + b.w - inset, y: b.y + b.h / 2 },
      tr: { x: b.x + b.w - inset, y: b.y + inset },
      tl: { x: b.x + inset, y: b.y + inset },
      br: { x: b.x + b.w - inset, y: b.y + b.h - inset },
      bl: { x: b.x + inset, y: b.y + b.h - inset },
    };
  }, board);
}

function isReddish(r, g, b) {
  // #c43c3c and nearby; also allow slightly darkened by AA
  return r > 140 && g < 120 && b < 120 && r > g + 40 && r > b + 40;
}

async function redFromShot(page, pts) {
  const buf = await page.screenshot({ type: 'png', fullPage: false });
  // decode via chrome
  return page.evaluate(async ({ b64, pts }) => {
    const img = new Image();
    const ok = await new Promise((res) => {
      img.onload = () => res(true);
      img.onerror = () => res(false);
      img.src = 'data:image/png;base64,' + b64;
    });
    if (!ok) return null;
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const out = {};
    const isRed = (r, g, b) => r > 140 && g < 120 && b < 120 && r > g + 40 && r > b + 40;
    for (const [k, p] of Object.entries(pts)) {
      const x = Math.round(p.x), y = Math.round(p.y);
      // sample 3x3
      let red = 0, n = 0;
      let best = null;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const px = Math.min(c.width - 1, Math.max(0, x + dx));
        const py = Math.min(c.height - 1, Math.max(0, y + dy));
        const d = ctx.getImageData(px, py, 1, 1).data;
        n++;
        if (isRed(d[0], d[1], d[2])) red++;
        if (!best || d[0] > best[0]) best = [d[0], d[1], d[2]];
      }
      out[k] = { rgb: best, redVotes: red, ok: red >= 1 };
    }
    return out;
  }, { b64: buf.toString('base64'), pts });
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
  await page.waitForTimeout(700);
  const m = await measure(page);
  const pts = await sampleRedEdges(page, m.board);
  const red = pts ? await redFromShot(page, pts) : null;
  m.redEdges = red;
  results[name] = m;
  console.log(name, 'board', m.board?.w, 'trayGap', m.boardTrayGap, 'red', JSON.stringify(red));

  await page.screenshot({ path: `${OUT}/shots/port-${name}.png`, fullPage: false });
  await page.screenshot({ path: `${SCREENS}/port-${name}.png`, fullPage: false });

  if (m.board) {
    const b = m.board;
    const pad = 36;
    const clip = {
      x: Math.max(0, Math.floor(b.x - pad)),
      y: Math.max(0, Math.floor(b.y - pad)),
      width: Math.min(size.width - Math.max(0, Math.floor(b.x - pad)), Math.ceil(b.w + pad * 2)),
      height: Math.min(size.height - Math.max(0, Math.floor(b.y - pad)), Math.ceil(b.h + pad * 2 + 40)),
    };
    await page.screenshot({ path: `${OUT}/shots/port-${name}-framezoom.png`, clip }).catch(() => {});
    await page.screenshot({ path: `${SCREENS}/port-${name}-framezoom.png`, clip }).catch(() => {});
    await page.screenshot({ path: `${OUT}/shots/qa-board-${name}.png`, clip }).catch(() => {});

    // corners 4x
    for (const [cname, cx, cy] of [
      ['tl', b.x, b.y],
      ['tr', b.x + b.w, b.y],
      ['bl', b.x, b.y + b.h],
      ['br', b.x + b.w, b.y + b.h],
    ]) {
      const side = 48;
      await page.screenshot({
        path: `${SCREENS}/corner-${cname}-4x.png`,
        clip: {
          x: Math.max(0, Math.floor(cx - side / 2)),
          y: Math.max(0, Math.floor(cy - side / 2)),
          width: side,
          height: side,
        },
      }).catch(() => {});
    }
  }
  if (name === '393' && m.plaque) {
    const p = m.plaque;
    const clip = {
      x: 0,
      y: Math.max(0, Math.floor(p.y - 40)),
      width: Math.min(size.width, Math.ceil(p.x + p.w + 50)),
      height: Math.min(size.height - Math.max(0, Math.floor(p.y - 40)), Math.ceil(p.h + 60)),
    };
    await page.screenshot({ path: `${OUT}/shots/port-393-plaquezoom.png`, clip }).catch(() => {});
    await page.screenshot({ path: `${SCREENS}/port-393-plaquezoom.png`, clip }).catch(() => {});
  }
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/post-measure.json`, JSON.stringify(results, null, 2));
const summary = {};
for (const k of Object.keys(results)) {
  const m = results[k];
  summary[k] = {
    board: m.board?.w,
    boardTrayGap: m.boardTrayGap,
    leftGap: m.leftGap,
    glyph: m.glyph,
    glyphInsidePlaque: m.glyphInsidePlaque,
    glyphBoardOverlap: m.glyphBoardOverlap,
    glyphPad: m.glyphPad,
    plaqueOverflow: m.plaqueOverflow,
    midDelta: m.midDelta,
    zeroScroll: m.zeroScroll,
    ratio: m.ratio,
    trayH: m.trayH,
    slotPct: m.slotPct,
    red: m.redEdges && Object.fromEntries(Object.entries(m.redEdges).map(([kk, v]) => [kk, v.ok])),
    innerPad: m.innerPad,
    boardShadow: m.boardShadow?.slice?.(0, 80),
  };
}
console.log('SUMMARY', JSON.stringify(summary, null, 2));
