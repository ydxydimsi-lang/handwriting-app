// 進度系統截圖 (平板 1024x768 + 手機 390x844)
// 用法：npm run build && npx vite preview --port 4173 &
//       node scripts/screenshots-progression.mjs [http://localhost:4173/]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://localhost:4173/';
const OUT = new URL('../screenshots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const KEY = 'hw-adventure-save';
const d = new Date();
const TODAY = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const VIEWPORTS = {
  tablet: { width: 1024, height: 768, deviceScaleFactor: 1, hasTouch: true },
  phone: { width: 390, height: 844, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
};

const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const logs = [];

function seed(over) {
  return {
    version: 2, starter: 'otter', active: 'otter', spirits: { otter: { quarters: 0, shownStage: 1 } }, coins: 0,
    ownedDecorations: [], ownedEffects: ['boom'], equipped: { head: null, neck: null, face: null, effect: 'boom' },
    dungeon: { levelIdx: 0, floor: 0, itemIdx: 0 }, clearedLevels: [], stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
    practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
    ...over,
  };
}

async function newPage(vpName, save) {
  const ctx = await browser.newContext({ viewport: { width: VIEWPORTS[vpName].width, height: VIEWPORTS[vpName].height }, ...VIEWPORTS[vpName] });
  if (save) await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem(k, v); sessionStorage.setItem('seeded', '1'); } }, [KEY, JSON.stringify(save)]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => logs.push(`[${vpName}] PAGEERROR ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`[${vpName}] console.error ${m.text()}`); });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  return { ctx, page };
}

async function draw(page, strokes) {
  await page.locator('canvas.board-ink').scrollIntoViewIfNeeded();
  const box = await page.locator('canvas.board-ink').boundingBox();
  for (const s of strokes) {
    await page.mouse.move(box.x + s[0][0] * box.width, box.y + s[0][1] * box.height);
    await page.mouse.down();
    for (let i = 1; i < s.length; i++) await page.mouse.move(box.x + s[i][0] * box.width, box.y + s[i][1] * box.height, { steps: 14 });
    await page.mouse.up();
  }
}
const VERTICAL = [[[0.5, 0.18], [0.5, 0.82]]];
const HORIZONTAL = [[[0.18, 0.5], [0.82, 0.5]]];
const shot = (page, name, vp, fullPage = false) => page.screenshot({ path: `${OUT}progression-${name}-${vp}.png`, fullPage });

for (const vp of Object.keys(VIEWPORTS)) {
  // 1. 開局三選一
  {
    const { ctx, page } = await newPage(vp, null);
    await page.locator('.starter-card.el-otter').click();
    await page.waitForTimeout(300);
    await shot(page, 'starter', vp);
    await page.getByText('就揀水水獺！').click();
    await page.waitForTimeout(500);
    // 2. 小怪戰鬥 (第1關第1層)：寫垂直線，打中
    await draw(page, VERTICAL);
    await page.getByText('⚔️ 攻擊！').click();
    await page.waitForTimeout(350);
    logs.push(`[${vp}] minion feedback: ${await page.locator('.feedback').innerText()}`);
    await shot(page, 'battle-minion', vp, vp === 'phone');
    const saved = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY));
    logs.push(`[${vp}] saved after starter+hit: starter=${saved.starter} quarters=${saved.spirits.otter.quarters} floor=${saved.dungeon.floor}`);
    await ctx.close();
  }
  // 3. Boss：已通關 3 次 (12/4)，打低 boss = 第 4 次通關 → 結果畫面第一次進化
  {
    const { ctx, page } = await newPage(vp, seed({ spirits: { otter: { quarters: 12, shownStage: 1 } }, coins: 0, dungeon: { levelIdx: 0, floor: 3, itemIdx: 0 }, ownedDecorations: ['scarf-red'], equipped: { head: null, neck: 'scarf-red', face: null, effect: 'boom' } }));
    await page.getByText('⚔️ 怪獸大戰（抄寫）').click();
    await page.waitForTimeout(500);
    await draw(page, VERTICAL);
    await page.getByText('⚔️ 攻擊！').click();
    await page.waitForTimeout(350);
    await shot(page, 'boss', vp, vp === 'phone');
    await page.waitForTimeout(1200);
    await draw(page, HORIZONTAL);
    await page.getByText('⚔️ 攻擊！').click();
    await page.waitForTimeout(500);
    await shot(page, 'boss-reward', vp, vp === 'phone');
    // 4. 進化
    await page.locator('.evolve-card').waitFor({ timeout: 4000 });
    await page.waitForTimeout(1900); // 進化畫面延遲 1.1 秒淡入
    await shot(page, 'evolution', vp);
    const saved = JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY));
    logs.push(`[${vp}] after boss: quarters=${saved.spirits.otter.quarters} shown=${saved.spirits.otter.shownStage} coins=${saved.coins} cleared=${saved.clearedLevels}`);
    await page.getByText('好嘢！').click();
    // 重新載入：進度仍在
    await page.reload({ waitUntil: 'networkidle' });
    logs.push(`[${vp}] after reload status: ${await page.locator('.status-bar').innerText()}`);
    await ctx.close();
  }
  // 5. 商店
  {
    const { ctx, page } = await newPage(vp, seed({ spirits: { otter: { quarters: 22, shownStage: 2 } }, coins: 185, ownedDecorations: ['hat-straw'], ownedEffects: ['boom', 'stars'], equipped: { head: 'hat-straw', neck: null, face: null, effect: 'stars' }, clearedLevels: [1, 2, 3, 4, 5] }));
    await page.getByText('🛍️ 商店').click();
    await page.waitForTimeout(300);
    const scarf = page.locator('.shop-card', { hasText: '頸巾' }).locator('button');
    await scarf.click();
    await scarf.click();
    await page.waitForTimeout(400);
    await shot(page, 'shop', vp, true);
    logs.push(`[${vp}] shop msg: ${await page.locator('.shop-msg').innerText()} | coins ${await page.locator('.shop-coins').innerText()}`);
    await ctx.close();
  }
  // 6. 頂部進度 (通關 2 次 + 練習一組 = 9/4 → 4 格 [滿, 滿, ¼, 空]，再通關 2 次就進化)
  {
    const { ctx, page } = await newPage(vp, seed({ spirits: { otter: { quarters: 9, shownStage: 1 } }, coins: 25 }));
    await page.locator('.status-bar').screenshot({ path: `${OUT}progression-statusbar-${vp}.png` });
    logs.push(`[${vp}] status bar: ${(await page.locator('.status-bar').innerText()).replace(/\n/g, ' | ')}`);
    await ctx.close();
  }
  // 7. 印寫練習：今組已寫 4 個字，再寫 1 個完成一組 → +¼ (格仔多咗一小格)
  {
    const roundTargets = ['shape:horizontal', 'shape:circle', 'shape:cross', 'shape:slash'];
    const { ctx, page } = await newPage(vp, seed({ spirits: { otter: { quarters: 9, shownStage: 1 } }, practice: { roundTargets, date: TODAY, quartersToday: 0, setsCompleted: 2 } }));
    await page.getByText('L1 形狀').click();
    await page.waitForTimeout(800);
    await draw(page, VERTICAL);
    await page.getByText('✅ 寫好喇').click();
    await page.waitForTimeout(600);
    await shot(page, 'practice', vp, true);
    logs.push(`[${vp}] practice: ${await page.locator('.feedback').innerText()} / ${await page.locator('.practice-reward').innerText()} / ${(await page.locator('.status-bar').innerText()).replace(/\n/g, ' | ')}`);
    await ctx.close();
  }
  // 8. 印寫練習：今日已攞滿 ½ → 溫和提示
  {
    const roundTargets = ['shape:horizontal', 'shape:circle', 'shape:cross', 'shape:slash'];
    const { ctx, page } = await newPage(vp, seed({ spirits: { otter: { quarters: 10, shownStage: 1 } }, practice: { roundTargets, date: TODAY, quartersToday: 2, setsCompleted: 2 } }));
    await page.getByText('L1 形狀').click();
    await page.waitForTimeout(800);
    await draw(page, VERTICAL);
    await page.getByText('✅ 寫好喇').click();
    await page.waitForTimeout(600);
    await shot(page, 'practice-cap', vp, true);
    logs.push(`[${vp}] practice cap: ${await page.locator('.practice-reward').innerText()}`);
    await ctx.close();
  }
}
console.log(logs.join('\n'));
await browser.close();
