import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, section, summary } from './harness.ts';
import {
  ARROW_LEFT,
  ARROW_RIGHT,
  ARROW_SIZE,
  ART_BASE,
  BACKGROUND_SRC,
  DRAW_ORDER_BACK_TO_FRONT,
  DRAG_CLICK_SLOP,
  FRAME_COUNT,
  FRAME_DURATION_MS,
  HIT_ORDER_FRONT_TO_BACK,
  ISLANDS,
  ISLAND_BY_ID,
  MAP_UI,
  MAX_PAN,
  VIEWPORT_HEIGHT,
  VIEWPORT_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  applyPointerPan,
  applyWheelDeltaX,
  clampPan,
  cssToWorld,
  fitHeightViewport,
  hitIsland,
  isClickNotDrag,
  pointerDeltaToWorld,
  shouldCaptureWheel,
  showLeftArrow,
  showRightArrow,
} from '../src/worldMap.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel: string) => readFileSync(join(root, 'src', rel), 'utf8');
const artDir = join(root, 'public', 'game-art', 'final', 'world-map-v6b');
const manifest = JSON.parse(readFileSync(join(artDir, 'manifest.json'), 'utf8')) as {
  world: { width: number; height: number };
  viewport: { width: number; height: number };
  max_pan: number;
  draw_order_back_to_front: string[];
  animation: { frame_count: number; frame_duration_ms: number };
  islands: Array<{
    id: string;
    display_name_zh: string;
    x: number;
    y: number;
    width: number;
    height: number;
    right: number;
    bottom: number;
  }>;
  direction_hints: {
    display_size_px: number;
    placement: { left: { x: number; y: number }; right: { x: number; y: number } };
    visibility: { left: string; right: string };
  };
};

section('世界地圖常數對齊已批准 manifest');
test('世界／視窗／平移／動畫數字與 manifest 一致', () => {
  assert.equal(WORLD_WIDTH, manifest.world.width);
  assert.equal(WORLD_HEIGHT, manifest.world.height);
  assert.equal(VIEWPORT_WIDTH, manifest.viewport.width);
  assert.equal(VIEWPORT_HEIGHT, manifest.viewport.height);
  assert.equal(MAX_PAN, manifest.max_pan);
  assert.equal(MAX_PAN, WORLD_WIDTH - VIEWPORT_WIDTH);
  assert.equal(FRAME_COUNT, manifest.animation.frame_count);
  assert.equal(FRAME_DURATION_MS, manifest.animation.frame_duration_ms);
  assert.equal(ARROW_SIZE, manifest.direction_hints.display_size_px);
  assert.equal(ARROW_LEFT.x, manifest.direction_hints.placement.left.x);
  assert.equal(ARROW_LEFT.y, manifest.direction_hints.placement.left.y);
  assert.equal(ARROW_RIGHT.x, manifest.direction_hints.placement.right.x);
  assert.equal(ARROW_RIGHT.y, manifest.direction_hints.placement.right.y);
});

test('六島座標、名稱與繪製順序與 manifest 一致；結構島不用舊名', () => {
  assert.equal(ISLANDS.length, 6);
  const expectedOrder = manifest.draw_order_back_to_front.filter((id) => id !== 'background');
  assert.deepEqual([...DRAW_ORDER_BACK_TO_FRONT], expectedOrder);
  assert.deepEqual([...HIT_ORDER_FRONT_TO_BACK], [...expectedOrder].reverse());
  for (const raw of manifest.islands) {
    const island = ISLAND_BY_ID[raw.id as keyof typeof ISLAND_BY_ID];
    assert.ok(island, raw.id);
    assert.equal(island.displayNameZh, raw.display_name_zh);
    assert.equal(island.x, raw.x);
    assert.equal(island.y, raw.y);
    assert.equal(island.width, raw.width);
    assert.equal(island.height, raw.height);
    assert.equal(island.right, raw.right);
    assert.equal(island.bottom, raw.bottom);
    assert.equal(island.enterable, raw.id === 'adventure' || raw.id === 'structure');
  }
  assert.equal(ISLAND_BY_ID.structure.displayNameZh, '結構島');
  assert.notEqual(ISLAND_BY_ID.structure.displayNameZh, '武士島');
});

test('已複製素材與 SHA256SUMS 相符（仍圖、橫向 sheet、背景、箭嘴）', () => {
  const sums = new Map<string, string>();
  for (const line of readFileSync(join(artDir, 'SHA256SUMS'), 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const hash = line.slice(0, 64);
    const name = line.slice(66).trim();
    sums.set(name, hash);
  }
  const required = [
    'background/sea-sky-panorama-v6b.png',
    'ui/map-pan-arrow-left@2x.png',
    'ui/map-pan-arrow-right@2x.png',
    ...manifest.islands.flatMap((i) => [
      `islands/${i.id}/${i.id}-island.png`,
      `islands/${i.id}/${i.id}-island-sheet.png`,
    ]),
  ];
  for (const rel of required) {
    const file = join(artDir, rel);
    assert.equal(existsSync(file), true, rel);
    const hex = createHash('sha256').update(readFileSync(file)).digest('hex');
    assert.equal(hex, sums.get(rel), rel);
  }
  assert.match(BACKGROUND_SRC, new RegExp(`${ART_BASE}/background/sea-sky-panorama-v6b.png`));
});

section('平移、命中與適配規則');
test('clampPan 限制 0..556；非有限值回 0', () => {
  assert.equal(clampPan(-10), 0);
  assert.equal(clampPan(0), 0);
  assert.equal(clampPan(278), 278);
  assert.equal(clampPan(556), 556);
  assert.equal(clampPan(900), 556);
  assert.equal(clampPan(Number.NaN), 0);
});

test('向右拖曳減少 pan；轉換公式 worldDx = cssDx / cssWidth * 1280', () => {
  assert.equal(pointerDeltaToWorld(128, 1280), 128);
  assert.equal(pointerDeltaToWorld(80, 640), 160);
  assert.equal(applyPointerPan(100, 128, 1280), 0); // 向右拖 128px → pan 100-128 → 0
  assert.equal(applyPointerPan(0, 50, 1280), 0);
  assert.equal(applyPointerPan(0, -556, 1280), 556);
  assert.equal(applyPointerPan(400, -200, 1280), 556);
});

test('水平 wheel 用 deltaX 增加 pan；垂直意向不截取', () => {
  assert.equal(shouldCaptureWheel(40, 0), true);
  assert.equal(shouldCaptureWheel(40, 20), true);
  assert.equal(shouldCaptureWheel(10, 40), false);
  assert.equal(shouldCaptureWheel(0, 40), false);
  assert.equal(shouldCaptureWheel(0, 0), false);
  assert.equal(applyWheelDeltaX(0, 128, 1280, 0), 128);
  assert.equal(applyWheelDeltaX(500, 128, 1280, 0), 556);
});

test('css 座標轉世界座標隨 pan 平移；天空與島共用同一 pan', () => {
  const home = cssToWorld(0, 0, 0, 1280, 720);
  assert.deepEqual(home, { x: 0, y: 0 });
  const panned = cssToWorld(0, 0, 556, 1280, 720);
  assert.deepEqual(panned, { x: 556, y: 0 });
  const mid = cssToWorld(640, 360, 278, 1280, 720);
  assert.equal(mid.x, 278 + 640);
  assert.equal(mid.y, 360);
});

test('箭嘴只作提示：pan=0 隱藏左、pan=556 隱藏右', () => {
  assert.equal(showLeftArrow(0), false);
  assert.equal(showRightArrow(0), true);
  assert.equal(showLeftArrow(278), true);
  assert.equal(showRightArrow(278), true);
  assert.equal(showLeftArrow(556), true);
  assert.equal(showRightArrow(556), false);
});

test('重疊區命中最上層（識字島在未知島之前）；只冒險島可進入', () => {
  const overlap = hitIsland(1000, 260);
  assert.equal(overlap?.id, 'literacy');
  const adventure = hitIsland(431 + 10, 299 + 10);
  assert.equal(adventure?.id, 'adventure');
  assert.equal(adventure?.enterable, true);
  const structure = hitIsland(1320 + 20, 90 + 20);
  assert.equal(structure?.id, 'structure');
  assert.equal(structure?.enterable, true);
  const radical = hitIsland(1320 + 20, 390 + 20);
  assert.equal(radical?.id, 'radical');
  const sea = hitIsland(50, 600);
  assert.equal(sea, null);
  const practice = hitIsland(6, 148);
  assert.equal(practice?.id, 'practice');
  assert.equal(practice?.enterable, false);
});

test('拖曳位移超過門檻不當作點選', () => {
  assert.equal(isClickNotDrag(0, 0), true);
  assert.equal(isClickNotDrag(DRAG_CLICK_SLOP, 0), true);
  assert.equal(isClickNotDrag(DRAG_CLICK_SLOP + 0.01, 0), false);
  assert.equal(isClickNotDrag(6, 8), true); // 10
  assert.equal(isClickNotDrag(8, 8), false);
});

test('海區高度填滿：768直向與1024橫向等比，動態視窗不裁上下', () => {
  for (const [width, height] of [[768, 1024], [1024, 768]]) {
    const fit = fitHeightViewport(width, height - 88);
    assert.equal(fit.height, height - 88);
    assert.ok(Math.abs(fit.width - width) < 1e-9);
    assert.equal(fit.scale, (height - 88) / 720);
    assert.ok(Math.abs(fit.visibleWorldWidth * fit.scale - width) < 1e-9);
    assert.equal(fit.maxPan, 1836 - fit.visibleWorldWidth);
  }
});

section('導航整合（原始碼規則）');
test('選完精靈／已有 starter 進入地圖；冒險島／結構島可進入', () => {
  const app = src('App.tsx');
  assert.match(app, /type AppScreen = 'login' \| 'map' \| 'profile' \| 'levels' \| 'practice' \| 'battle' \| 'shop' \| 'seals' \| 'structure'/);
  assert.match(app, /setScreen\('map'\)/);
  assert.match(app, /WorldMap/);
  assert.match(app, /onEnterIsland/);
  assert.match(app, /id === 'adventure'/);
  assert.match(app, /id === 'structure'/);
  assert.match(app, /setScreen\('structure'\)/);
  assert.match(app, /onBackToMap=\{goMap\}/);
  // 既有返回層級仍回個人頁
  assert.match(app, /SealAlbumPage onBack=\{goUtilityBack\}/);
  assert.match(app, /LevelSelect save=\{save\} onBack=\{goProfile\}/);
  assert.match(app, /aria-label="返回個人頁"/);
  assert.match(app, /'返回地圖' : '返回個人頁'/);
  const profile = src('shell/ProfileHub.tsx');
  assert.match(profile, /返回地圖/);
  assert.match(profile, /onBackToMap/);
  assert.match(profile, /onNavigate\('levels'\)/);
  assert.match(profile, /onNavigate\('practice'\)/);
});

test('地圖箭嘴可點平滑平移；無鍵盤跳位；減動效用仍圖', () => {
  const map = src('WorldMap.tsx');
  const css = src('index.css');
  // 用戶新規格：右／左箭可點平滑平移（仍可拖曳）
  assert.match(map, /world-map-arrow-btn/);
  assert.match(map, /animatePanTo|panTowardStructure/);
  assert.doesNotMatch(map, /tabIndex|onKeyDown|onKeyUp|Home|slider/i);
  assert.match(map, /aria-hidden="true"/);
  assert.match(map, /prefers-reduced-motion: reduce/);
  assert.match(map, /island\.stillSrc/);
  assert.match(css, /world-map-arrow/);
  assert.doesNotMatch(map, /武士島|筆畫島/);
  assert.doesNotMatch(css, /武士島|筆畫島/);
  assert.match(map, /MAP_UI\.preparing|準備中/);
});

test('兒童可見地圖文案為正式書面中文，不含口語粒子與舊島名', () => {
  const ban = /咗|嘅|唔|嚟|嘢|喇|武士島|筆畫島/;
  for (const s of Object.values(MAP_UI)) assert.doesNotMatch(s, ban, s);
  for (const island of ISLANDS) assert.doesNotMatch(island.displayNameZh, ban, island.displayNameZh);
  assert.equal(MAP_UI.preparing, '準備中');
  assert.equal(MAP_UI.backToMap, '返回地圖');
  assert.equal(MAP_UI.enterAdventure, '進入冒險島');
});

test('地圖畫面唔引入評分／存檔／戰鬥設定', () => {
  const map = src('WorldMap.tsx');
  const logic = src('worldMap.ts');
  for (const s of [map, logic]) {
    assert.doesNotMatch(s, /childSettings|otChecks|adult\//);
    assert.doesNotMatch(s, /scoring|DAMAGE|clearedLevels|coins|chooseStarter/);
  }
  // 頂層小朋友畫面約束：WorldMap 不得出現難度字眼
  const top = readdirSync(join(root, 'src')).filter((f) => f === 'WorldMap.tsx');
  assert.equal(top.length, 1);
  assert.doesNotMatch(map, /難度|困難|普通|difficulty|DIFFICULT/i);
});

summary();
