import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STAGE_THREE_ART,
  STAGE_THREE_NATIVE,
  STAGE_THREE_PLANTS,
  STAGE_THREE_STAGE_IDX,
  fitStageThreeActorSize,
  isStageThreeScene,
  stageThreeBackground,
  stageThreeProjection,
} from '../src/stageThreeScene';
import { test, section, summary } from './harness';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.001, `${a} != ${b}`);

section('L3 幽靈古堡背景／企點');

test('獨體字／地圖幽靈古堡（5）橫向啟用；唔搶 L1／L2／直向', () => {
  assert.equal(STAGE_THREE_STAGE_IDX, 5);
  assert.equal(isStageThreeScene(5, 'landscape', 1024, 768), true);
  for (const i of [0, 1, 2, 3, 4, 6]) assert.equal(isStageThreeScene(i, 'landscape', 1024, 768), false, `idx ${i}`);
  assert.equal(isStageThreeScene(5, 'portrait', 768, 1024), false);
  assert.equal(isStageThreeScene(5, 'landscape', 768, 1024), false);
});

test('背景路徑指向 stage3-haunted-castle native png；資產存在；bg-l3.png 保留', () => {
  const src = stageThreeBackground(true, 'bg:5');
  assert.equal(src, `${STAGE_THREE_ART}bg-haunted-castle.png`);
  assert.equal(stageThreeBackground(false, 'bg:5'), 'bg:5');
  const file = join(root, 'public', src!.replace(/^\//, ''));
  assert.ok(existsSync(file), file);
  assert.ok(existsSync(join(root, 'public/game-art/final/bg-l3.png')));
  assert.equal(STAGE_THREE_NATIVE.width, 2752);
  assert.equal(STAGE_THREE_NATIVE.height, 1536);
});

test('企點鎖定 (470,1001)/(1083,527)；角色尺寸跟洞窟進階', () => {
  assert.deepEqual(STAGE_THREE_PLANTS.hero, { x: 470, y: 1001 });
  assert.deepEqual(STAGE_THREE_PLANTS.monster, { x: 1083, y: 527 });
});

test('1024×768 cover：兩企點落左半場', () => {
  const p = stageThreeProjection(1024, 768);
  assert.ok(p.fits);
  near(p.scale, 0.5);
  near(p.hero.x, -176 + 470 * 0.5);
  near(p.hero.y, 0 + 1001 * 0.5);
  near(p.monster.x, -176 + 1083 * 0.5);
  assert.ok(p.monster.x < 512);
});

test('fitStageThreeActorSize 唔因左緣夾細洞窟進階高度', () => {
  const p = stageThreeProjection(1024, 768);
  const size = fitStageThreeActorSize(160, p.hero, { x: 0.5, y: 0.9 }, 1024);
  assert.equal(size, 160);
});

test('BattleScreen 接 L3 背景鏈同 landing；L1／L2 鏈保留', () => {
  const battle = readFileSync(join(root, 'src/BattleScreen.tsx'), 'utf8');
  assert.match(battle, /stageThreeBackground\(thirdScene\.enabled, stageOneBackground\(firstScene\.enabled, stageTwoBackground\(secondScene\.enabled, originalBgSrc\)\)\)/);
  assert.match(battle, /useStageThreeLanding/);
  assert.match(battle, /thirdScene\.enabled \? thirdScene\.positions : baseActorLanding/);
  assert.match(battle, /stage-three-landscape/);
});

test('舊 haunted-landscape 12%／28% 腳位唔再套落新 L3 古堡橫向', () => {
  const css = readFileSync(join(root, 'src/index.css'), 'utf8');
  let checked = 0;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1];
    const body = m[2];
    if (!/haunted-landscape/.test(sel)) continue;
    if (!/(left|bottom|right|top)\s*:/.test(body)) continue;
    for (const part of sel.split(',')) {
      if (/\.arena-spirit|\.monster\b/.test(part)) {
        checked++;
        assert.match(part, /haunted-landscape:not\(\.stage-three-landscape\)/, part.trim());
      }
    }
  }
  assert.equal(checked, 4);
});

summary();
