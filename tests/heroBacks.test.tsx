import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { SpiritAvatar } from '../src/SpiritAvatar';
import { HERO_BACKS_S1, heroBackFor, heroBackForKey, heroBackFootAnchor, battleHeroBackPresentation } from '../src/heroBacks';
import { defaultSave, chooseStarter, setActiveSpirit, displayStage, stageName, DECORATIONS, SPIRITS, type SpiritId } from '../src/progression';
import { memoryStore, loadSave, writeSave } from '../src/saveData';
import { inkSwampPlatformPoints, landingOffset } from '../src/inkSwampScene';
import { stageOneProjection } from '../src/stageOneScene';
import { test, section, summary } from './harness';
const ids:SpiritId[]=['otter','bird','bunny'];
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.00001,`${a} != ${b}`);
const src=(p:string)=>readFileSync(new URL(`../src/${p}`,import.meta.url),'utf8');
section('實際hero / stage只映射對應已認背面');
test('3原生來源hash/尺寸精確，不採@3x或說明sheet',()=>{
  for(const back of Object.values(HERO_BACKS_S1)){
    const data=readFileSync(new URL(`../public${back.src}`,import.meta.url));
    assert.equal(createHash('sha256').update(data).digest('hex'),back.sha256);
    assert.equal(data.readUInt32BE(16),back.width);assert.equal(data.readUInt32BE(20),back.height);
    assert.doesNotMatch(back.src,/@3x|sheet|idle|hurt/);
  }
});
test('全部9個hero-stage槽：僅3個s1有背面，其餘六個不拿s1冒充',()=>{
  for(const id of ids)for(const stage of [1,2,3]){
    const back=heroBackFor(id,stage);assert.equal(back?.id??null,stage===1?id:null);
    assert.equal(heroBackForKey(`spirit:${id}:${stage}`),back);
  }
});
test('無角色/未知角色/未知階段不默認水獺或fallback其他人',()=>{
  assert.equal(heroBackFor(null,1),null);
  for(const key of ['', 'spirit:unknown:1','spirit:bird:0','spirit:bird:4','spirit:bird:01','otter']){
    assert.equal(heroBackForKey(key),null);assert.equal(battleHeroBackPresentation(key,132),null);
  }
});
test('切換已擁有英雄、入/出戰鬥重建呈現、讀存檔保持角色名/技能裝備身份',()=>{
  const samples=ids.map(id=>chooseStarter(defaultSave(),id));
  let save={...samples[0],spirits:Object.assign({},...samples.map(s=>s.spirits))};
  const store=memoryStore();
  for(const id of ['bird','bunny','otter','bird'] as SpiritId[]){
    save=setActiveSpirit(save,id);const before=JSON.stringify(save);
    for(const _entry of [0,1]){
      const stage=displayStage(save,id),key=`spirit:${save.active}:${stage}`;
      assert.equal(battleHeroBackPresentation(key,132)?.id,id);
      assert.equal(stageName(id,stage),SPIRITS[id].names[stage-1]);
    }
    assert.equal(JSON.stringify(save),before);assert.ok(writeSave(save,store));
    const loaded=loadSave(store).save;assert.equal(loaded.active,id);assert.deepEqual(loaded.equipped,save.equipped);
    assert.equal(heroBackFor(loaded.active,displayStage(loaded,id))?.id,id);
    assert.deepEqual(loaded.spirits,save.spirits);
  }
});
test('真render三種s1都只用自己的靜態背面；無正面idle/hurt/flip閃回',()=>{
  for(const id of ids){
    const view=battleHeroBackPresentation(`spirit:${id}:1`,132)!;
    const html=renderToStaticMarkup(<SpiritAvatar id={id} stage={1} size={view.width} sceneImage={view.image} />);
    assert.ok(html.includes(HERO_BACKS_S1[id].src));assert.ok(html.includes(`data-hero-id="${id}"`));
    assert.ok(html.includes('data-hero-stage="1"'));assert.ok(html.includes('data-hero-facing="back"'));
    assert.ok(html.includes(stageName(id,1)));assert.doesNotMatch(html,/sprite-sheet|idle|scaleX|hurt/);
    for(const other of ids.filter(x=>x!==id))assert.ok(!html.includes(HERO_BACKS_S1[other].src));
  }
});
test('s2/s3保持正確原階段/原圖，不換s1背面亦不改名',()=>{
  for(const id of ids)for(const stage of [2,3] as const){
    const html=renderToStaticMarkup(<SpiritAvatar id={id} stage={stage} size={132} />);
    assert.ok(html.includes(`data-hero-id="${id}"`));assert.ok(html.includes(`data-hero-stage="${stage}"`));
    assert.ok(html.includes(stageName(id,stage)));assert.doesNotMatch(html,/hero-backs-s1/);
  }
});
test('裝備仍用同一hero的原有裝備管線；背面不跑正面bob',()=>{
  const hat=DECORATIONS.find(d=>d.slot==='head')!;
  for(const id of ids){
    const view=battleHeroBackPresentation(`spirit:${id}:1`,132)!;
    const html=renderToStaticMarkup(<SpiritAvatar id={id} stage={1} size={view.width} sceneImage={view.image} equipped={{head:hat.id,neck:null,face:null,effect:'normal'}} />);
    assert.ok(html.includes(`deco-${hat.id}`));assert.doesNotMatch(html,/deco-layer[^"]*bob/);
  }
});
section('局部腳錨/大小意圖與缺圖政策');
test('保留第一關水獺303x320映射；其餘以既有高度等比，不拉伸',()=>{
  const first=battleHeroBackPresentation('spirit:otter:1',151.5,160)!;near(first.width,151.5);near(first.height,160);
  for(const id of ids){const view=battleHeroBackPresentation(`spirit:${id}:1`,132)!,back=HERO_BACKS_S1[id];near(view.height,132);near(view.width/view.height,back.width/back.height);}
});
test('3背面以各自實腳錨落第一關/墨沼原台點，原尺寸不跨寫板/畫面',()=>{
  for(const which of ['first','ink'])for(const id of ids){
    const point=which==='first'?stageOneProjection(1024,768).hero:inkSwampPlatformPoints(1024,768).hero;
    const key=`spirit:${id}:1`,view=battleHeroBackPresentation(key,132,which==='first'&&id==='otter'?160:undefined)!,foot=heroBackFootAnchor(key)!;
    const left=point.x-view.width*foot.x;assert.ok(left>=0);assert.ok(left+view.width<=512);
    const section={left:0,top:0},field={left:15,top:42},actor={left:25,top:100};
    const sprite={left:30,top:130,width:view.width,height:view.height};const css=landingOffset(point,section,field,actor,sprite,foot);
    near(field.left+css.left+5+view.width*foot.x,point.x);near(field.top+css.top+30+view.height*foot.y,point.y);
  }
});
test('兩landing hook先取背面實腳錨；怪種/關背景目標/評分不由新映射改動',()=>{
  for(const file of ['useInkSwampLanding.ts','useStageOneLanding.ts'])assert.match(src(file),/heroBackFootAnchor\(heroKey\)/);
  const battle=src('BattleScreen.tsx');assert.match(battle,/sceneImage=\{backHero\?\.image\}/);assert.match(battle,/key=\{heroKey\}/);
  assert.ok(battle.includes('id={save.active} stage={displayStage(save, save.active)}'));
  assert.ok(battle.includes('equipped={save.equipped}'));assert.doesNotMatch(src('heroBacks.ts'),/setSave|onSaveChange|DAMAGE|evolutionStage\(/);
});
test('缺圖失敗分支靜態守衛：只隱藏該圖，不另換角色/正面或新增文案',()=>{
  const code=src('SpiritAvatar.tsx');assert.match(code,/failedSceneSrc === sceneImage.src \? 'hidden'/);
  assert.match(code,/onError=\{\(\) => setFailedSceneSrc\(sceneImage.src\)\}/);
  assert.match(code,/const idle = still \|\| sceneImage \|\| showAttack \? null/);
  assert.doesNotMatch(code,/missing hero|錯誤|找不到|fallback.*otter/);
});
summary();
