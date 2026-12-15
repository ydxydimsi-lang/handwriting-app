import { chromium } from 'playwright-core';
import fs from 'fs';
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
for (const ch of ['同','國','品']) {
  await page.locator('.structure-dojo-slice-test-panel button', { hasText: ch }).first().click();
  await page.waitForTimeout(300);
  await page.locator('.structure-dojo-slice-test-panel button', { hasText: '切開' }).click();
  await page.waitForTimeout(500);
  const info = await page.evaluate(async () => {
    const r = e => { const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
    const arts = [...document.querySelectorAll('.structure-dojo-split-art')].map(e => ({cls: e.className, box: r(e), nat: [e.naturalWidth, e.naturalHeight], src: e.getAttribute('src')}));
    const imgs = [...document.querySelectorAll('.structure-dojo-glyph-burst img')].map(e => ({cls: e.className, box: r(e), t: getComputedStyle(e).transform}));
    const stage = document.querySelector('.structure-dojo-scroll-split');
    // sample paper alpha along horizontal line through stage center for each art by drawing
    const out = [];
    for (const a of document.querySelectorAll('.structure-dojo-split-art')) {
      const c = document.createElement('canvas'); c.width = a.naturalWidth; c.height = a.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(a, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const y = Math.round(c.height / 2);
      let x0 = -1, x1 = -1;
      for (let x = 0; x < c.width; x++) { if (d[(y*c.width+x)*4+3] > 40) { if (x0 < 0) x0 = x; x1 = x; } }
      let y0=-1,y1=-1; const x=Math.round(c.width/2);
      for (let yy=0; yy<c.height; yy++) { if (d[(yy*c.width+x)*4+3] > 40) { if (y0<0) y0=yy; y1=yy; } }
      out.push({cls: a.className, alphaX: [x0, x1], alphaY: [y0, y1]});
    }
    return { stage: stage ? [stage.className, r(stage)] : null, arts, imgs, out };
  });
  console.log(ch, JSON.stringify(info));
}
await browser.close();
