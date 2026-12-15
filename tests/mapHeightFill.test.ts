import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, section, summary } from './harness.ts';
import { fitHeightViewport, clampPan, applyPointerPan, applyWheelDeltaX, pointerDeltaToWorld,
  cssToWorld, hitIsland, showLeftArrow, showRightArrow, mapArrowPositions, ISLANDS, WORLD_WIDTH,
  WORLD_HEIGHT, ARROW_SIZE, ARROW_INSET, shouldCaptureWheel } from '../src/worldMap.ts';
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
section('高度填滿與全景滑動（本次功能）');
for (const [w, h, expectedWidth, expectedPan] of [
  [768, 1024, 540, 1296],
  [1024, 768, 960, 876],
]) {
  const f = fitHeightViewport(w, h);
  test(`${w}×${h}：海區無上下空隙、島嶼同比例、可見世界及pan正確`, () => {
    near(f.height, h); near(f.width, w); near(f.scale, (h) / WORLD_HEIGHT);
    near(f.visibleWorldWidth, expectedWidth); near(f.maxPan, expectedPan);
    for (const island of ISLANDS) {
      near((island.width * f.scale) / (island.height * f.scale), island.width / island.height);
      assert.ok(island.y >= 0 && island.bottom <= WORLD_HEIGHT);
      assert.ok(island.width <= f.visibleWorldWidth); // 每個島都可滑至完整顯示
    }
  });
  test(`${w}×${h}：拖曳／wheel／點選用同一動態比例；冒險島可點`, () => {
    near(pointerDeltaToWorld(100, w, f.visibleWorldWidth), 100 / f.scale);
    near(applyPointerPan(400, -100, w, f.visibleWorldWidth, f.maxPan), 400 + 100 / f.scale);
    near(applyWheelDeltaX(400, 100, w, 0, f.visibleWorldWidth, f.maxPan), 400 + 100 / f.scale);
    near(applyWheelDeltaX(0, 1, w, 2, f.visibleWorldWidth, f.maxPan), Math.min(f.maxPan, f.visibleWorldWidth));
    const worldX = 667, worldY = 441, pan = 400;
    const p = cssToWorld((worldX - pan) * f.scale, worldY * f.scale, pan, w, f.height, f.visibleWorldWidth, f.maxPan);
    near(p.x, worldX); near(p.y, worldY); assert.equal(hitIsland(p.x, p.y)?.id, 'adventure');
  });
  test(`${w}×${h}：兩端夾限，箭嘴固定可見視窗，右端見完整世界右邊`, () => {
    near(clampPan(-100, f.maxPan), 0); near(clampPan(9999, f.maxPan), f.maxPan);
    near(applyPointerPan(f.maxPan, -100, w, f.visibleWorldWidth, f.maxPan), f.maxPan);
    near(applyWheelDeltaX(0, -100, w, 0, f.visibleWorldWidth, f.maxPan), 0);
    assert.equal(showLeftArrow(0, f.maxPan), false); assert.equal(showRightArrow(0, f.maxPan), true);
    assert.equal(showLeftArrow(f.maxPan, f.maxPan), true); assert.equal(showRightArrow(f.maxPan, f.maxPan), false);
    const arrows = mapArrowPositions(f.visibleWorldWidth);
    near(arrows.left.x, ARROW_INSET); near(arrows.right.x + ARROW_SIZE + ARROW_INSET, f.visibleWorldWidth);
    const end = cssToWorld(w, f.height, f.maxPan, w, f.height, f.visibleWorldWidth, f.maxPan);
    near(end.x, WORLD_WIDTH); near(end.y, WORLD_HEIGHT);
  });
}
test('旋轉時pan夾回新範圍，不重設仍合法位置；超寬寧留左右底色、不裁上下', () => {
  const portrait = fitHeightViewport(768, 1024), landscape = fitHeightViewport(1024, 768);
  near(clampPan(portrait.maxPan, landscape.maxPan), landscape.maxPan);
  near(clampPan(123, landscape.maxPan), 123);
  const wide = fitHeightViewport(3000, 600);
  near(wide.scale, 600 / 720); near(wide.height, 600); near(wide.width, 1836 * wide.scale);
  near(wide.visibleWorldWidth, WORLD_WIDTH); near(wide.maxPan, 0);
  assert.equal(showLeftArrow(0, 0), false); assert.equal(showRightArrow(0, 0), false);
});
test('實際畫面使用新fit／clamp／動態箭嘴，取消pointer不入島；垂直wheel規則不變', () => {
  const code = readFileSync(new URL('../src/WorldMap.tsx', import.meta.url), 'utf8');
  assert.match(code, /fitHeightViewport\(window.innerWidth, Math.max\(1, window.innerHeight\)\)/);
  assert.match(code, /width: fit.visibleWorldWidth/);
  assert.match(code, /setPan\(\(prev\) => clampPan\(prev, fit.maxPan\)\)/);
  assert.match(code, /mapArrowPositions\(fit.visibleWorldWidth\)/);
  assert.match(code, /drag.moved \|\| e.type === 'pointercancel'/);
  assert.match(code, /dragRef.current = null/);
  assert.equal(shouldCaptureWheel(0, 100), false);
  assert.equal(shouldCaptureWheel(100, 0), true);
});
summary();
