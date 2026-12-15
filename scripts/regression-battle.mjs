// 第 1 輪測試報告回歸測試 (真瀏覽器)：
//   #1 double-tap 攻擊只前進一題；寫得未好重複幾次都唔轉字；轉 tab 返嚟仍然係同一個字
//   #2 同一日 3 組練習 → ½ (第 3 組到上限)，「今日」2 格填滿；double-tap 寫好喇唔會計兩次
//   #6 窄畫面入戰鬥 / 練習：寫字格同攻擊 (寫好喇) 掣唔使碌都見到
// 用法：npm run build && npx vite preview --port 4173 & node scripts/regression-battle.mjs [url]
import { chromium } from 'playwright-core';

const URL = process.argv[2] ?? 'http://localhost:4173/';
const KEY = 'hw-adventure-save';
const baseSave = (dungeon) => ({
  version: 2, starter: 'otter', active: 'otter', spirits: { otter: { quarters: 0, shownStage: 1 } }, coins: 0,
  ownedDecorations: [], ownedEffects: ['boom'], equipped: { head: null, neck: null, face: null, effect: 'boom' },
  dungeon, clearedLevels: [], stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
  practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
});
// Level 1 頭 5 個形狀嘅標準筆畫 (0–1 座標)
const L1 = [
  [[[0.5, 0.15], [0.5, 0.85]]],
  [[[0.15, 0.5], [0.85, 0.5]]],
  [Array.from({ length: 49 }, (_, i) => { const a = -Math.PI / 2 - (i / 48) * 2 * Math.PI; return [0.5 + 0.28 * Math.cos(a), 0.5 + 0.28 * Math.sin(a)]; })],
  [[[0.5, 0.15], [0.5, 0.85]], [[0.15, 0.5], [0.85, 0.5]]],
  [[[0.78, 0.22], [0.22, 0.78]]],
];

let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) failed++; };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function open(save, viewport = { width: 1024, height: 768 }) {
  const ctx = await browser.newContext({ viewport, hasTouch: true });
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.clear(); localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [KEY, JSON.stringify(save)]);
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle' });
  return { ctx, page };
}
async function draw(page, strokes) {
  const b = await page.locator('canvas.board-ink').boundingBox();
  for (const s of strokes) {
    await page.mouse.move(b.x + s[0][0] * b.width, b.y + s[0][1] * b.height);
    await page.mouse.down();
    for (const p of s.slice(1)) await page.mouse.move(b.x + p[0] * b.width, b.y + p[1] * b.height, { steps: 4 });
    await page.mouse.up();
  }
}
const target = (page) => page.evaluate(() => document.querySelector('.big-target .glyph')?.textContent ?? document.querySelector('.big-target')?.textContent);
const saved = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const doubleClick = (page, sel) => page.evaluate((s) => { const b = document.querySelector(s); b.click(); b.click(); }, sel);

// ---- #1 戰鬥 ----
{
  const { ctx, page } = await open(baseSave({ levelIdx: 2, floor: 0, itemIdx: 0 }));
  await page.getByText('怪獸大戰').first().click();
  await page.waitForTimeout(400);
  const t0 = await target(page);
  await draw(page, [[[0.2, 0.5], [0.8, 0.5]]]);
  await doubleClick(page, 'button.btn.red');
  await page.waitForTimeout(1600);
  const t1 = await target(page);
  check(t0 === '一' && t1 === '二', `double-tap 攻擊只前進一題 (${t0} → ${t1})`);
  check((await saved(page)).dungeon.itemIdx === 1, '打中後題號即刻存檔 (itemIdx = 1)');
  // 寫得未好：亂點一下 / 寫錯形，單擊同 double-tap 都試
  for (let i = 0; i < 6; i++) {
    await draw(page, i % 2 ? [[[0.5, 0.15], [0.5, 0.85]]] : [[[0.3, 0.3], [0.32, 0.31]]]);
    if (i % 3 === 0) await doubleClick(page, 'button.btn.red'); else await page.locator('button.btn.red').click();
    await page.waitForTimeout(1500);
  }
  check((await target(page)) === '二', `寫得未好 6 次之後仍然係「二」(${await target(page)})`);
  await page.getByText('印寫練習').first().click();
  await page.waitForTimeout(300);
  await page.getByText('怪獸大戰').first().click();
  await page.waitForTimeout(400);
  check((await target(page)) === '二', `轉 tab 返嚟仍然係「二」(${await target(page)})`);
  await ctx.close();
}

// ---- #2 練習 3 組 ----
{
  const { ctx, page } = await open(baseSave({ levelIdx: 0, floor: 0, itemIdx: 0 }));
  const qs = [];
  for (let set = 0; set < 3; set++) {
    await page.locator('.chip').first().click();
    await page.waitForTimeout(200);
    for (let i = 0; i < 5; i++) {
      await draw(page, L1[i]);
      await doubleClick(page, 'button.btn.green');
      await page.waitForTimeout(700);
      await page.getByRole('button', { name: /下一字/ }).click();
      await page.waitForTimeout(150);
    }
    qs.push((await saved(page)).spirits.otter.quarters);
  }
  check(JSON.stringify(qs) === '[1,2,2]', `3 組練習：四分一 ${JSON.stringify(qs)} (預期 [1,2,2])`);
  const slots = await page.locator('.today-slot.on').count();
  check(slots === 2, `「今日」格填咗 ${slots} / 2`);
  await ctx.close();
}

// ---- #6 窄畫面 ----
for (const vp of [{ width: 390, height: 844 }, { width: 500, height: 670 }]) {
  const { ctx, page } = await open(baseSave({ levelIdx: 2, floor: 0, itemIdx: 0 }), vp);
  for (const [tab, btn] of [['怪獸大戰', 'button.btn.red'], ['印寫練習', 'button.btn.green']]) {
    await page.getByText(tab).first().click();
    await page.waitForTimeout(1200);
    const r = await page.evaluate((s) => {
      const c = document.querySelector('canvas.board-ink').getBoundingClientRect();
      const b = document.querySelector(s).getBoundingClientRect();
      return { top: c.top, bottom: b.bottom, h: window.innerHeight };
    }, btn);
    check(r.top >= 0 && r.bottom <= r.h, `${vp.width}×${vp.height} ${tab}：寫字格頂 ${Math.round(r.top)} / 掣底 ${Math.round(r.bottom)} ≤ ${r.h}`);
  }
  await ctx.close();
}

await browser.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
