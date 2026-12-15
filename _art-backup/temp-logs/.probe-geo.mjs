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
for (const ch of ['樹','高']) {
await page.locator('.structure-dojo-slice-test-panel button', { hasText: ch }).first().click();
await page.waitForTimeout(300);
await page.locator('.structure-dojo-slice-test-panel button', { hasText: '切開' }).click();
await page.waitForTimeout(450);
const info = await page.evaluate(() => {
  const st = document.querySelector('.structure-dojo-scroll-stage').getBoundingClientRect();
  const out = {stage:[st.x,st.y,st.width,st.height]};
  for (const sel of ['.structure-dojo-split-art.is-v-left','.structure-dojo-split-art.is-v-right','.structure-dojo-split-art.is-h-top','.structure-dojo-split-art.is-h-bottom','.structure-dojo-mid-paper']) {
    const el = document.querySelector(sel); if (!el) continue;
    const cs = getComputedStyle(el);
    out[sel] = {left: el.offsetLeft, top: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, nat:[el.naturalWidth, el.naturalHeight], fit: cs.objectFit, halfT: getComputedStyle(el.parentElement).transform};
  }
  return out;
});
console.log(ch, JSON.stringify(info));
}
await browser.close();
