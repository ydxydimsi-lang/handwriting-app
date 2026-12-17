// 冒險島瀏覽器實景截圖：
// 1) 練習模式「認識筆劃」(T1s)：截取 AnimCJK 港式楷書筆畫 (乀、ㄱ、stroke:pingpie)
// 2) 戰鬥模式 (T3 獨體字)：寫歪後按「攻擊」，截取寫字區具體提示，再等自動清格後截圖確認紅心不變
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const require = createRequire(import.meta.url);
const hwDataDir = dirname(require.resolve('hanzi-writer-data/package.json'));

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 'C:/Users/User/.gemini/antigravity/brain/151870cc-0c32-4a13-8b4c-f5518b4f434c';

const SAVE = {
  version: 2,
  starter: 'otter',
  active: 'otter',
  spirits: { otter: { quarters: 0, shownStage: 1 } },
  coins: 0,
  ownedDecorations: [],
  ownedEffects: ['boom'],
  equipped: { head: null, neck: null, face: null, effect: 'boom' },
  dungeon: { levelIdx: 5, floor: 0, itemIdx: 0 },
  clearedLevels: [1, 2, 3, 4, 5, 6],
  stats: { minionsDefeated: 0, bossesDefeated: 0, coinsEarned: 0 },
  practice: { roundTargets: [], date: '', quartersToday: 0, setsCompleted: 0 },
};

const SESSION = {
  entered: true,
  loginRole: 'student',
  adultRole: null,
  child: { childId: 'shot-child', nickname: '小朋友', avatar: '🦦' },
  pairingCode: 'SHOT-1234',
};

process.env.VITE_ART_SET = 'final';
const server = await createServer({ root, server: { host: '127.0.0.1', port: 4199, strictPort: true } });
await server.listen();
const baseUrl = 'http://127.0.0.1:4199';

const exe = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => p && existsSync(p));

const browser = await chromium.launch({ executablePath: exe });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, hasTouch: true });
  await ctx.addInitScript(([sKey, sVal, lKey, lVal]) => {
    if (!sessionStorage.getItem('adv-shot-init')) {
      localStorage.clear();
      localStorage.setItem(sKey, sVal);
      localStorage.setItem(lKey, lVal);
      localStorage.setItem('preplayTipHideUntil', '2099-12-31');
      sessionStorage.setItem('adv-shot-init', '1');
    }
  }, ['hw-adventure-save', JSON.stringify(SAVE), 'hw-local-session', JSON.stringify(SESSION)]);

  const page = await ctx.newPage();
  await page.route('https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/*.json', async (route) => {
    const url = new URL(route.request().url());
    const name = decodeURIComponent(url.pathname.split('/').pop() ?? '');
    const file = join(hwDataDir, name);
    if (existsSync(file)) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: readFileSync(file, 'utf8') });
    } else {
      await route.abort();
    }
  });
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  // 地圖 → 冒險島 → 個人頁 → 選關卡
  const advBox = await page.locator('[data-island="adventure"]').boundingBox();
  if (!advBox) throw new Error('找不到冒險島定位');
  await page.mouse.click(advBox.x + advBox.width * 0.5, advBox.y + advBox.height * 0.55);
  await page.waitForTimeout(300);
  await page.locator('button.nav-levels').click();
  await page.waitForTimeout(300);

  // (1) 認識筆劃 (T1s / 筆劃學堂)
  await page.locator('article.level-map-card', { hasText: '認識筆劃' }).getByRole('button', { name: '進入' }).click();
  await page.waitForTimeout(450);

  const nextBtn = page.getByRole('button', { name: /下一字/ });
  // index 0 -> 3 (乀)
  for (let i = 0; i < 3; i++) await nextBtn.click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(OUT, 'adv-stroke-na.png') });

  // index 3 -> 6 (ㄱ)
  for (let i = 0; i < 3; i++) await nextBtn.click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(OUT, 'adv-stroke-zhe.png') });

  // index 6 -> 16 (stroke:pingpie)
  for (let i = 0; i < 10; i++) await nextBtn.click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(OUT, 'adv-stroke-pingpie.png') });

  // 返回個人頁 → 選關卡 → 進入 T3 獨體字（幽靈古堡）戰鬥
  await page.getByRole('button', { name: /返回個人頁/ }).click();
  await page.waitForTimeout(300);
  await page.locator('button.nav-levels').click();
  await page.waitForTimeout(300);
  await page.locator('article.level-map-card', { hasText: '獨體字' }).getByRole('button', { name: '進入' }).click();
  await page.waitForTimeout(550);

  // 畫一筆短斜線（多數會缺筆或方向／形態不合 → 觸發戰鬥具體提示並重寫）
  const box = await page.locator('canvas.board-ink').boundingBox();
  if (!box) throw new Error('找不到 canvas.board-ink');
  await page.mouse.move(box.x + box.width * 0.28, box.y + box.height * 0.28);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.72, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);

  await page.getByRole('button', { name: /攻擊/ }).click();
  await page.waitForTimeout(280);
  await page.screenshot({ path: join(OUT, 'adv-battle-hint.png') });

  // 等超過 AUTO_CLEAR_DELAY_MS (1100ms) 確認清格＋紅心無減
  await page.waitForTimeout(1250);
  await page.screenshot({ path: join(OUT, 'adv-battle-cleared.png') });

  console.log('saved 5 adventure screenshots');
} finally {
  await browser.close();
  await server.close();
}
