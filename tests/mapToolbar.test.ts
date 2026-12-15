import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { test, section, summary } from './harness.ts';
import { MapToolbar } from '../src/shell/MapToolbar.tsx';
import { utilityBackScreen } from '../src/shell/mapNavigation.ts';
import { createGuardedLongPress, type TimerApi } from '../src/adult/longPress.ts';
import { canEditSettings, canSeeTier } from '../src/shell/localSession.ts';

const src = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
const noop = () => {};
section('地圖功能列');
test('真實 SSR 三個按鈕，各有 v2 face 和指定繁中名稱', () => {
  const html = renderToStaticMarkup(createElement(MapToolbar, { onShop: noop, onSeals: noop, onAdult: noop }));
  assert.equal((html.match(/<button/g) ?? []).length, 3);
  assert.equal((html.match(/<img/g) ?? []).length, 3);
  for (const text of ['商店', '圖鑑', '家長專區']) assert.ok(html.includes(text));
  assert.match(html, /aria-label="地圖功能列"/);
  assert.equal((html.match(/width="64" height="64"/g) ?? []).length, 3);
  assert.equal((html.match(/aria-hidden="true"/g) ?? []).length >= 3, true);
  assert.match(html, /按住空白鍵或 Enter 三秒/);
  assert.doesNotMatch(html, /instant/);
});
test('只有 admin 即開；一般入口使用既有 AdultGate 而非直呼 onAdult', () => {
  const code = src('shell/MapToolbar.tsx');
  assert.match(code, /AdultGate instant=\{admin\} onOpen=\{onAdult\}/);
  assert.doesNotMatch(code, /onClick=\{onAdult\}/);
  const html = renderToStaticMarkup(createElement(MapToolbar, { onShop: noop, onSeals: noop, onAdult: noop, admin: true }));
  assert.match(html, /adult-gate instant/);
  assert.match(html, /家長專區（管理員）/);
});
test('功能入口接既有 shop/seals/AdultHub；不繞身分保護', () => {
  const app = src('App.tsx');
  assert.match(app, /onShop=\{\(\) => goMapUtility\('shop'\)\}/);
  assert.match(app, /onSeals=\{\(\) => goMapUtility\('seals'\)\}/);
  assert.match(app, /onAdult=\{openAdult\} admin=\{admin\}/);
  assert.match(app, /AdultHub role=\{session.adultRole\} loginRole=\{session.loginRole\}/);
  assert.match(app, /onAdultRoleChosen=\{onAdultRoleChosen\}/);
  assert.equal(canSeeTier('parent'), false);
  assert.equal(canEditSettings('teacher'), false);
  assert.equal(canEditSettings('ot'), true);
});
test('移除 profile 的三個重複入口，保留選關／書寫練習／今日小任務', () => {
  const profile = src('shell/ProfileHub.tsx');
  assert.doesNotMatch(profile, /nav-shop|nav-seals|nav-adult|onNavigate\('(?:shop|seals|adult)'\)|onOpenSeals=/);
  assert.match(profile, /onNavigate\('levels'\)/);
  assert.match(profile, /onNavigate\('practice'\)/);
  assert.match(profile, /<DailyQuestsPanel \/>/);
});
test('bar 在 pan 以外，獨立保留高度；觸控44px／focus／不換行', () => {
  const map = src('WorldMap.tsx');
  const css = src('index.css');
  assert.match(map, /window.innerHeight - 88/);
  assert.match(map, /<\/div>\s*\{toolbar\}\s*<\/div>/);
  assert.match(css, /\.map-toolbar[\s\S]*?flex-wrap: nowrap/);
  assert.match(css, /\.map-toolbar > button,[\s\S]*?min-height: 44px/);
  assert.match(css, /\.map-toolbar > button:focus-visible/);
  // 768/1024 CSS px: row max540, 3 evenly-sized controls + 2x8 gap + 8 padding.
  for (const vw of [320, 768, 1024]) {
    const row = Math.min(540, vw - 24);
    const perButton = (row - 8 - 16) / 3;
    assert.ok(perButton >= 44);
  }
});
section('來源返回與 map pan');
test('地圖／profile 來源各自返回原層，不更改原有關卡返回', () => {
  assert.equal(utilityBackScreen('map'), 'map');
  assert.equal(utilityBackScreen('profile'), 'profile');
  const app = src('App.tsx');
  assert.match(app, /setUtilityOrigin\('map'\)/);
  assert.match(app, /setUtilityOrigin\('profile'\)/);
  assert.match(app, /setScreen\(utilityBackScreen\(utilityOrigin\)\)/);
  assert.match(app, /SealAlbumPage onBack=\{goUtilityBack\}/);
  assert.match(app, /playMode === 'shop' \? goUtilityBack : goProfile/);
  assert.match(app, /LevelSelect save=\{save\} onBack=\{goProfile\}/);
  assert.match(app, /battle-overlay-back" onClick=\{goProfile\}/);
});
test('pan 存 App 記憶體，離開再返回不重置；功能導航不寫存檔', () => {
  const app = src('App.tsx');
  assert.match(app, /\[mapPan, setMapPan\] = useState\(0\)/);
  assert.match(app, /pan=\{mapPan\} setPan=\{setMapPan\}/);
  const navigation = app.slice(app.indexOf('const goMapUtility'), app.indexOf('/** 由 Profile'));
  assert.doesNotMatch(navigation, /patchSave|writeSave|moveTo|setSave|setMapPan/);
});
section('沿用長按三秒閘：鍵盤與指標都不可短按開啟');
function setup() {
  let now = 0, seq = 0, opens = 0;
  const tasks = new Map<number, { at: number; fn: () => void }>();
  const timers: TimerApi = { set(fn, ms) { const id = ++seq; tasks.set(id, { at: now + ms, fn }); return id; }, clear(id) { tasks.delete(id as number); } };
  const gate = createGuardedLongPress(() => opens++, timers);
  const advance = (ms: number) => { now += ms; for (const [id, task] of tasks) if (task.at <= now) { tasks.delete(id); task.fn(); } };
  return { gate, advance, opened: () => opens };
}
const key = { pointerId: -1, x: 0, y: 0, width: 1, height: 1, pointerType: 'mouse', isPrimary: true };
test('鍵盤短按取消，重新按滿3000ms才開一次', () => {
  const { gate, advance, opened } = setup();
  gate.buttonDown(key); advance(2999); assert.equal(opened(), 0);
  gate.anyPointerUp(-1); gate.buttonEnd(); advance(3000); assert.equal(opened(), 0);
  gate.buttonDown(key); advance(3000); assert.equal(opened(), 1);
  advance(10000); assert.equal(opened(), 1);
});
test('鍵盤長按遇第二個pointer或blur重置仍取消', () => {
  const { gate, advance, opened } = setup();
  gate.buttonDown(key); advance(1000);
  gate.anyPointerDown({ pointerId: 1, x: 0, y: 0, pointerType: 'touch', isPrimary: true });
  advance(5000); assert.equal(opened(), 0);
  gate.anyPointerUp(1); gate.anyPointerUp(-1);
  gate.buttonDown(key); advance(1000); gate.anyPointerUp(-1); gate.reset(); advance(5000);
  assert.equal(opened(), 0);
  const component = src('adult/AdultGate.tsx');
  assert.match(component, /if \(e.repeat\) return/);
  assert.match(component, /onKeyUp=/);
  assert.match(component, /onBlur=/);
  assert.match(component, /gate.anyPointerUp\(-1\); gate.reset\(\)/);
});
summary();
