// 玩前提示（preplay-posture-tip.md）：顯示時機、今日不再顯示、大人強制、文案鎖定
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, section, summary } from './harness.ts';
import { memoryStore } from '../src/saveData.ts';
import {
  PREPLAY_TIP_FORCE_ALWAYS_KEY,
  PREPLAY_TIP_HIDE_UNTIL_KEY,
  PREPLAY_TIP_POINTS,
  PREPLAY_TIP_SHORT,
  clearPreplayTipHideUntil,
  getPreplayTipForceAlways,
  getPreplayTipHideUntil,
  hkTodayYmd,
  isPreplayTipHiddenByDate,
  isPreplayTipMode,
  setPreplayTipForceAlways,
  setPreplayTipHideUntilToday,
  shouldShowPreplayTip,
} from '../src/preplayTip.ts';
import { ART_FILES, tipArtKey } from '../src/gameAssets.ts';
import { hkEndOfDay, hkStartOfDay } from '../src/adult/recordsView.ts';

const here = dirname(fileURLToPath(import.meta.url));
const src = (f: string) => readFileSync(join(here, '..', 'src', f), 'utf8');

section('OT 文案鎖定（唔好自行改寫）');
test('短標同四條完整提示跟規格一字不差', () => {
  assert.equal(PREPLAY_TIP_SHORT, '坐姿端正｜三指執筆｜手腕靠桌｜保持距離');
  assert.equal(PREPLAY_TIP_POINTS.length, 4);
  assert.equal(PREPLAY_TIP_POINTS[0].short, '坐姿端正');
  assert.equal(PREPLAY_TIP_POINTS[0].body, '坐姿端正：背部輕靠椅背，雙腳平放地面。');
  assert.equal(PREPLAY_TIP_POINTS[1].short, '三指執筆');
  assert.equal(PREPLAY_TIP_POINTS[1].body, '三指執筆：以拇指、食指、中指輕握筆桿（三點握），避免整隻手緊握。');
  assert.equal(PREPLAY_TIP_POINTS[2].short, '手腕靠桌');
  assert.equal(PREPLAY_TIP_POINTS[2].body, '手腕靠桌：手腕輕放桌面，避免懸空書寫。');
  assert.equal(PREPLAY_TIP_POINTS[3].short, '保持距離');
  assert.equal(PREPLAY_TIP_POINTS[3].body, '保持距離：眼睛與螢幕／紙張約保持一隻前臂的距離，頭部勿過度前傾。');
});
test('PreplayPostureTip 畫面用 OT 常數，唔硬改寫', () => {
  const s = src('PreplayPostureTip.tsx');
  assert.match(s, /PREPLAY_TIP_SHORT/);
  assert.match(s, /PREPLAY_TIP_POINTS/);
  assert.match(s, /明白了/);
  assert.match(s, /今日不再顯示/);
  assert.doesNotMatch(s, /近端穩定/);
  assert.doesNotMatch(s, /紅交叉|red.?x/i);
});

section('顯示／隱藏邏輯（本機日期 Asia/Hong_Kong）');
test('預設：未隱藏 → 應該顯示', () => {
  const store = memoryStore();
  assert.equal(shouldShowPreplayTip(store, new Date('2026-10-20T04:00:00.000Z')), true);
});
test('今日不再顯示：記到 YYYY-MM-DD，當日 23:59 HK 前隱藏', () => {
  const store = memoryStore();
  const midday = new Date('2026-10-20T04:00:00.000Z'); // 香港 12:00
  assert.equal(setPreplayTipHideUntilToday(store, midday), true);
  assert.equal(getPreplayTipHideUntil(store), '2026-10-20');
  assert.equal(hkTodayYmd(midday), '2026-10-20');
  assert.equal(isPreplayTipHiddenByDate('2026-10-20', midday), true);
  assert.equal(shouldShowPreplayTip(store, midday), false);
  // 當日最後一刻仍隱藏
  const almostEnd = new Date(hkEndOfDay('2026-10-20').getTime());
  assert.equal(shouldShowPreplayTip(store, almostEnd), false);
  // 翌日 00:00 HK 恢復
  const nextDay = hkStartOfDay('2026-10-21');
  assert.equal(shouldShowPreplayTip(store, nextDay), true);
});
test('跨日 23:59→00:00：hideUntil 當日完結後恢復', () => {
  const store = memoryStore();
  store.setItem(PREPLAY_TIP_HIDE_UNTIL_KEY, '2026-10-20');
  assert.equal(shouldShowPreplayTip(store, new Date('2026-10-20T15:59:59.999Z')), false); // 23:59:59.999 HK
  assert.equal(shouldShowPreplayTip(store, new Date('2026-10-20T16:00:00.000Z')), true); // 00:00 next HK
});
test('明白了：唔寫 hideUntil，下次仍顯示', () => {
  const store = memoryStore();
  // 模擬只 dismiss，唔 call setHide
  assert.equal(getPreplayTipHideUntil(store), null);
  assert.equal(shouldShowPreplayTip(store), true);
});
test('壞／空 hideUntil 唔會隱藏', () => {
  const store = memoryStore();
  store.setItem(PREPLAY_TIP_HIDE_UNTIL_KEY, 'nope');
  assert.equal(shouldShowPreplayTip(store), true);
  clearPreplayTipHideUntil(store);
  assert.equal(getPreplayTipHideUntil(store), null);
});

section('大人強制每次都顯示');
test('force always show → 忽略今日隱藏', () => {
  const store = memoryStore();
  setPreplayTipHideUntilToday(store, new Date('2026-10-20T04:00:00.000Z'));
  assert.equal(shouldShowPreplayTip(store, new Date('2026-10-20T04:00:00.000Z')), false);
  assert.equal(setPreplayTipForceAlways(true, store), true);
  assert.equal(getPreplayTipForceAlways(store), true);
  assert.equal(store.getItem(PREPLAY_TIP_FORCE_ALWAYS_KEY), '1');
  assert.equal(shouldShowPreplayTip(store, new Date('2026-10-20T04:00:00.000Z')), true);
  setPreplayTipForceAlways(false, store);
  assert.equal(shouldShowPreplayTip(store, new Date('2026-10-20T04:00:00.000Z')), false);
});
test('AdultSettings 有強制每次顯示開關', () => {
  const s = src('adult/AdultSettings.tsx');
  assert.match(s, /getPreplayTipForceAlways/);
  assert.match(s, /setPreplayTipForceAlways/);
  assert.match(s, /每次進入?練習／地下城都顯示/);
});

section('入口：練習／地下城彈；商店／換層唔彈');
test('isPreplayTipMode 只認 practice／battle', () => {
  assert.equal(isPreplayTipMode('practice'), true);
  assert.equal(isPreplayTipMode('battle'), true);
  assert.equal(isPreplayTipMode('shop'), false);
  assert.equal(isPreplayTipMode('records'), false);
});
test('App 由主 nav goMode 入練習／戰鬥先考慮 tip；商店關 tip', () => {
  const app = src('App.tsx');
  assert.match(app, /PreplayPostureTip/);
  assert.match(app, /shouldShowPreplayTip/);
  assert.match(app, /setPreplayTipHideUntilToday/);
  // P1：Profile 樞紐 goFromHub／選關 enterBattleFromLevel 取代舊 goMode
  assert.match(app, /goFromHub|enterBattleFromLevel/);
  assert.match(app, /isPreplayTipMode\(/);
  assert.match(app, /setTipOpen\(false\)/);
  assert.match(app, /tipOpen && !adultOpen && isPreplayTipMode\(playMode\)/);
});
test('BattleMode 換層／前進唔 import／叫 preplay tip', () => {
  const battle = src('BattleScreen.tsx');
  assert.doesNotMatch(battle, /preplayTip|PreplayPostureTip|shouldShowPreplayTip/);
  // 換層仍喺 BattleMode 內（goTo / moveTo），唔經 App goMode
  assert.match(battle, /goTo|moveTo|onSaveChange/);
});
test('Shop／Adult／結果畫面唔掛 tip 元件', () => {
  assert.doesNotMatch(src('Shop.tsx'), /PreplayPostureTip|shouldShowPreplayTip/);
  assert.doesNotMatch(src('adult/Records.tsx'), /PreplayPostureTip/);
  assert.doesNotMatch(src('EvolutionOverlay.tsx'), /PreplayPostureTip/);
});
test('PracticeMode 本身唔自行彈 tip（交俾 App 主 nav）', () => {
  assert.doesNotMatch(src('PracticeMode.tsx'), /PreplayPostureTip|shouldShowPreplayTip/);
});

section('UI 約束（細路友善）');
test('掣文案同大掣樣式：明白了 / 今日不再顯示；CSS min-height ≥64', () => {
  const tip = src('PreplayPostureTip.tsx');
  assert.match(tip, /明白了/);
  assert.match(tip, /今日不再顯示/);
  assert.match(tip, /preplay-tip-btn primary/);
  assert.match(tip, /preplay-tip-btn secondary/);
  const css = src('index.css');
  assert.match(css, /\.preplay-tip-btn[\s\S]*?min-height:\s*64px/);
});
test('狀態 key 名跟規格', () => {
  assert.equal(PREPLAY_TIP_HIDE_UNTIL_KEY, 'preplayTipHideUntil');
  const tipMod = src('preplayTip.ts');
  assert.match(tipMod, /preplayTipHideUntil/);
  assert.match(tipMod, /preplayTipForceAlwaysShow/);
});


section('美術資產');
test('tip 圖 key 齊，final 檔喺 public（art:final）', () => {
  const ids = ['posture-sit', 'grip-tripod', 'grip-fist', 'label-sit', 'label-grip', 'label-wrist', 'label-head', 'labels'];
  for (const id of ids) {
    const k = tipArtKey(id);
    assert.ok(ART_FILES[k], k);
    const file = ART_FILES[k].file;
    assert.ok(existsSync(join(here, '..', 'public', 'game-art', 'final', file)), file);
  }
});
test('坐姿／三指執筆用真實照片（public/photos），唔用卡通主圖', () => {
  const sit = ART_FILES[tipArtKey('posture-sit')];
  const grip = ART_FILES[tipArtKey('grip-tripod')];
  assert.deepEqual(sit.publicFiles, ['photos/sitting.webp', 'photos/sitting.jpg']);
  assert.deepEqual(grip.publicFiles, ['photos/grip.webp', 'photos/grip.jpg']);
  for (const f of ['sitting.webp', 'sitting.jpg', 'grip.webp', 'grip.jpg']) {
    assert.ok(existsSync(join(here, '..', 'public', 'photos', f)), f);
  }
});
test('PreplayPostureTip 用 tip 圖／照片、唔再用 emoji placeholder 做主圖區；主圖唔掛卡通 fist', () => {
  const s = src('PreplayPostureTip.tsx');
  assert.match(s, /tipArtKey|artSources/);
  assert.match(s, /posture-sit/);
  assert.match(s, /grip-tripod/);
  assert.match(s, /preplay-tip-photo|TipPhoto/);
  assert.doesNotMatch(s, /grip-fist/);
  assert.doesNotMatch(s, /preplay-tip-art-placeholder/);
  assert.doesNotMatch(s, /tip-posture-sit\.png|tip-grip-tripod\.png/);
});

section('窄屏：modal 掣固定可見（sticky footer）');
test('PreplayPostureTip：內容包 preplay-tip-body，掣在 preplay-tip-actions', () => {
  const s = src('PreplayPostureTip.tsx');
  assert.match(s, /preplay-tip-body/);
  assert.match(s, /preplay-tip-actions/);
  // body 在 actions 之前；actions 含兩掣
  const body = s.indexOf('preplay-tip-body');
  const actions = s.indexOf('preplay-tip-actions');
  assert.ok(body >= 0 && actions > body, 'body 應在 actions 之前');
  assert.match(s, /明白了/);
  assert.match(s, /今日不再顯示/);
});
test('CSS：card flex 欄、body 可捲、actions 不縮', () => {
  const css = readFileSync(join(here, '..', 'src', 'index.css'), 'utf8');
  assert.match(css, /\.preplay-tip-card\s*\{[\s\S]*?flex-direction:\s*column/);
  assert.match(css, /\.preplay-tip-card\s*\{[\s\S]*?overflow:\s*hidden/);
  assert.match(css, /\.preplay-tip-body\s*\{[\s\S]*?overflow-y:\s*auto/);
  assert.match(css, /\.preplay-tip-actions\s*\{[\s\S]*?flex:\s*0\s+0\s+auto/);
});

await summary();
