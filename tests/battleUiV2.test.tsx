import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { BattleDemoCard, BattleLayerArt, BattleStatusCard } from '../src/BattleUi';
import { BATTLE_FRAME, BATTLE_UI_ART, fitBattleWritingPanel } from '../src/battleUiLayout';
import { HandwritingBoard } from '../src/HandwritingBoard';
import { BattleMode } from '../src/BattleMode';
import { chooseStarter, defaultSave, stageName } from '../src/progression';
import { monsterHeartCounts } from '../src/monsterHearts';
import { test, section, summary } from './harness';
const read=(p:string)=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');
const hash=(s:string|Buffer)=>createHash('sha256').update(s).digest('hex');
const fixture=JSON.parse(read('tests/fixtures/battleUiV2Assets.json'));
const battle=read('src/BattleScreen.tsx'), board=read('src/HandwritingBoard.tsx'), css=read('src/index.css');
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const segment=(s:string,a:string,b:string)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const config={visualCuesEnabled:false,themeContrast:'standard' as const};
section('Approved separate art and proportional writing geometry');
test('18 runtime PNGs match verified original hashes/native dimensions, not previews/rejected art',()=>{
  let count=0;
  for(const [name,meta] of Object.entries(fixture)){
    if(name==='_guards')continue;
    const m=meta as {sha256:string;size:number[]};
    const data=readFileSync(new URL(`../public${BATTLE_UI_ART}${name}`,import.meta.url));
    assert.equal(hash(data),m.sha256);assert.equal(data.readUInt32BE(16),m.size[0]);assert.equal(data.readUInt32BE(20),m.size[1]);
    assert.equal(data[25],6,'PNG must have alpha');count++;
  }
  assert.equal(count,18);
  for(const code of [read('src/BattleUi.tsx'),read('src/battleUiLayout.ts')])assert.doesNotMatch(code,/writing-frame-only-v1|battle-ui-reusable-v1|preview-right|labels.*\.png|@4x|@3x/);
});
test('native frame is fitted uniformly inside landscape/portrait containers, never hard-stretched',()=>{
  for(const [w,h] of [[512,768],[500,720],[768,607],[640,720],[390,490],[220,200]]){
    const f=fitBattleWritingPanel(w,h);near(f.width/f.height,BATTLE_FRAME.width/BATTLE_FRAME.height);
    assert.ok(f.width<=w+1e-6&&f.height<=h+1e-6);assert.ok(f.maxGrid<=f.gridSlot);
    assert.equal(f.maxGrid,Math.floor(828*f.scale));
  }
  assert.equal(fitBattleWritingPanel(0,0).scale,0);
});
test('both hand slots keep the square and card within the frame without overlap',()=>{
  const f=fitBattleWritingPanel(512,768);
  for(const [gridX,cardX] of [[f.gridRightX,f.cardLeftX],[f.gridLeftX,f.cardRightX]]){
    assert.ok(gridX>=0&&gridX+f.gridSlot<=f.width);assert.ok(f.gridY>=0&&f.gridY+f.gridSlot<=f.height);
    assert.ok(cardX>=0&&cardX+f.cardSlotWidth<=f.width);
    assert.ok(cardX+f.cardSlotWidth<=gridX||gridX+f.gridSlot<=cardX);
    // Source-alpha QC: right slot (1802,305,828,828) and left (1502,305,828,828) have ZERO frame pixels.
    assert.ok(gridX/f.scale+BATTLE_FRAME.x>=1498);
  }
  assert.ok(f.cardWidth<=f.cardSlotWidth);near(f.cardWidth/f.cardHeight,731/936);
});
test('standalone source layers keep viewBoxes/alpha margins; grid is not a flattened mockup',()=>{
  const frame=renderToStaticMarkup(<BattleLayerArt layer="frame" />),grid=renderToStaticMarkup(<BattleLayerArt layer="grid" grid />);
  assert.match(frame,/viewBox="1387 116 1342 1403"/);assert.match(frame,/preserveAspectRatio="xMidYMid meet"/);
  // Grid layer uses clipped <img> (remount-safe on 下一層); frame keeps SVG viewBox crop.
  assert.match(grid,/grid-layer.png/);assert.match(grid,/battle-layer-grid/);
  assert.doesNotMatch(grid,/viewBox=/);
});
section('Runtime target/name/real heart states');
test('hero 3/5 slots and actual filled/empty counts remain dynamic',()=>{
  for(const max of [3,5])for(const filled of [0,1,max]){
    const h=renderToStaticMarkup(<BattleStatusCard kind="hero" name="背面英雄" max={max} filled={filled}/>);
    assert.equal((h.match(/data-filled="true"/g)||[]).length,filled);
    assert.equal((h.match(/data-filled="false"/g)||[]).length,max-filled);
    assert.ok(h.includes(`生命 ${filled} / ${max}`));assert.ok(h.includes('hero-blank.png'));
  }
});
test('foe uses existing HP conversion including 4-heart boss; long real name and crown are not baked',()=>{
  for(const [hp,maxHp] of [[60,60],[45,90],[90,180],[0,180]]){
    const counts=monsterHeartCounts(hp,maxHp),name='遠古森林墨影巨蟲首領之王';
    const h=renderToStaticMarkup(<BattleStatusCard kind="monster" name={name} max={counts.max} filled={counts.filled} boss />);
    assert.equal((h.match(/data-filled="true"/g)||[]).length,counts.filled);
    assert.equal((h.match(/data-filled="false"/g)||[]).length,counts.max-counts.filled);
    assert.ok(h.includes(name));assert.match(h,/battle-nameplate-crown/);assert.match(h,/foe-blank.png/);
    assert.doesNotMatch(h,/hero-full|boss-solid|藍泡泡/);
  }
});
test('each target updates real card heading/glyph and accessible name, not a baked 十',()=>{
  for(const target of ['十','山','水','日']){
    const h=renderToStaticMarkup(<BattleDemoCard target={target} size={64}/>);
    assert.ok(h.includes(`要抄寫的字：${target}`));assert.ok(h.includes('請照此字書寫：'));assert.match(h,/card-blank.png/);
    assert.doesNotMatch(h,/src="[^"]*十[^"]*\.png|render-only|reference[^"]*\.png/);
  }
});
test('all selected s1 heroes retain actual identity, dynamic names and their static back render in full battle markup',()=>{
  for(const id of ['otter','bird','bunny'] as const){
    const save=chooseStarter(defaultSave(),id),before=JSON.stringify(save);
    const h=renderToStaticMarkup(<BattleMode otConfig={config} boardSize={320} save={save} onSaveChange={()=>assert.fail('SSR must not mutate save')} hideLevelPicker layout="landscape" />);
    assert.ok(h.includes('battle-ui-v2'));assert.ok(h.includes(`data-hero-id="${id}"`));assert.ok(h.includes('data-hero-facing="back"'));
    assert.ok(h.includes(stageName(id,1)));assert.ok(h.includes('再寫一次'));assert.ok(h.includes('攻擊'));
    assert.match(h,/battle-status-hero/);assert.match(h,/battle-status-monster/);assert.equal(JSON.stringify(save),before);
  }
});
section('Live canvas/control safety and unchanged battle logic');
test('actual CSS-pixel canvas dimensions stay square and grid is decoration below the real input',()=>{
  for(const size of [228,308,315,358]){
    const h=renderToStaticMarkup(<HandwritingBoard mode="combat" combatGridArt gridType="mi" otConfig={config} targetChar="山" size={size}/>);
    assert.ok(h.includes(`width:${size}px;height:${size}px`));assert.ok(h.indexOf('grid-layer.png')<h.indexOf('board-ink'));
    assert.match(h,/board-layer board-ink/);assert.doesNotMatch(h,/transform:/);
  }
  assert.match(board,/x: e\.clientX - rect\.left, y: e\.clientY - rect\.top/);
  assert.match(battle,/boardSize: padSize, mode: 'battle'/);assert.match(battle,/sizePx: padSize/);assert.match(battle,/size=\{padSize\}/);
});
test('practice and high-contrast use original canvas grid; combat art has no guide/tracing',()=>{
  for(const props of [{mode:'practice' as const,otConfig:config},{mode:'combat' as const,otConfig:{...config,themeContrast:'high-contrast' as const}}]){
    const h=renderToStaticMarkup(<HandwritingBoard {...props} combatGridArt targetChar="山" size={200}/>);
    assert.doesNotMatch(h,/grid-layer.png/);
  }
  assert.match(board,/combatGridArt && !isPractice && !highContrast/);
  assert.match(board,/if \(!useCombatGridArt\) ctx.fillRect/);
  // P0: mi lines always stroked (even with combatGridArt) so remount never shows solid white.
  assert.match(board,/if \(gridType !== 'blank'\)/);
  assert.doesNotMatch(board,/if \(!useCombatGridArt && gridType !== 'blank'\)/);
  assert.match(board,/ctx.strokeRect\(rim \/ 2/);assert.match(battle,/showTracingGuide=\{false\}/);assert.match(battle,/showStrokeOrderDemo=\{false\}/);
});
test('clear/attack handlers and busy protection still bind the original actions; original v1d normal/pressed art only',()=>{
  assert.ok(battle.includes('onClick={() => { boardRef.current?.clear(); setFeedback(null); }} disabled={writingLocked}'));
  assert.ok(battle.includes('onClick={attack} disabled={writingLocked}'));assert.ok(battle.includes("board-lock ${writingLocked ? 'locked' : ''}"));
  for(const name of ['rewrite','rewrite-pressed','attack','attack-pressed','back','back-pressed'])assert.ok(css.includes(`v1d-${name}.png`));
  assert.ok(battle.includes('v1d-hand-${handedness}.png'));
  for(const hand of ['left','right'])assert.ok(battle.includes(`saveWriteHandedness('${hand}')`));
  assert.match(battle,/handedness === 'left' \? writingFit.gridLeftX : writingFit.gridRightX/);
  assert.match(css,/\.battle-ui-v2 \.write-juice-fx \{ display: none;/);
});
test('attack/judging/damage/save/progression handler and victory/failure actions are byte-identical to baseline',()=>{
  assert.equal(hash(segment(battle,'  const attack = async () => {','  const reducedMotion =')),fixture._guards.attack_sha256);
  assert.equal(hash(segment(battle,'          {heartsFailed && phase === \'DRAWING\' ? (','          ) : (\n            <>')),fixture._guards.victory_sha256);
});
test('old HUD boxes remain hidden layout-only so new decoration cannot move actor feet',()=>{
  assert.match(battle,/player-hearts-overhead battle-layout-placeholder.*aria-hidden="true"/);
  assert.match(battle,/<BattleNameplate kind="hero" text=\{heroStageLabel\} layoutOnly/);
  assert.match(battle,/aria-hidden="true" className=\{`monster-hud battle-layout-placeholder/);
  assert.match(css,/\.battle-ui-v2 \.battle-layout-placeholder \{ visibility: hidden;/);
  assert.match(css,/\.battle-status-overlay \{\s*position: absolute;/);
});
summary();
