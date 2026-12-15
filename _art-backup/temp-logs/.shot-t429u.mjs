import { chromium } from 'playwright-core';
const OUT='/workspace/structure-island-preview/screenshots-t429u';
const save = {version:2,starter:'otter',active:'otter',spirits:{otter:{quarters:12,shownStage:2},bird:{quarters:0,shownStage:1},bunny:{quarters:0,shownStage:1}},coins:50,ownedDecorations:[],ownedEffects:['boom'],equipped:{head:null,neck:null,face:null,effect:'boom'},dungeon:{levelIdx:0,floor:0,itemIdx:0},clearedLevels:[],stats:{minionsDefeated:0,bossesDefeated:0,coinsEarned:0},practice:{roundTargets:[],date:'',quartersToday:0,setsCompleted:0}};
const session = {entered:true,loginRole:'student',adultRole:null,child:{childId:'p',nickname:'試玩',avatar:'otter'},pairingCode:'ABCD-EFGH'};
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true });
await ctx.addInitScript(([a,b,c,d]) => { localStorage.setItem(a,b); localStorage.setItem(c,d); }, ['hw-adventure-save', JSON.stringify(save), 'hw-local-session', JSON.stringify(session)]);
const page = await ctx.newPage();
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto('http://127.0.0.1:4177/', { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
const rightBtn = page.locator('.world-map-arrow-btn-right');
if (await rightBtn.count()) { await rightBtn.click(); await page.waitForTimeout(700); }
const structure = page.locator('[data-island="structure"]');
if (await structure.count()) { const b = await structure.boundingBox(); if (b) await page.mouse.click(b.x+b.width/2, b.y+b.height/2); await page.waitForTimeout(900); }
await page.locator('.structure-dojo-level-btn').first().click();
await page.waitForTimeout(1000);
await page.locator('.structure-dojo-slice-test-toggle').click();
await page.waitForTimeout(400);
const chars = ['他','思','樹','高','同','國','品','做','街','意'];
const summary = [];
for (const ch of chars) {
  const btn = page.locator('.structure-dojo-slice-test-panel button', { hasText: ch }).first();
  if (!(await btn.count())) { summary.push({ch, err:'no button'}); continue; }
  await btn.click();
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${ch}-idle.png` });
  const first = page.locator('.structure-dojo-slice-test-panel button', { hasText: '第一刀' });
  if (await first.isEnabled()) {
    await first.click();
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${OUT}/${ch}-first-cut.png` });
    const banner = await page.locator('.structure-dojo-banner, .structure-dojo-test-banner, [class*="banner"]').allTextContents().catch(()=>[]);
    summary.push({ch, phase:'partial', banner: banner.join('|').slice(0,80)});
  }
  await page.locator('.structure-dojo-slice-test-panel button', { hasText: '切開' }).click();
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${OUT}/${ch}-split.png` });
  const triple = await page.locator('.structure-dojo-glyph-burst.is-triple, .is-triple').count();
  const imgs = await page.locator('.structure-dojo-glyph-burst img').count();
  summary.push({ch, phase:'split', triple, imgs});
}
console.log(JSON.stringify(summary,null,2));
await browser.close();
