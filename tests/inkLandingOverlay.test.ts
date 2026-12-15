import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { test, section, summary } from './harness';
import { INK_SWAMP_SURFACES, INK_SWAMP_CONTACTS, inkSwampFootAnchor, inkSwampPlatformPoints, landingOffset, isInkSwampScene } from '../src/inkSwampScene';
import { fitHeightViewport } from '../src/worldMap';
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.00001,`${a} != ${b}`);
const src=(p:string)=>readFileSync(new URL(`../src/${p}`,import.meta.url),'utf8');
section('墨沼真台面 / 解剖腳區與四格穩定');
test('目標是原圖苔台內面350/670與上樁720/365，不再用70%樁前壁',()=>{
  assert.deepEqual(INK_SWAMP_SURFACES,{hero:{x:350,y:670},monster:{x:720,y:365}});
  const p=inkSwampPlatformPoints(1024,768);
  near(p.hero.x,80);near(p.hero.y,487.27272727);near(p.monster.x,349.09090909);near(p.monster.y,265.45454545);
  assert.ok(p.hero.y < .7*768-45);
  for(let stage=0;stage<9;stage++)assert.equal(isInkSwampScene(stage,'landscape',1024,768),stage===4);
});
test('黃雀兩棕腳與黑蟲前掌人工錨，不使用sprite box/nameplate下緣',()=>{
  assert.deepEqual(inkSwampFootAnchor('spirit:bird:1'),{x:70/172,y:168/172});
  assert.deepEqual(inkSwampFootAnchor('monster:1:0'),{x:98/196,y:192/196});
  for(const key of ['spirit:bird:1','monster:1:0'] as const)assert.ok(INK_SWAMP_CONTACTS[key].frameY.every(y=>y===INK_SWAMP_CONTACTS[key].frameY[0]));
  const anchor=inkSwampFootAnchor('spirit:bird:1');
  const css=landingOffset({x:80,y:487.27272727},{left:0,top:0},{left:20,top:55},{left:40,top:160},{left:45,top:195,width:132,height:132},anchor);
  near(20+css.left+5+132*anchor.x,80);near(55+css.top+35+132*anchor.y,487.27272727);
});
test('原始idle四格已固定腳掌：逐像素檢查指定腳區，不反向套用頭部bob或關閉動畫',()=>{
  execFileSync('python3',['-c',`
from PIL import Image
from pathlib import Path
root=Path('public/game-art/final')
for file,n,regions in [('bird-1-idle.png',172,[(40,164,56,168),(84,164,100,168)]),('l2-minion1-idle.png',196,[(92,188,104,192)])]:
 im=Image.open(root/file).convert('RGBA');frame=n+16
 for region in regions:
  images=[im.crop((f*frame+8+region[0],8+region[1],f*frame+8+region[2],8+region[3])) for f in range(4)]
  assert all(a.tobytes()==images[0].tobytes() for a in images),file
  assert all(images[0].getpixel((x,images[0].height-1))[3]>32 for x in range(images[0].width)),file
`],{stdio:'pipe'});
});
section('海圖全高與透明overlay');
test('全高768/1024重算世界闊/pan，沒有再扣88',()=>{
  for(const [w,h,v,p] of [[768,1024,540,1296],[1024,768,960,876]]){
    const f=fitHeightViewport(w,h);near(f.height,h);near(f.visibleWorldWidth,v);near(f.maxPan,p);near(f.scale,h/720);
  }
  const code=src('WorldMap.tsx');assert.doesNotMatch(code,/innerHeight\s*-\s*88/);
  assert.match(code,/fitHeightViewport\(window.innerWidth, Math.max\(1, window.innerHeight\)\)/);
});
test('overlay沒有底板或預留空間；只有真button連label攔pointer，掣間海面可拖',()=>{
  const css=src('index.css'),start=css.indexOf('/* 海圖全高；三掣'),end=css.indexOf('/* 僅第五關新墨沼橫向：',start),block=css.slice(start,end);
  assert.match(block,/\.world-map-screen \{[^}]*padding: 0;/);
  assert.doesNotMatch(css,/padding-bottom:\s*88px/);
  assert.match(block,/\.map-toolbar \{[^}]*background: transparent;[^}]*pointer-events: none;/);
  assert.match(block,/\.map-toolbar > \.adult-gate \{[^}]*pointer-events: auto;/);
  assert.match(block,/bottom: calc\(8px \+ env\(safe-area-inset-bottom, 0px\)\)/);
  assert.match(block,/width: 64px; height: 64px/);assert.match(block,/min-height: 44px/);
  assert.doesNotMatch(block.replace(/\.map-toolbar \.adult-gate-fill \{[^}]*\}/, ''),/background:\s*#[0-9a-f]+/i);
});
test('無改三入口接線／gate、分數／角色身份／尺寸；只更正墨沼hook錨來源',()=>{
  const toolbar=src('shell/MapToolbar.tsx');assert.ok(toolbar.includes('onClick={onShop}'));assert.ok(toolbar.includes('onClick={onSeals}'));assert.ok(toolbar.includes('<AdultGate instant={admin} onOpen={onAdult}'));
  const hook=src('useInkSwampLanding.ts');assert.match(hook,/inkSwampFootAnchor\(heroKey\)/);assert.match(hook,/ResizeObserver\(update\)/);
  assert.doesNotMatch(hook,/setSave|onSaveChange|DAMAGE|style\.width|style\.height/);
});
summary();
