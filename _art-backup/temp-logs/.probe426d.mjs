import { chromium } from 'playwright-core';
const save = {version:2,starter:'otter',active:'otter',spirits:{otter:{quarters:12,shownStage:2},bird:{quarters:0,shownStage:1},bunny:{quarters:0,shownStage:1}},coins:50,ownedDecorations:[],ownedEffects:['boom'],equipped:{head:null,neck:null,face:null,effect:'boom'},dungeon:{levelIdx:0,floor:0,itemIdx:0},clearedLevels:[],stats:{minionsDefeated:0,bossesDefeated:0,coinsEarned:0},practice:{roundTargets:[],date:'',quartersToday:0,setsCompleted:0}};
const session = {entered:true,loginRole:'student',adultRole:null,child:{childId:'p',nickname:'試玩',avatar:'otter'},pairingCode:'ABCD-EFGH'};
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true });
await ctx.addInitScript(([a,b,c,d]) => { localStorage.setItem(a,b); localStorage.setItem(c,d); }, ['hw-adventure-save', JSON.stringify(save), 'hw-local-session', JSON.stringify(session)]);
const page = await ctx.newPage();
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
const rect = async (sel) => { const l = page.locator(sel); const n = await l.count(); const out=[]; for (let i=0;i<n;i++){ const b = await l.nth(i).boundingBox(); const t = await l.nth(i).evaluate(e=>getComputedStyle(e).transform+' | '+e.className+' | z'+getComputedStyle(e).zIndex); out.push({b, t}); } return out; };
for (const ch of ['同','國']) {
  await page.locator('.structure-dojo-slice-test-panel button', { hasText: ch }).first().click();
  await page.waitForTimeout(300);
  const idleGlyph = await rect('.structure-dojo-scroll-char .structure-dojo-glyph-img');
  const idleScroll = await rect('.structure-dojo-scroll-img');
  await page.locator('.structure-dojo-slice-test-panel button', { hasText: '切開' }).click();
  await page.waitForTimeout(500);
  const cs = await page.evaluate(()=>{const g=document.querySelector('.structure-dojo-glyph-img'); const c=g.parentElement; const s=getComputedStyle(g); return {w:s.width,h:s.height,pos:s.position,cw:getComputedStyle(c).width, ch:getComputedStyle(c).height, inset:getComputedStyle(c).inset, parent:g.parentElement.className, html:c.outerHTML.slice(0,200), gp:g.parentElement.parentElement.className};}); console.log(JSON.stringify(cs)); console.log(ch, JSON.stringify({idleGlyph, idleScroll,
    stage: await rect('.structure-dojo-scroll-stage'),
    cls: await page.locator('.structure-dojo-scroll-split').getAttribute('class'), burst: await rect('.structure-dojo-glyph-burst'),
    parts: await rect('.structure-dojo-glyph-burst img'),
    halves: await rect('.structure-dojo-split-art'),
  }, null, 0));
}
await browser.close();
