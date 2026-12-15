import { chromium } from 'playwright-core';
import fs from 'node:fs';
const OUT = '/workspace/game-design/screens-ot';
const PROG = '/workspace/game-design/scoring-tighten-progress.md';
const note = (s) => fs.appendFileSync(PROG, `- ${new Date().toTimeString().slice(0,5)} (screens-ot) ${s}\n`);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('dialog', (d) => d.accept());
await page.addInitScript(() => {
  if (!localStorage.getItem('hw-adventure-save')) localStorage.setItem('hw-adventure-save', JSON.stringify({ version: 2, starter: 'otter', active: 'otter', spirits: { otter: { quarters: 0, shownStage: 1 } } }));
  localStorage.setItem('hw-child-id', 'demo-child-0001');
  localStorage.setItem('hw-child-settings:demo-child-0001', JSON.stringify({ difficulty: 'hard', enabledChecks: { direction: true, spacing: true }, updatedAt: new Date().toISOString(), updatedByRole: 'adult' }));
});
await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
async function draw(strokes) {
  const c = page.locator('canvas.board-ink').first();
  await c.scrollIntoViewIfNeeded();
  const box = await c.boundingBox();
  for (const s of strokes) {
    await page.mouse.move(box.x + s[0][0] * box.width, box.y + s[0][1] * box.height);
    await page.mouse.down();
    for (let i = 1; i < s.length; i++) await page.mouse.move(box.x + s[i][0] * box.width, box.y + s[i][1] * box.height, { steps: 14 });
    await page.mouse.up();
  }
}
async function openAdult() {
  const g = page.locator('button.adult-gate');
  await g.scrollIntoViewIfNeeded();
  const b = await g.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(3300);
  await page.mouse.up();
  await page.waitForSelector('.adult-overlay');
  await page.waitForTimeout(300);
}
// (4) practice L3 first char 一 written right-to-left → direction hint
await page.getByText('L3 簡單字').first().click();
await page.waitForTimeout(800);
await draw([[[0.8, 0.5], [0.2, 0.5]]]);
await page.getByText('✅ 寫好喇').click();
await page.waitForTimeout(600);
const fb = await page.locator('.feedback').first().innerText().catch(() => '');
console.log('practice feedback:', fb);
await page.locator('.feedback').first().scrollIntoViewIfNeeded();
if (!process.env.SKIP14) await page.screenshot({ path: `${OUT}/4-child-hint-direction.png` });
if (!process.env.SKIP14) note(`4-child-hint-direction.png: practice 一 drawn right-to-left (hard, direction on) → feedback "${fb.replace(/\n/g, ' / ')}"`);
// one correct practice
await draw([[[0.2, 0.5], [0.8, 0.5]]]);
await page.getByText('✅ 寫好喇').click();
await page.waitForTimeout(500);
// battle: 第3關 一 correct + wrong
await page.getByText('⚔️ 怪獸大戰（抄寫）').click();
await page.getByText('第3關').first().click();
await page.waitForTimeout(800);
await draw([[[0.2, 0.5], [0.8, 0.5]]]);
await page.getByText('⚔️ 攻擊！').click();
await page.waitForTimeout(1500);
await draw([[[0.3, 0.3], [0.7, 0.7]], [[0.7, 0.3], [0.3, 0.7]]]);
await page.getByText('⚔️ 攻擊！').click();
await page.waitForTimeout(1500);
// (1) adult settings
await page.setViewportSize({ width: 1024, height: 768 });
await openAdult();
if (!process.env.SKIP14) await page.screenshot({ path: `${OUT}/1-adult-settings-1024x768.png` });
if (!process.env.SKIP14) note('1-adult-settings-1024x768.png: adult settings overlay after 3-s long-press gate (1024x768)');
// (2) records list
await page.getByRole('button', { name: '打開寫字紀錄' }).click();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/2-records-list-1024x768.png` });
const n = await page.locator('.adult-record-item').count();
note(`2-records-list-1024x768.png: records page list (${n} records from practice+battle)`);
// (3) detail
if (n) { await page.locator('.adult-record-item').last().click(); await page.waitForTimeout(800); }
const prev = page.locator('.adult-record-preview');
if (await prev.count()) await prev.scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/3-records-detail-1024x768.png` });
await page.screenshot({ path: `${OUT}/3b-records-detail-fullpage.png`, fullPage: true });
note('3-records-detail-1024x768.png (+3b fullpage): record detail with SVG-redrawn strokes, judgement + OT results');
console.log('records', n);
await browser.close();
