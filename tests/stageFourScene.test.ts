import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STAGE_FOUR_ART,
  STAGE_FOUR_NATIVE,
  STAGE_FOUR_PLANTS,
  STAGE_FOUR_STAGE_IDX,
  fitStageFourActorSize,
  isStageFourScene,
  stageFourBackground,
  stageFourProjection,
} from '../src/stageFourScene';
import { isStageThreeScene } from '../src/stageThreeScene';
import { test, section, summary } from './harness';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.001, `${a} !=${b} `);

section('L4 岩石峽谷背景／企點');

test('合體字／地圖岩石峽谷（6）橫向啟用；唔搶 L3 古堡（5）／L1／L2／直向', () => {
  assert.equal(STAGE_FOUR_STAGE_IDX, 6);
  assert.equal(isStageFourScene(6, 'landscape', 1024, 768), true);
  for (const i of [0, 1, 2, 3, 4, 5, 7, 8]) assert.equal(isStageFourScene(i, 'landscape', 1024, 768), false, ` idx${i} `);
  assert.equal(isStageFourScene(6, 'portrait', 768, 1024), false);
  assert.equal(isStageFourScene(6, 'landscape', 768, 1024), false);
  // L3 仍然只係 5
  assert.equal(isStageThreeScene(5, 'landscape', 1024, 768), true);
  assert.equal(isStageThreeScene(6, 'landscape', 1024, 768), false);
});

test('背景路徑指向 stage4-rock-canyon native png；資產存在；bg-l4.png 保留', () => {
  const src = stageFourBackground(true, 'bg:6');
  assert.equal(src, `${STAGE_FOUR_ART}bg-rock-canyon.png`);
  assert.equal(STAGE_FOUR_ART, '/game-art/final/stage4-rock-canyon/');
  assert.equal(stageFourBackground(false, 'bg:6'), 'bg:6');
  const file = join(root, 'public', src!.replace(/^\//, ''));
  assert.ok(existsSync(file), file);
  assert.ok(existsSync(join(root, 'public/game-art/final/bg-l4.png')));
  assert.ok(existsSync(join(root, 'public/game-art/final/stage3-haunted-castle/bg-haunted-castle.png')));
  assert.equal(STAGE_FOUR_NATIVE.width, 2752);
  assert.equal(STAGE_FOUR_NATIVE.height, 1536);
});

test('企點鎖定 (470,1001)/(1083,527)；角色尺寸跟洞窟進階', () => {
  assert.deepEqual(STAGE_FOUR_PLANTS.hero, { x: 470, y: 1001 });
  assert.deepEqual(STAGE_FOUR_PLANTS.monster, { x: 1083, y: 527 });
});

test('1024×768 cover：兩企點落左半場', () => {
  const p = stageFourProjection(1024, 768);
  assert.ok(p.fits);
  near(p.scale, 0.5);
  near(p.hero.x, -176 + 470 * 0.5);
  near(p.hero.y, 0 + 1001 * 0.5);
  near(p.monster.x, -176 + 1083 * 0.5);
  assert.ok(p.monster.x < 512);
});

test('fitStageFourActorSize 唔因左緣夾細洞窟進階高度', () => {
  const p = stageFourProjection(1024, 768);
  const size = fitStageFourActorSize(160, p.hero, { x: 0.5, y: 0.9 }, 1024);
  assert.equal(size, 160);
});

test('BattleScreen 接 L4 背景鏈同 landing；L1／L2／L3 鏈保留', () => {
  const battle = readFileSync(join(root, 'src/BattleScreen.tsx'), 'utf8');
  assert.match(battle, /stageFourBackground\(fourthScene\.enabled, stageThreeBackground\(thirdScene\.enabled, stageOneBackground\(firstScene\.enabled, stageTwoBackground\(secondScene\.enabled, originalBgSrc\)\)\)\)/);
  assert.match(battle, /useStageFourLanding/);
  assert.match(battle, /fourthScene\.enabled \? fourthScene\.positions : thirdScene\.enabled \? thirdScene\.positions : baseActorLanding/);
  assert.match(battle, /stage-four-landscape/);
});

summary();
