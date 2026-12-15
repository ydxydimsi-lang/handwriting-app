import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { SpiritAvatar } from '../src/SpiritAvatar';
import { test, section, summary } from './harness';
import { isStageOneScene, stageOneProjection, stageOneBackground, stageOneHeroSize, usesStageOneOtter, usesStageOneSlime, fitStageOneActorSize, STAGE_ONE_ART } from '../src/stageOneScene';
import { landingOffset } from '../src/inkSwampScene';
import proxies from '../src/data/inkSwampFootProxies.json';
import monsterProxies from '../src/data/stageOneFootProxies.json';
const near = (a: number, b: number) => assert.ok(Math.abs(a-b)<.001, `${a} != ${b}`);
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url));
const source = (p: string) => read(`src/${p}`).toString();
section('第一關獨立新背景、原生角色及局部腳錨');
test('泡泡洞窟基礎／進階／組合橫向都用洞穴；其他關唔搶', () => {
  for (let i=0;i<9;i++) {
    const enabled=isStageOneScene(i,'landscape',1024,768);
    assert.equal(enabled, i===0 || i===1 || i===2);
    assert.equal(stageOneBackground(enabled,`bg:${i}`),(i<=2)?`${STAGE_ONE_ART}bg-cave.png`:`bg:${i}`);
  }
});
test('三關主角同一高度，跟洞穴水獺原圖 160，唔好基礎關停喺 132', () => {
  near(stageOneHeroSize(0.5, 0), 160);
  near(stageOneHeroSize(0.5, 1), 160);
  near(stageOneHeroSize(0.5, 3), 160 * 148 / 132);
});
test('768直向明確fallback，沒有把裁台構圖硬套入上下版', () => {
  assert.equal(isStageOneScene(0,'portrait',768,1024),false);
  assert.equal(isStageOneScene(0,'landscape',768,1024),false);
  const scale=1024/1536, center=(768-2752*scale)/2;
  assert.ok(center+248*scale<0); // 原center-cover英雄被裁出
});
test('1024x768保持單一scale=.5，平移保全左半兩角色，腳y1002準確對台', () => {
  const p=stageOneProjection(1024,768);
  assert.ok(p.fits);near(p.scale,.5);near(p.offsetX,-116);near(p.offsetY,0);
  near(p.hero.x,83.75);near(p.hero.y,501);near(p.monster.x,429.25);near(p.monster.y,263.5);
  near(p.offsetX+248*p.scale,8);
  assert.ok(p.offsetX+1193*p.scale<=512-8);
});
test('1280橫向保留原生等比中心構圖；太窄不可宣稱完整', () => {
  const p=stageOneProjection(1280,720);near(p.scale,.46875);near(p.offsetX,-5);assert.ok(p.fits);
  assert.equal(stageOneProjection(1000,990).fits,false);
});
test('第一關初階水獺保留原生尺寸特例；藍泡泡只限floor0', () => {
  for(const id of ['otter','bird','bunny']) for(const stage of [1,2,3])
    assert.equal(usesStageOneOtter(`spirit:${id}:${stage}`),id==='otter'&&stage===1);
  for(let f=0;f<4;f++) assert.equal(usesStageOneSlime(f),f===0);
});
test('水獺303x320、foot288：DOM留白/名稱/生命列偏移不被當成腳', () => {
  const p=stageOneProjection(1024,768), s={left:10,top:20},f={left:25,top:50},a={left:30,top:100};
  const sprite={left:35,top:130,width:151.5,height:160};
  const css=landingOffset(p.hero,s,f,a,sprite,{x:.5,y:288/320});
  near(f.left+css.left+5+75.75,s.left+p.hero.x);
  near(f.top+css.top+30+144,s.top+p.hero.y);
});
test('原有前向／進化proxy的尺寸夾限函數仍不跨畫面或寫區', () => {
  const p=stageOneProjection(1024,768);
  for(const [key,proxy] of Object.entries(proxies)) {
    if(!key.startsWith('spirit:'))continue;
    const size=fitStageOneActorSize(132,p.hero,proxy,1024);
    assert.ok(p.hero.x-size*proxy.x>=7.999);
    assert.ok(p.hero.x+size*(1-proxy.x)<=504.001);
  }
});
test('其他實際怪種/王保留原圖且局部等比收窄不跨寫板', () => {
  const p=stageOneProjection(1024,768);
  for(const [key,proxy] of Object.entries(monsterProxies)) {
    const size=fitStageOneActorSize(key.endsWith(':3')?248:200,p.monster,proxy,1024);
    assert.ok(p.monster.x-size*proxy.x>=7.999);
    assert.ok(p.monster.x+size*(1-proxy.x)<=504.001);
  }
});
test('sceneImage是可選：保留真角色名稱、裝備管線與其他模式原樣', () => {
  const back=renderToStaticMarkup(<SpiritAvatar id="otter" stage={1} size={151.5} sceneImage={{src:`${STAGE_ONE_ART}otter-back-v1i.png`,height:160}} />);
  assert.ok(back.includes('otter-back-v1i.png'));assert.ok(back.includes('height="160"'));
  const bird=renderToStaticMarkup(<SpiritAvatar id="bird" stage={1} size={132} />);
  assert.ok(!bird.includes('otter-back-v1i.png'));
  assert.ok(source('SpiritAvatar.tsx').includes("equipped.head, equipped.face, equipped.neck"));
});
test('只接分層BG/角色，保留live HUD/canvas/再寫/攻擊/清格及墨沼入口', () => {
  const battle=source('BattleScreen.tsx');
  assert.match(battle,/stageOneBackground\(firstScene.enabled, stageTwoBackground\(secondScene.enabled, originalBgSrc\)\)/);
  assert.ok(battle.includes('inkSwampBackground(inkScene, artSources(bgArtKey(stageIdx))[0])'));
  assert.match(battle,/firstScene.enabled \? firstScene.positions : secondScene.enabled \? secondScene.positions : inkLanding/);
  for(const token of ['<HandwritingBoard','<HudHeart','equipped={save.equipped}','<MonsterHurt','<HitFxLayer'])assert.ok(battle.includes(token));
  assert.doesNotMatch(battle,/landscape-complete-v1|layer-ui-hud-native|panel-v1c-composite/);
  assert.match(source('useStageOneLanding.ts'),/ResizeObserver\(update\)/);
});
test('第1關限定去外padding/fill漏邊，保留原木框與米字紅框CSS', () => {
  const css=source('index.css');
  assert.match(css,/\.mode\.battle\.stage-one-battle \{\s*padding: 0;/);
  assert.match(css,/\.stage-one-battle \.dungeon-bottom\.writing-frame::before \{\s*inset: 1.724138% .78125% 1.206897%;/);
  assert.ok(css.includes('--ui-write-panel-frame: url("/game-art/final/ui/write-panel-frame.png")'));
  assert.match(css,/outline-offset: -2px/);
});
test('背景和兩角色獨立native檔sha核對，不使用完成圖', () => {
  const provenance=JSON.parse(read('public/game-art/final/stage1-cave-v4/provenance.json').toString());
  for(const [file,info] of Object.entries(provenance) as [string,{sha256:string}][])
    assert.equal(createHash('sha256').update(read(`public/game-art/final/stage1-cave-v4/${file}`)).digest('hex'),info.sha256);
  assert.equal(provenance['bg-cave.png'].sha256,'cc31881fa00f1b8cdcbb7c953ad2a269e9e490d68fe7985ab3bcf6658c1d30af');
});
summary();
