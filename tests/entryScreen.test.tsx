import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ENTRY_TITLE,
  ENTRY_WELCOME,
  LOGIN_ART,
  LOGIN_SHA256,
  PARENT_CARD_DISPLAY,
  PARENT_CARD_INK,
  SPLASH_ART,
  SPLASH_HOLD_MS,
  SPLASH_SHA256,
  STUDENT_CARD_DISPLAY,
  STUDENT_CARD_INK,
  entryHitStyle,
  fitEntryStage,
} from '../src/shell/entryScreen';
import { EntryFlow } from '../src/shell/EntryFlow';
import { LoginScreen } from '../src/shell/LoginScreen';
import { defaultSession, enterParentSession, enterSession, sessionIsAdmin } from '../src/shell/localSession';
import { memoryStore } from '../src/saveData';
import { test, section, summary } from './harness';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const hash = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

section('開場與登入藝術／點擊區');
test('複製進 app 的開場與登入複合圖與鎖定 hash 一致，且不在 final/', () => {
  for (const [rel, expected] of [
    [SPLASH_ART, SPLASH_SHA256],
    [LOGIN_ART, LOGIN_SHA256],
  ] as const) {
    const data = readFileSync(new URL(`../public${rel}`, import.meta.url));
    assert.equal(hash(data), expected);
    assert.equal(data.readUInt32BE(16), 1280);
    assert.equal(data.readUInt32BE(20), 720);
    assert.match(rel, /\/game-art\/work\/entry-screen-v1f\//);
    assert.doesNotMatch(rel, /\/game-art\/final\//);
  }
});
test('學生／家長 display 與 ink 對齊鎖定座標，標籤在卡下', () => {
  assert.deepEqual(STUDENT_CARD_DISPLAY, { x: 314, y: 336, width: 263, height: 268 });
  assert.deepEqual(PARENT_CARD_DISPLAY, { x: 698, y: 336, width: 267, height: 268 });
  assert.equal(STUDENT_CARD_DISPLAY.x + 1, STUDENT_CARD_INK.x);
  assert.equal(STUDENT_CARD_DISPLAY.y + 1, STUDENT_CARD_INK.y);
  assert.equal(STUDENT_CARD_DISPLAY.x + STUDENT_CARD_DISPLAY.width - 1, STUDENT_CARD_INK.x2);
  assert.equal(STUDENT_CARD_DISPLAY.y + STUDENT_CARD_DISPLAY.height - 1, STUDENT_CARD_INK.y2);
  assert.equal(PARENT_CARD_INK.x, 699);
  assert.equal(PARENT_CARD_INK.y, 337);
  assert.equal(PARENT_CARD_INK.x2, 964);
  assert.equal(PARENT_CARD_INK.y2, 603);
  assert.ok(610 > STUDENT_CARD_DISPLAY.y + STUDENT_CARD_DISPLAY.height - 1);
});
test('768 直向與 1024 橫向等比 contain，不拉伸 1280×720，點擊區跟 scale', () => {
  const portrait = fitEntryStage(768, 1024);
  near(portrait.scale, 768 / 1280);
  near(portrait.width, 768);
  near(portrait.height, 432);
  const landscape = fitEntryStage(1024, 768);
  near(landscape.scale, 1024 / 1280);
  near(landscape.width, 1024);
  near(landscape.height, 576);
  const style = entryHitStyle(STUDENT_CARD_DISPLAY);
  assert.equal(style.left, 314);
  assert.equal(style.width, 263);
  // After parent transform scale, visual hit width is 263*scale
  near(style.width * portrait.scale, 263 * (768 / 1280));
  near(style.width * landscape.scale, 263 * 0.8);
});

section('開場進登入、學生／家長路徑與畫面限制');
test('開場只有鎖定圖與標題無障礙名稱，沒有額外可見文案或管理員入口', () => {
  const html = renderToStaticMarkup(
    <EntryFlow initial={defaultSession(memoryStore())} showSplash onSplashDone={() => {}} onEnter={() => assert.fail('splash must not enter')} />,
  );
  assert.ok(html.includes(SPLASH_ART));
  assert.ok(html.includes(`aria-label="${ENTRY_TITLE}"`));
  assert.doesNotMatch(html, />點一下|點擊繼續|按任意鍵|開始冒險</);
  assert.doesNotMatch(html, /管理員|admin|試玩|暱稱/);
  assert.ok(!html.includes(LOGIN_ART));
});
test('登入畫面只見學生／家長，使用鎖定點擊區，不含管理員或暱稱欄', () => {
  const session = defaultSession(memoryStore());
  const html = renderToStaticMarkup(<LoginScreen initial={session} onEnter={() => {}} scale={1} />);
  assert.ok(html.includes(LOGIN_ART));
  assert.ok(html.includes(`aria-label="學生"`));
  assert.ok(html.includes(`aria-label="家長"`));
  assert.ok(html.includes(ENTRY_WELCOME));
  assert.match(html, new RegExp(`left:${STUDENT_CARD_DISPLAY.x}px`));
  assert.match(html, new RegExp(`top:${STUDENT_CARD_DISPLAY.y}px`));
  assert.match(html, new RegExp(`width:${STUDENT_CARD_DISPLAY.width}px`));
  assert.match(html, new RegExp(`height:${STUDENT_CARD_DISPLAY.height}px`));
  assert.match(html, new RegExp(`left:${PARENT_CARD_DISPLAY.x}px`));
  assert.match(html, new RegExp(`width:${PARENT_CARD_DISPLAY.width}px`));
  assert.doesNotMatch(html, /管理員|LOGIN_ROLES|試玩|暱稱填|placeholder="例如/);
  assert.equal((html.match(/class="entry-hit"/g) || []).length, 2);
});
test('學生進入現有學生 session；未揀伙伴時進地圖並顯示鎖定伙伴彈窗', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'entry-student');
  const s = enterSession({ loginRole: 'student', nickname: '小明' }, store);
  assert.equal(s.loginRole, 'student');
  assert.equal(s.adultRole, null);
  assert.equal(s.entered, true);
  const app = read('src/App.tsx');
  assert.match(app, /EntryFlow/);
  assert.match(app, /showEntrySplash/);
  assert.match(app, /setScreen\('map'\)/);
  assert.match(app, /!save\.starter && <PartnerSelect onChoose=\{onChooseStarter\}/);
  assert.doesNotMatch(app, /StarterSelect/);
  assert.doesNotMatch(read('src/shell/LoginScreen.tsx'), /StarterSelect|PartnerSelect/);
});
test('家長進入現有大人專區視野並由 App 打開 AdultHub，不放寬管理員', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'entry-parent');
  const s = enterParentSession({ nickname: '家長' }, store);
  assert.equal(s.loginRole, 'student');
  assert.equal(s.adultRole, 'parent');
  assert.equal(sessionIsAdmin(s), false);
  const app = read('src/App.tsx');
  assert.match(app, /opts\?\.openAdult/);
  assert.match(app, /setAdultOpen\(true\)/);
  assert.match(app, /screen === 'map'[\s\S]*adultOpen &&[\s\S]*AdultHub/);
  assert.match(app, /onAdult=\{openAdult\}/);
  assert.doesNotMatch(app, /instant=\{true\}/);
  const login = read('src/shell/LoginScreen.tsx');
  assert.match(login, /enterParentSession/);
  assert.match(login, /openAdult: true/);
});
test('隱藏 admin 暱稱捷徑仍在 session，但不在開場或登入畫面', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'entry-admin-hidden');
  const s = enterSession({ loginRole: 'student', nickname: 'admin' }, store);
  assert.equal(s.loginRole, 'admin');
  const splash = renderToStaticMarkup(
    <EntryFlow initial={defaultSession(memoryStore())} showSplash onSplashDone={() => {}} onEnter={() => {}} />,
  );
  const login = renderToStaticMarkup(<LoginScreen initial={defaultSession(memoryStore())} onEnter={() => {}} />);
  for (const html of [splash, login]) {
    assert.doesNotMatch(html, /管理員|nicknameRequestsAdmin|填 admin|選「管理員」/);
  }
  assert.match(read('src/shell/localSession.ts'), /nicknameRequestsAdmin/);
  assert.equal(SPLASH_HOLD_MS, 1800);
});
summary();
