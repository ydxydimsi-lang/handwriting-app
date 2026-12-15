import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  FLIGHT_DISPLAY,
  FLIGHT_FRONT_PAD_PX,
  FLIGHT_MIN_TRAVEL_PX,
  FOE_BODY_FRACTION,
  HERO_RELEASE_FRACTION,
  HIT_FX_BOUNDS,
  assertClinicalTiming,
  flightAnchorsFromBoxes,
  flightBodyCornersAtTip,
  flightTipForwardPx,
  isDamagingHitTier,
  pointInBox,
  pointInsideBox,
  shouldPlayHitMarker,
  shouldPlayMotionHitFx,
  tipOffset,
  tipOvershootIfCentered,
} from '../src/hitFxAim';
import { FX_SHEET } from '../src/gameAssets';
import { test, section, summary } from './harness';

const read = (rel: string) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');

function fieldBox(box: { left: number; top: number; width: number; height: number }, field: { left: number; top: number }) {
  return { left: box.left - field.left, top: box.top - field.top, width: box.width, height: box.height };
}

function assertTipArrivesAtImpact(a: NonNullable<ReturnType<typeof flightAnchorsFromBoxes>>) {
  assert.equal(a.dx, a.impactX - a.startX);
  assert.equal(a.dy, a.impactY - a.startY);
  assert.equal(a.startX + a.dx, a.impactX);
  assert.equal(a.startY + a.dy, a.impactY);
  assert.ok(Math.abs(a.angleRad - Math.atan2(a.dy, a.dx)) < 1e-12);
}

function assertBoltStartsInFrontOfHero(
  a: NonNullable<ReturnType<typeof flightAnchorsFromBoxes>>,
  field: { left: number; top: number },
  hero: { left: number; top: number; width: number; height: number },
) {
  const release = pointInBox(hero, HERO_RELEASE_FRACTION.x, HERO_RELEASE_FRACTION.y);
  const releaseX = release.x - field.left;
  const releaseY = release.y - field.top;
  const toStartX = a.startX - releaseX;
  const toStartY = a.startY - releaseY;
  const forward = Math.hypot(toStartX, toStartY);
  assert.ok(forward > 0, 'tip must start in front of the chest/hand release');
  const align = (toStartX * a.dx + toStartY * a.dy) / (forward * Math.hypot(a.dx, a.dy));
  assert.ok(align > 0.999, 'tip start must lie on the flight vector from the release');
  const heroF = fieldBox(hero, field);
  for (const p of flightBodyCornersAtTip(a.startX, a.startY, a.angleRad)) {
    assert.equal(pointInsideBox(heroF, p.x, p.y), false, `bolt corner (${p.x},${p.y}) covers the hero`);
  }
}

section('對準：彈頭路徑與爆發落點');
test('飛行圖彈頭在右端中線；置中路徑會衝過半幅', () => {
  const tip = tipOffset();
  assert.equal(tip.x, 180);
  assert.equal(tip.y, 45);
  assert.equal(tipOvershootIfCentered(), 90);
  assert.equal(FX_SHEET.flightSize.w, FLIGHT_DISPLAY.w);
  assert.equal(FX_SHEET.flightSize.h, FLIGHT_DISPLAY.h);
  assert.equal(HERO_RELEASE_FRACTION.x, 0.72);
  assert.equal(HERO_RELEASE_FRACTION.y, 0.42);
  assert.equal(FLIGHT_FRONT_PAD_PX, 16);
  assert.equal(FLIGHT_MIN_TRAVEL_PX, 48);
});
test('由胸口／手前方向 .monster-art 身體；衝擊點等於彈頭終點，彈身唔遮英雄', () => {
  const field = { left: 10, top: 20, width: 800, height: 400 };
  const hero = { left: 40, top: 120, width: 100, height: 160 };
  const foe = { left: 520, top: 80, width: 200, height: 180 };
  const a = flightAnchorsFromBoxes(field, hero, foe);
  assert.ok(a);
  assert.equal(a.impactX, 520 + 200 * FOE_BODY_FRACTION.x - 10);
  assert.equal(a.impactY, 80 + 180 * FOE_BODY_FRACTION.y - 20);
  assertTipArrivesAtImpact(a);
  assertBoltStartsInFrontOfHero(a, field, hero);
  const release = pointInBox(hero, HERO_RELEASE_FRACTION.x, HERO_RELEASE_FRACTION.y);
  const rx = (a.impactX + field.left) - release.x;
  const ry = (a.impactY + field.top) - release.y;
  const pathLen = Math.hypot(rx, ry);
  const ux = rx / pathLen;
  const uy = ry / pathLen;
  const expectedForward = flightTipForwardPx(hero, release.x, release.y, ux, uy, pathLen);
  assert.ok(expectedForward >= FLIGHT_DISPLAY.w);
  assert.equal(a.startX, release.x + ux * expectedForward - field.left);
  assert.equal(a.startY, release.y + uy * expectedForward - field.top);
  // Trailing end of the 180px body sits at or in front of the release, not behind it through the torso.
  const backX = a.startX - ux * FLIGHT_DISPLAY.w;
  const backY = a.startY - uy * FLIGHT_DISPLAY.w;
  assert.ok((backX - (release.x - field.left)) * ux + (backY - (release.y - field.top)) * uy >= -1e-9);
});
test('對角飛行角度跟隨向量，不是固定向左；彈身同樣唔入英雄盒', () => {
  const field = { left: 0, top: 0, width: 480, height: 320 };
  const hero = { left: 20, top: 40, width: 80, height: 80 };
  const foe = { left: 300, top: 200, width: 80, height: 80 };
  const a = flightAnchorsFromBoxes(field, hero, foe);
  assert.ok(a);
  assert.ok(a.dx > 0 && a.dy > 0);
  assert.ok(a.angleRad > 0 && a.angleRad < Math.PI / 2);
  assertTipArrivesAtImpact(a);
  assertBoltStartsInFrontOfHero(a, field, hero);
});
test('橫向對角（主角左下、怪右上）同左利左右對調，彈頭仍由身前射出', () => {
  const field = { left: 0, top: 0, width: 560, height: 320 };
  const hero = { left: 16, top: 160, width: 132, height: 132 };
  const foe = { left: 360, top: 16, width: 160, height: 140 };
  const a = flightAnchorsFromBoxes(field, hero, foe);
  assert.ok(a);
  assert.ok(a.dx > 0 && a.dy < 0);
  assertTipArrivesAtImpact(a);
  assertBoltStartsInFrontOfHero(a, field, hero);

  const flippedHero = { left: 412, top: 160, width: 132, height: 132 };
  const flippedFoe = { left: 40, top: 16, width: 160, height: 140 };
  const b = flightAnchorsFromBoxes(field, flippedHero, flippedFoe);
  assert.ok(b);
  assert.ok(b.dx < 0);
  assertTipArrivesAtImpact(b);
  assertBoltStartsInFrontOfHero(b, field, flippedHero);
  const release = pointInBox(flippedHero, HERO_RELEASE_FRACTION.x, HERO_RELEASE_FRACTION.y);
  assert.ok(b.startX < release.x - field.left, 'tip starts toward the monster when the hero is on the right');
});
test('短距離會夾住前移，彈頭仍到達身體、唔越過衝擊點', () => {
  const field = { left: 0, top: 0, width: 400, height: 200 };
  const hero = { left: 20, top: 40, width: 80, height: 80 };
  const foe = { left: 130, top: 44, width: 80, height: 80 };
  const a = flightAnchorsFromBoxes(field, hero, foe);
  assert.ok(a);
  assertTipArrivesAtImpact(a);
  const release = pointInBox(hero, HERO_RELEASE_FRACTION.x, HERO_RELEASE_FRACTION.y);
  const pathLen = Math.hypot(a.impactX - (release.x - field.left), a.impactY - (release.y - field.top));
  const traveled = Math.hypot(a.dx, a.dy);
  assert.ok(traveled >= Math.min(FLIGHT_MIN_TRAVEL_PX, pathLen * 0.5) - 1e-9);
  assert.ok(traveled <= pathLen + 1e-9);
  assert.ok(Math.hypot(a.startX - (release.x - field.left), a.startY - (release.y - field.top)) <= pathLen + 1e-9);
});
test('小盒或未量度場地唔生錨點', () => {
  assert.equal(
    flightAnchorsFromBoxes({ left: 0, top: 0, width: 4, height: 4 }, { left: 0, top: 0, width: 10, height: 10 }, { left: 20, top: 0, width: 10, height: 10 }),
    null,
  );
});

section('臨床邊界：只打中傷害、時長與 CSS 對準');
test('飛行 0.42s 同可見 1.2s 上限仍喺 clinical window，並同 FX_SHEET 一致', () => {
  assertClinicalTiming();
  assert.equal(HIT_FX_BOUNDS.flightMs, 420);
  assert.equal(HIT_FX_BOUNDS.hitVisibleMs, 1200);
  assert.equal(HIT_FX_BOUNDS.flashMs, 420);
  assert.ok(HIT_FX_BOUNDS.shakeGoodPx <= HIT_FX_BOUNDS.shakeMaxPx);
  assert.ok(HIT_FX_BOUNDS.shakeOkayPx < HIT_FX_BOUNDS.shakeGoodPx);
  assert.ok(HIT_FX_BOUNDS.shakeGoodMs <= HIT_FX_BOUNDS.shakeMaxMs);
});
test('只喺造成傷害嘅好／一般先有打中 juice；寫錯或 0 傷害唔加', () => {
  assert.equal(isDamagingHitTier('good', 4), true);
  assert.equal(isDamagingHitTier('okay', 2), true);
  assert.equal(isDamagingHitTier('poor', 0), false);
  assert.equal(isDamagingHitTier('good', 0), false);
  const on = { visualFxEnabled: true, reducedMotion: false, tier: 'good' as const, damage: 4 };
  assert.equal(shouldPlayMotionHitFx(on), true);
  assert.equal(shouldPlayMotionHitFx({ ...on, visualFxEnabled: false }), false);
  assert.equal(shouldPlayMotionHitFx({ ...on, reducedMotion: true }), false);
  assert.equal(shouldPlayMotionHitFx({ ...on, tier: 'poor', damage: 0 }), false);
  assert.equal(shouldPlayHitMarker({ visualFxEnabled: true, tier: 'good', damage: 4 }), true);
  assert.equal(shouldPlayHitMarker({ visualFxEnabled: true, tier: 'good', damage: 0 }), false);
  assert.equal(shouldPlayHitMarker({ visualFxEnabled: false, tier: 'good', damage: 4 }), false);
  assert.equal(shouldPlayHitMarker({ visualFxEnabled: true, tier: 'poor', damage: 0 }), false);
});
test('CSS：彈頭錨、拖尾跟方向、爆發用 impact 點、特效裁場內', () => {
  const css = read('src/index.css');
  const fx = read('src/battleFx.tsx');
  const screen = read('src/BattleScreen.tsx');
  const hook = read('src/useBattleState.ts');
  assert.match(css, /transform: translate\(-100%, -50%\) rotate\(var\(--fx-angle\)\)/);
  assert.match(css, /transform-origin:\s*100%\s*50%/);
  assert.match(css, /@keyframes fx-fly \{[\s\S]*?translate\(var\(--fx-dx\), var\(--fx-dy\)\)/);
  const flyAt = css.indexOf('@keyframes fx-fly');
  const flyBlock = css.slice(flyAt, flyAt + 400);

  assert.match(flyBlock, /translate\(var\(--fx-dx\), var\(--fx-dy\)\)/);
  assert.doesNotMatch(flyBlock, /translate\(-50%, -50%\)/);
  assert.doesNotMatch(flyBlock, /scale\(1\.45\)/);
  assert.match(css, /\.arena-fx-clip \{[^}]*overflow:\s*hidden/);
  assert.match(css, /\.fx-impact \{/);
  assert.match(css, /animation: fx-arena-flash \.42s/);
  assert.match(css, /animation: arena-hit-shake-good 0\.45s/);
  assert.match(css, /translate\(-5px, 1px\)/);
  assert.match(css, /translate\(-3\.5px, 1px\)/);
  assert.doesNotMatch(css, /translate\(-7px/);
  assert.match(css, /\.monster\.boss\.hit \{ animation: none; \}/);
  assert.match(fx, /impactX/);
  assert.match(fx, /className="arena-fx-clip"/);
  assert.doesNotMatch(fx, /<span className="boom">/);
  // Damaging hits only: phase machine runs FX for resolveAttack damage > 0 (good/okay tiers)
  assert.match(hook, /if \(out\.damage <= 0\)/);
  assert.match(screen, /phase === 'PROJECTILE_FLY'/);
});
test('白閃單次取代、唔疊；特效關／reduced-motion 無 shake／閃／粒子／拖尾', () => {
  const css = read('src/index.css');
  const fx = read('src/battleFx.tsx');
  const screen = read('src/BattleScreen.tsx');
  assert.match(css, /\.arena-field\.fx-playing::after \{ content: none; \}/);
  assert.match(fx, /motion \? <span className="fx-arena-flash" \/> : null/);
  assert.match(screen, /key=\{`fx\$\{hitKey\}`\}/);
  assert.match(screen, /classList.remove\('arena-hit-shake'\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.fx-arena-flash, \.fx-hit-particles \{ display: none; \}/);
  assert.match(css, /fx-reduced-fade 0\.45s/);
  assert.match(fx, /motion \? <FlightBolt/);
  assert.match(screen, /motion=\{phase === 'PROJECTILE_FLY' \|\| phase === 'MONSTER_HIT'\}/);
  assert.match(fx, /particles = motion \? \(/);
});
test('唔改評分檔、傷害表或寫字格 juice 實作', () => {
  const scoring = read('src/scoring.ts');
  const levels = read('src/levels.ts');
  const juice = read('src/WriteJuice.tsx');
  const rules = read('src/battleRules.ts');
  assert.match(scoring, /SCORING_VERSION/);
  assert.match(scoring, /THRESHOLDS/);
  assert.match(levels, /export const DAMAGE/);
  assert.match(rules, /export const AUTO_CLEAR_DELAY_MS = 1100/);
  assert.doesNotMatch(juice, /arena-hit-shake|FlightBolt|fx-impact/);
});

void summary();
