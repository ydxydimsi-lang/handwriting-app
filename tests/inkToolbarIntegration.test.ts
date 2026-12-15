import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test, section, summary } from './harness.ts';
import { isInkSwampScene, inkSwampBackground, inkSwampPlatformPoints, landingOffset, INK_SWAMP_SRC } from '../src/inkSwampScene.ts';
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.001, `${a} != ${b}`);
const src = (p: string) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
section('第五關墨沼獨立路由及腳位');
test('只第5關橫向採新底；第4關及其他區／直向保留原有背景', () => {
  for (let i=0;i<9;i++) {
    const enabled = isInkSwampScene(i, 'landscape', 1024, 768);
    assert.equal(enabled, i===4);
    const original=`original-bg-${i}`;
    assert.equal(inkSwampBackground(enabled, original), i===4 ? INK_SWAMP_SRC : original);
  }
  assert.equal(isInkSwampScene(4, 'portrait', 768, 1024), false);
  assert.equal(isInkSwampScene(4, 'landscape', 768, 1024), false);
  const assets=src('gameAssets.ts');
  assert.match(assets, /entry\(`bg-l\$\{art\}.png`/); // 原共用路由保持，不覆寫bg-l2
});
test('1024×768 cover下真正兩台映射與獨立局部偏移一致', () => {
  const p=inkSwampPlatformPoints(1024,768);
  near(p.hero.x,80);near(p.hero.y,487.272727);near(p.monster.x,349.090909);near(p.monster.y,265.454545);
  const section={left:12,top:5},field={left:40,top:65},actor={left:70,top:100};
  const sprite={left:74,top:125,width:148,height:148};const proxy={x:.53,y:.93};
  const css=landingOffset(p.hero,section,field,actor,sprite,proxy);
  near(field.left+css.left+(sprite.left-actor.left)+148*proxy.x,section.left+p.hero.x);
  near(field.top+css.top+(sprite.top-actor.top)+148*proxy.y,section.top+p.hero.y);
});
test('直向主角台確實被cover裁出，不默默接入直向／改圖救場', () => {
  const p=inkSwampPlatformPoints(768,1024);
  assert.ok(p.hero.x<0);
  assert.equal(inkSwampBackground(isInkSwampScene(4,'portrait',768,1024),'/old/bg-l2.png'),'/old/bg-l2.png');
});
test('hook只作局部位置並追蹤render remount；不改評分、尺寸或sprite', () => {
  const battle=src('BattleScreen.tsx'),hook=src('useInkSwampLanding.ts');
  assert.ok(battle.includes('inkSwampBackground(inkScene, artSources(bgArtKey(stageIdx))[0])'));
  assert.match(battle,/style=\{actorLanding\?\.hero\}/);assert.match(battle,/style=\{actorLanding\?\.monster\}/);
  assert.match(battle,/landingRenderKey = hitKey|renderKey: hitKey|renderKey: landingRenderKey/);assert.match(hook,/ResizeObserver\(update\)/);
  assert.doesNotMatch(hook,/DAMAGE|onSaveChange|setSave|scale\(|mirror|backgroundImage/);
});
test('墨沼採共用原圖byte-for-byte，未銳化／放大改檔', () => {
  const p=new URL('../public/game-art/final/user-backgrounds/ink-swamp-battle-user-v1.jpg',import.meta.url);
  assert.equal(createHash('sha256').update(readFileSync(p)).digest('hex'),'41ee7c3cc44be99d3d19b900996fb45b9d588fdd37669ee8a8a90ff10910a2d3');
});
section('三掣v2素材與88px功能列');
test('只用三張384工作稿normal，64CSS，標籤仍真文字', () => {
  const toolbar=src('shell/MapToolbar.tsx'),css=src('index.css');
  assert.match(toolbar,/map-toolbar-buttons-v2\/native\/btn-\$\{id\}.png/);
  assert.match(toolbar,/width=\{64\} height=\{64\}/);
  assert.doesNotMatch(toolbar,/v1|@32|filter:|opacity:/);
  assert.match(css,/\.map-toolbar \{[^}]*height: 88px;/);
  assert.match(css,/\.map-toolbar \.map-toolbar-face[^}]*width: 64px; height: 64px/);
  const manifest=JSON.parse(readFileSync(new URL('../public/game-art/final/map-toolbar-buttons-v2/manifest.json',import.meta.url),'utf8'));
  for (const id of ['shop','bestiary','parent']) {
    const m=manifest.buttons[id].master_384;
    const file=new URL(`../public/game-art/final/map-toolbar-buttons-v2/${m.file}`,import.meta.url);
    assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),m.sha256);
  }
  assert.match(toolbar,/onClick=\{onShop\}/);assert.match(toolbar,/onClick=\{onSeals\}/);
  assert.match(toolbar,/AdultGate instant=\{admin\} onOpen=\{onAdult\}/);
});
summary();
