/**
 * 瀏覽器實機截圖驗證結構島：
 * 喺同一個 Node process 啟動 Vite dev server（port 4199），用 Playwright 開 Chrome/Edge 截圖後自動關機。
 */
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = 'C:/Users/User/.gemini/antigravity/brain/151870cc-0c32-4a13-8b4c-f5518b4f434c';
mkdirSync(OUT, { recursive: true });

const SAVE_KEY = 'hw-adventure-save';
const SESSION_KEY = 'hw-local-session';

const save = {
  version: 2,
  starter: 'otter',
  active: 'otter',
  spirits: {
    otter: { quarters: 12, shownStage: 2 },
    bird: { quarters: 0, shownStage: 1 },
    bunny: { quarters: 0, shownStage: 1 },
  },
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
  child: { childId: 'preview-structure', nickname: '測試', avatar: 'otter' },
  pairingCode: 'ABCD-EFGH',
};

const exe = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
].find((p) => p && existsSync(p));

const bank = JSON.parse(readFileSync(join(root, 'src', 'data', 'characterBank.json'), 'utf8'));

const server = await createServer({
  root,
  server: { host: '127.0.0.1', port: 4199, strictPort: true },
  logLevel: 'silent',
});
await server.listen();
console.log('vite listening:', server.resolvedUrls);

const browser = await chromium.launch({
  executablePath: exe,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});

const errors = [];
try {
  const ctx = await browser.newContext({
    viewport: { width: 1024, height: 768 },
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
  page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`CONSOLE_ERROR: ${msg.text()}`);
  });

  await page.goto('http://127.0.0.1:4199/', { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(800);

  // 進入結構島
  const rightBtn = page.locator('.world-map-arrow-btn-right');
  if (await rightBtn.count()) {
    await rightBtn.click();
    await page.waitForTimeout(700);
  }
  const structureCap = page.locator('[data-island="structure"]');
  if (await structureCap.count()) {
    const b = await structureCap.boundingBox();
    if (b) {
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(600);
    }
  }
  if (!(await page.locator('.structure-dojo').count())) {
    const cap = page.locator('.world-map-caption').filter({ hasText: '結構島' });
    if (await cap.count()) {
      await cap.first().click({ force: true });
      await page.waitForTimeout(600);
    }
  }

  // 第 2 關（上下）
  await page.locator('.structure-dojo-map-sign').nth(1).click();
  await page.waitForTimeout(600);
  const currentChar = (await page.locator('.structure-dojo-ui-progress-char').textContent())?.trim() ?? '';
  await page.screenshot({ path: `${OUT}/dojo-level2-idle.png`, fullPage: false });

  // 用 mouse 真實劃一刀沿住當前字嘅 tb 縫
  const entry = bank.characters.find((c) => c.char === currentChar);
  const glyphImg = page.locator('.structure-dojo-glyph-img').first();
  const gb = await glyphImg.boundingBox();
  if (entry && gb) {
    const z = entry.cutZones[0];
    const y = gb.y + z.position * gb.height;
    const x1 = gb.x + 0.05 * gb.width;
    const x2 = gb.x + 0.95 * gb.width;
    await page.mouse.move(x1, y);
    await page.mouse.down();
    await page.mouse.move(x2, y, { steps: 15 });
    await page.mouse.up();
    await page.waitForTimeout(420);
    await page.screenshot({ path: `${OUT}/dojo-level2-slash.png`, fullPage: false });
    await page.waitForTimeout(500);
  }

  // 打開「測試切開」截英、班、同、品
  await page.locator('.structure-dojo-slice-test-toggle').click();
  await page.waitForTimeout(200);

  const pickTest = async (ch, phaseLabel, filename) => {
    await page.locator('.structure-dojo-slice-test-panel button', { hasText: ch }).first().click();
    await page.waitForTimeout(150);
    await page.locator('.structure-dojo-slice-test-panel button', { hasText: phaseLabel }).first().click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${OUT}/${filename}`, fullPage: false });
  };

  await pickTest('英', '切開', 'dojo-split-ying.png');
  await pickTest('班', '第一刀', 'dojo-partial-ban.png');
  await pickTest('同', '切開', 'dojo-split-tong.png');
  await pickTest('品', '切開', 'dojo-split-pin.png');
  await page.locator('.structure-dojo-slice-test-toggle').click();
  await page.waitForTimeout(150);

  // 第 8 關（全包圍）：一筆連住切全部分割位
  const bestTour = (zones) => {
    const paths = zones.map((z) => z.path.map(([x, y]) => ({ x, y })));
    let bo = [];
    let bj = Infinity;
    for (let s = 0; s < paths.length; s++) {
      for (const r of [false, true]) {
        const rem = paths.map((p) => p.map((q) => ({ ...q })));
        const first = rem.splice(s, 1)[0];
        if (r) first.reverse();
        const ord = [...first];
        let jump = 0;
        while (rem.length) {
          const cur = ord[ord.length - 1];
          let bi = 0;
          let br = false;
          let bd = Infinity;
          rem.forEach((p, i) => {
            const d0 = Math.hypot(p[0].x - cur.x, p[0].y - cur.y);
            const d1 = Math.hypot(p[p.length - 1].x - cur.x, p[p.length - 1].y - cur.y);
            if (d0 < bd) { bd = d0; bi = i; br = false; }
            if (d1 < bd) { bd = d1; bi = i; br = true; }
          });
          jump += bd;
          const next = rem.splice(bi, 1)[0];
          if (br) next.reverse();
          ord.push(...next);
        }
        if (jump < bj) { bj = jump; bo = ord; }
      }
    }
    return bo;
  };

  await page.locator('.structure-dojo-pause-btn').click();
  await page.waitForTimeout(300);
  await page.locator('.structure-dojo-map-sign').nth(7).click();
  await page.waitForTimeout(500);
  const enclChar = (await page.locator('.structure-dojo-ui-progress-char').textContent())?.trim() ?? '';
  const enclEntry = bank.characters.find((c) => c.char === enclChar);
  const gb8 = await page.locator('.structure-dojo-glyph-img').first().boundingBox();
  if (enclEntry && gb8) {
    const tour = bestTour(enclEntry.cutZones.filter((z) => !z.disabled));
    await page.mouse.move(gb8.x + tour[0].x * gb8.width, gb8.y + tour[0].y * gb8.height);
    await page.mouse.down();
    for (const pt of tour.slice(1)) {
      await page.mouse.move(gb8.x + pt.x * gb8.width, gb8.y + pt.y * gb8.height, { steps: 6 });
    }
    await page.mouse.up();
    await page.waitForTimeout(420);
    await page.screenshot({ path: `${OUT}/dojo-encl-chain.png`, fullPage: false });
    await page.waitForTimeout(500);
  }

  // 第 8 關（全包圍）：只切一邊 → 顯示還差幾刀
  await page.locator('.structure-dojo-pause-btn').click();
  await page.waitForTimeout(300);
  await page.locator('.structure-dojo-map-sign').nth(7).click();
  await page.waitForTimeout(500);
  const enclPartialChar = (await page.locator('.structure-dojo-ui-progress-char').textContent())?.trim() ?? '';
  const partialEntry = bank.characters.find((c) => c.char === enclPartialChar);
  const gb8p = await page.locator('.structure-dojo-glyph-img').first().boundingBox();
  if (partialEntry && gb8p) {
    const z0 = partialEntry.cutZones.find((z) => !z.disabled);
    const p0 = z0.path[0];
    const p1 = z0.path[z0.path.length - 1];
    await page.mouse.move(gb8p.x + p0[0] * gb8p.width, gb8p.y + p0[1] * gb8p.height);
    await page.mouse.down();
    await page.mouse.move(gb8p.x + p1[0] * gb8p.width, gb8p.y + p1[1] * gb8p.height, { steps: 15 });
    await page.mouse.up();
    await page.waitForTimeout(420);
    await page.screenshot({ path: `${OUT}/dojo-encl-partial.png`, fullPage: false });
  }

  await ctx.close();
  console.log(JSON.stringify({ currentChar, enclChar, enclPartialChar, errors, out: OUT }, null, 2));
} finally {
  await browser.close();
  await server.close();
}
