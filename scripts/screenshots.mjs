import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 520, height: 1180 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
page.on('dialog', async (d) => { logs.push(`DIALOG: ${d.message()}`); await d.dismiss(); });
// 進度系統：開局要揀精靈，先預設一個存檔
await page.addInitScript(() => { if (!localStorage.getItem('hw-adventure-save')) localStorage.setItem('hw-adventure-save', JSON.stringify({ version: 2, starter: 'otter', active: 'otter', spirits: { otter: { quarters: 0, shownStage: 1 } } })); });
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });

async function draw(strokes) {
  const box = await page.locator('canvas.board-ink').boundingBox();
  for (const s of strokes) {
    await page.mouse.move(box.x + s[0][0] * box.width, box.y + s[0][1] * box.height);
    await page.mouse.down();
    for (let i = 1; i < s.length; i++) {
      await page.mouse.move(box.x + s[i][0] * box.width, box.y + s[i][1] * box.height, { steps: 12 });
    }
    await page.mouse.up();
  }
}

// Practice: L3 → 日 (index 17)
for (let i = 0; i < 17; i++) await page.getByText('下一字 ➡️').click();
await page.waitForTimeout(1500);
await page.screenshot({ path: '/workspace/screens/practice-template.png', fullPage: true });
await page.getByText('▶️ 播放筆順示範').click();
await page.waitForTimeout(2200);
await page.screenshot({ path: '/workspace/screens/practice-demo.png', fullPage: true });
await page.waitForTimeout(4000);
// write 日 roughly (off-centre, smaller)
await draw([
  [[0.35, 0.3], [0.35, 0.75]],
  [[0.35, 0.3], [0.62, 0.3], [0.62, 0.75]],
  [[0.36, 0.52], [0.61, 0.52]],
  [[0.36, 0.74], [0.61, 0.74]],
]);
await page.getByText('✅ 寫好了').click();
await page.waitForTimeout(500);
await page.screenshot({ path: '/workspace/screens/practice-feedback.png', fullPage: true });
logs.push('practice feedback: ' + await page.locator('.feedback').innerText());

// L1 shape: circle demo
await page.getByText('L1 形狀').click();
await page.getByText('下一字 ➡️').click();
await page.getByText('下一字 ➡️').click();
await page.getByText('▶️ 播放筆順示範').click();
await page.waitForTimeout(1500);
await page.screenshot({ path: '/workspace/screens/practice-shape-demo.png', fullPage: true });

// Battle
await page.getByText('⚔️ 怪獸大戰（抄寫）').click();
await page.getByText('第3關').click();
await page.waitForTimeout(300);
await page.screenshot({ path: '/workspace/screens/battle.png', fullPage: true });
// 一 correct
await draw([[[0.2, 0.5], [0.8, 0.5]]]);
await page.getByText('⚔️ 攻擊').click();
await page.waitForTimeout(400);
await page.screenshot({ path: '/workspace/screens/battle-hit.png', fullPage: true });
logs.push('battle 1: ' + await page.locator('.feedback').innerText());
await page.waitForTimeout(1300);
// now 二 : write 十 (wrong)
await draw([[[0.2, 0.5], [0.8, 0.5]], [[0.5, 0.2], [0.5, 0.8]]]);
await page.getByText('⚔️ 攻擊').click();
await page.waitForTimeout(400);
await page.screenshot({ path: '/workspace/screens/battle-poor.png', fullPage: true });
logs.push('battle 2 (十 for 二): ' + await page.locator('.feedback').innerText());
await page.waitForTimeout(1400);
logs.push('target after poor still: ' + await page.locator('.big-target .glyph').innerText());
// write 二 correctly
await draw([[[0.3, 0.38], [0.7, 0.38]], [[0.2, 0.66], [0.8, 0.66]]]);
await page.getByText('⚔️ 攻擊').click();
await page.waitForTimeout(400);
// 第3關第1層係小怪 (HP 40)：一 (-30) + 二 (-30) 就打低，會出勝利畫面
logs.push('battle 3 (二): ' + await page.locator('.feedback, .victory-title').first().innerText());
logs.push('hp width: ' + await page.locator('.hp-fill').getAttribute('style'));
await page.waitForTimeout(1400);
if (await page.getByText('下一層 ➡️').count()) await page.getByText('下一層 ➡️').click();
logs.push('next target: ' + await page.locator('.big-target .glyph').innerText());
await page.screenshot({ path: '/workspace/screens/battle-next.png', fullPage: true });
console.log(logs.join('\n'));
await browser.close();
