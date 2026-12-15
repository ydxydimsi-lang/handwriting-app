import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  STAGE_TWO_ART,
  STAGE_TWO_NATIVE,
  STAGE_TWO_PLANTS,
  STAGE_TWO_MAP_SWAMP_IDX,
  fitStageTwoActorSize,
  isStageTwoScene,
  stageTwoBackground,
  stageTwoProjection,
} from '../src/stageTwoScene';
import { test, section, summary } from './harness';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.001, `${a} != ${b}`);

section('L2 墨水沼澤背景／企點');

test('只有地圖墨水沼澤（4）橫向啟用；泡泡洞窟進階（1）唔用呢張圖', () => {
  assert.equal(STAGE_TWO_MAP_SWAMP_IDX, 4);
  assert.equal(isStageTwoScene(1, 'landscape', 1024, 768), false);
  assert.equal(isStageTwoScene(4, 'landscape', 1024, 768), true);
  assert.equal(isStageTwoScene(0, 'landscape', 1024, 768), false);
  assert.equal(isStageTwoScene(2, 'landscape', 1024, 768), false);
  assert.equal(isStageTwoScene(5, 'landscape', 1024, 768), false);
  assert.equal(isStageTwoScene(4, 'portrait', 768, 1024), false);
  assert.equal(isStageTwoScene(4, 'landscape', 768, 1024), false);
});

test('背景路徑指向 stage2-ink-swamp native png；資產存在', () => {
  const src = stageTwoBackground(true, 'bg:1');
  assert.equal(src, `${STAGE_TWO_ART}bg-ink-swamp.png`);
  assert.equal(stageTwoBackground(false, 'bg:1'), 'bg:1');
  const file = join(root, 'public', src!.replace(/^\//, ''));
  assert.ok(existsSync(file), file);
  assert.equal(STAGE_TWO_NATIVE.width, 2752);
  assert.equal(STAGE_TWO_NATIVE.height, 1536);
});

test('企點鎖定 (470,1001)/(1083,527)；角色尺寸跟洞窟進階', () => {
  assert.deepEqual(STAGE_TWO_PLANTS.hero, { x: 470, y: 1001 });
  assert.deepEqual(STAGE_TWO_PLANTS.monster, { x: 1083, y: 527 });
});

test('1024×768 cover：兩企點落左半場', () => {
  const p = stageTwoProjection(1024, 768);
  assert.ok(p.fits);
  near(p.scale, 0.5);
  near(p.hero.x, -176 + 470 * 0.5);
  near(p.hero.y, 0 + 1001 * 0.5);
  near(p.monster.x, -176 + 1083 * 0.5);
  assert.ok(p.monster.x < 512);
});

test('fitStageTwoActorSize 唔因左緣夾細洞窟進階高度', () => {
  const p = stageTwoProjection(1024, 768);
  const size = fitStageTwoActorSize(160, p.hero, { x: 0.5, y: 0.9 }, 1024);
  assert.equal(size, 160);
});

test('BattleScreen 接 L2 背景鏈同 landing', () => {
  const battle = readFileSync(join(root, 'src/BattleScreen.tsx'), 'utf8');
  assert.match(battle, /stageTwoBackground/);
  assert.match(battle, /useStageTwoLanding/);
  assert.match(battle, /secondScene\.enabled/);
  assert.doesNotMatch(battle, /stage1-cave-v4.*stage2|stage2.*bg-cave/);
});

summary();
