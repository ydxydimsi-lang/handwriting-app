import assert from 'node:assert/strict';
import { test, section, summary } from './harness.ts';
import { memoryStore } from '../src/saveData.ts';
import {
  LOGIN_ROLES,
  ZONE_ADULT_ROLES,
  canEditSettings,
  canSeeTier,
  enterSession,
  isAdmin,
  isReadOnlyAdult,
  loadSession,
  nicknameRequestsAdmin,
  sanitizeSession,
  sessionIsAdmin,
  setAdultZoneRole,
  enterParentSession,
} from '../src/shell/localSession.ts';
import {
  ADMIN_COIN_BALANCE,
  applyAdminPlaytestUnlock,
  topUpAdminCoins,
} from '../src/shell/adminPlaytest.ts';
import { defaultSave } from '../src/progression.ts';
import { emptySummary, summarizeRecords, summaryBlurb } from '../src/adult/performanceSummary.ts';
import { isStageUnlocked, stageMetas, stagePlayMode } from '../src/shell/stageMeta.ts';
import type { StoredRecord } from '../src/records/types.ts';
import { densifyForRender, prefersSharpCorners, strokeToSvgPath, freehandOutline, freehandDoesNotMutate, fillFreehandStroke } from '../src/strokeSmooth.ts';
import { CUSTOM_GUIDES } from '../src/shapes.ts';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

section('P1 localSession');
test('sanitize + enterSession 學生登入無大人角色', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'child-test-1');
  const s = enterSession({ loginRole: 'student', nickname: '小水獺', avatar: '🦦' }, store);
  assert.equal(s.entered, true);
  assert.equal(s.loginRole, 'student');
  assert.equal(s.adultRole, null);
  assert.equal(s.child.nickname, '小水獺');
  assert.match(s.pairingCode, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const again = loadSession(store);
  assert.equal(again.loginRole, 'student');
  assert.equal(again.adultRole, null);
});
test('大人專區揀選寫入 adultRole；權限不變', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'child-zone');
  enterSession({ loginRole: 'student', nickname: '小明' }, store);
  const ot = setAdultZoneRole('ot', store);
  assert.equal(ot.loginRole, 'student');
  assert.equal(ot.adultRole, 'ot');
  assert.equal(canSeeTier('ot'), true);
  assert.equal(canEditSettings('ot'), true);
});
test('角色視野：家長唔睇評級；老師只讀；管理員全權', () => {
  assert.equal(canSeeTier('parent'), false);
  assert.equal(canSeeTier('ot'), true);
  assert.equal(canSeeTier('teacher'), true);
  assert.equal(canSeeTier('admin'), true);
  assert.equal(isReadOnlyAdult('teacher'), true);
  assert.equal(isReadOnlyAdult('ot'), false);
  assert.equal(isReadOnlyAdult('admin'), false);
  assert.equal(canEditSettings('admin'), true);
  assert.equal(isAdmin('admin'), true);
  assert.equal(isAdmin('parent'), false);
  assert.equal(isAdmin(null), false);
});
test('登入角色模型仍是學生＋隱藏管理員；專區三角色不變', () => {
  assert.deepEqual([...LOGIN_ROLES], ['student', 'admin']);
  assert.deepEqual([...ZONE_ADULT_ROLES], ['parent', 'ot', 'teacher']);
  const hubSrc = readFileSync(join(root, 'src/adult/AdultHub.tsx'), 'utf8');
  assert.match(hubSrc, /ZONE_ADULT_ROLES/);
  assert.match(hubSrc, /請選擇身分/);
});
test('家長登入寫入現有家長專區視野，不放寬管理員權限', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'child-parent-entry');
  const s = enterParentSession({ nickname: '監護人' }, store);
  assert.equal(s.entered, true);
  assert.equal(s.loginRole, 'student');
  assert.equal(s.adultRole, 'parent');
  assert.equal(sessionIsAdmin(s), false);
  assert.equal(s.child.nickname, '監護人');
});
test('sanitize 壞資料唔爆；預設學生', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'x');
  const s = sanitizeSession({ entered: 'yes', adultRole: 'hacker', child: null }, store);
  assert.equal(s.entered, false);
  assert.equal(s.loginRole, 'student');
  assert.equal(s.adultRole, null);
  assert.ok(s.child.nickname);
});
test('舊存檔 adultRole=ot → 學生登入＋保留專區視野', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'legacy');
  const s = sanitizeSession(
    { entered: true, adultRole: 'ot', child: { nickname: '舊檔' } },
    store,
  );
  assert.equal(s.loginRole, 'student');
  assert.equal(s.adultRole, 'ot');
  assert.equal(s.entered, true);
});
test('學生唔自選 emoji：省略 avatar 用 DEFAULT_AVATAR', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'child-def');
  const s = enterSession({ loginRole: 'student', nickname: '小明' }, store);
  assert.equal(s.child.avatar, '🦦');
});
test('登入後未揀 starter 在地圖上顯示伙伴彈窗；唔喺登入自動水獺', () => {
  const appSrc = readFileSync(join(root, 'src/App.tsx'), 'utf8');
  assert.match(appSrc, /PartnerSelect/);
  assert.match(appSrc, /chooseStarter/);
  assert.match(appSrc, /!save\.starter && <PartnerSelect/);
  assert.doesNotMatch(appSrc, /StarterSelect/);
  assert.doesNotMatch(appSrc, /ensureDefaultStarter/);
  const loginSrc = readFileSync(join(root, 'src/shell/LoginScreen.tsx'), 'utf8');
  assert.doesNotMatch(loginSrc, /StarterSelect|PartnerSelect/);
  assert.match(loginSrc, /DEFAULT_AVATAR|enterSession/);
  const prog = readFileSync(join(root, 'src/progression.ts'), 'utf8');
  assert.match(prog, /DEFAULT_STARTER:\s*SpiritId\s*=\s*'otter'/);
});

section('P1 選關');
test('九關 meta + MVP 全開 + 訓練重點', () => {
  const m = stageMetas();
  assert.equal(m.length, 9);
  assert.equal(m[0]!.mapName, '泡泡洞窟・基礎');
  assert.equal(m[3]!.mapName, '筆劃學堂');
  assert.equal(m[8]!.mapName, '紫晶王城');
  assert.match(m[0]!.focus, /直線|橫線|圓形/);
  assert.match(m[3]!.focus, /筆劃/);
  assert.match(m[5]!.focus, /獨體/);
  assert.equal(m[0]!.focusTag, '形狀基礎');
  assert.equal(m[3]!.focusTag, '認識筆劃');

test('筆劃學堂（T1s）走練習；其餘走戰鬥', () => {
  assert.equal(stagePlayMode(3), 'practice');
  assert.equal(stagePlayMode(0), 'battle');
  assert.equal(stagePlayMode(4), 'battle');
  assert.equal(stagePlayMode(8), 'battle');
});
  assert.equal(m[8]!.focusTag, '小學字');
  for (let i = 0; i < 9; i++) assert.equal(isStageUnlocked(i, []), true);
  const lvSrc = readFileSync(join(root, 'src/shell/LevelSelect.tsx'), 'utf8');
  assert.match(lvSrc, /level-map-focus/);
  assert.match(lvSrc, /st\.focus/);
  assert.match(lvSrc, /九關/);
});

section('P1 表現摘要');
test('空摘要', () => {
  assert.equal(summarizeRecords([]).totalWrites, 0);
  assert.match(summaryBlurb('parent', emptySummary()), /尚無書寫紀錄/);
});
test('聚合評級同常練字；家長文案中性', () => {
  const mk = (char: string, tier: 'good' | 'okay' | 'poor', mode: 'practice' | 'battle' = 'practice'): StoredRecord =>
    ({
      record: {
        id: `${char}-${tier}-${Math.random()}`,
        schemaVersion: 1,
        childId: 'c',
        deviceId: 'd',
        createdAt: new Date().toISOString(),
        appVersion: '0.1.0',
        scoringVersion: 1,
        char,
        mode,
        levelId: 1,
        itemIdx: 0,
        attemptNo: 1,
        difficulty: 'normal',
        canvas: { sizePx: 300, dpr: 1, grid: 'mi', inkWidthPx: 8 },
        durationMs: 100,
        strokes: [],
        judgement: { tier, adult: { distance: 0, leniency: 1, orderFree: false, diagnostics: {} as never } },
      },
      local: { createdAtMs: Date.now(), syncState: 'local_only', uploadTries: 0 },
    }) as StoredRecord;
  const rows = [mk('日', 'good'), mk('日', 'poor'), mk('月', 'okay'), mk('日', 'good', 'battle')];
  const s = summarizeRecords(rows);
  assert.equal(s.totalWrites, 4);
  assert.equal(s.practiceCount, 3);
  assert.equal(s.battleCount, 1);
  assert.equal(s.tierCounts.good, 2);
  assert.equal(s.topChars[0]!.char, '日');
  assert.equal(s.needsAttention[0]!.char, '日');
  assert.match(summaryBlurb('parent', s), /已完成書寫/);
  assert.doesNotMatch(summaryBlurb('parent', s), /好|一般|再練習/);
  assert.match(summaryBlurb('ot', s), /書寫 4 次/);
});

section('P1 管理員');
test('暱稱 admin 捷徑', () => {
  assert.equal(nicknameRequestsAdmin('admin'), true);
  assert.equal(nicknameRequestsAdmin('Admin'), true);
  assert.equal(nicknameRequestsAdmin('小明'), false);
  const store = memoryStore();
  store.setItem('hw-child-id', 'child-admin');
  const s = enterSession({ loginRole: 'student', nickname: 'admin' }, store);
  assert.equal(s.loginRole, 'admin');
  assert.equal(s.adultRole, 'admin');
  assert.equal(sessionIsAdmin(s), true);
});
test('角色卡管理員寫入', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'child-admin2');
  const s = enterSession({ loginRole: 'admin', nickname: '測試員' }, store);
  assert.equal(s.loginRole, 'admin');
  assert.equal(s.adultRole, 'admin');
  assert.equal(s.child.nickname, '測試員');
});
test('管理員全解鎖＋金幣補回', () => {
  const unlocked = applyAdminPlaytestUnlock(defaultSave());
  assert.equal(unlocked.coins, ADMIN_COIN_BALANCE);
  // 首次管理員仍可揀精靈（唔強制 DEFAULT_STARTER）
  assert.equal(unlocked.starter, null);
  assert.ok(unlocked.spirits.otter && unlocked.spirits.bird && unlocked.spirits.bunny);
  assert.equal(unlocked.spirits.otter!.shownStage, 3);
  assert.ok(unlocked.ownedDecorations.length >= 6);
  assert.ok(unlocked.ownedEffects.length >= 6);
  assert.deepEqual(unlocked.clearedLevels, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const spent = { ...unlocked, coins: 10 };
  assert.equal(topUpAdminCoins(spent).coins, ADMIN_COIN_BALANCE);
});
test('sanitize 接受 admin', () => {
  const store = memoryStore();
  store.setItem('hw-child-id', 'x');
  const s = sanitizeSession({ entered: true, adultRole: 'admin', child: { nickname: 'A' } }, store);
  assert.equal(s.loginRole, 'admin');
  assert.equal(s.adultRole, 'admin');
  assert.equal(s.entered, true);
});

section('形狀／筆畫顯示平滑');
test('稀疏彎筆 densify 後點數增加；評分資料不變', () => {
  const na = [{ x: 0.3, y: 0.15 }, { x: 0.55, y: 0.5 }, { x: 0.8, y: 0.85 }, { x: 0.82, y: 0.7 }];
  const snapshot = JSON.stringify(na);
  assert.ok(na.length <= 6);
  const dense = densifyForRender(na);
  assert.ok(dense.length > na.length * 3);
  assert.equal(JSON.stringify(na), snapshot);
  const path = strokeToSvgPath(na);
  assert.match(path, /^M/);
  assert.ok(path.split('L').length > 5);
});
test('直角幾何形保留尖角偏好', () => {
  const corner = CUSTOM_GUIDES['shape:corner-down']!.strokes[0]!;
  assert.equal(prefersSharpCorners(corner), true);
  const hook = CUSTOM_GUIDES['shape:hook']!.strokes[0]!;
  // hook 為彎筆，不應當幾何尖角主導
  assert.equal(prefersSharpCorners(hook), false);
});
test('TargetGlyph／Board 使用平滑路徑', () => {
  const tg = readFileSync(join(root, 'src/TargetGlyph.tsx'), 'utf8');
  assert.match(tg, /strokeToSvgPath/);
  assert.doesNotMatch(tg, /<polyline/);
  const board = readFileSync(join(root, 'src/HandwritingBoard.tsx'), 'utf8');
  assert.match(board, /densifyForRender/);
  assert.match(board, /fillFreehandStroke/);
  assert.match(board, /perfect-freehand|fillFreehandStroke/);
});

section('Phase1 perfect-freehand（render only）');
test('freehandOutline 唔 mutate 入參；輸出多邊形', () => {
  const pts = [
    { x: 10, y: 10, pressure: 0.4 },
    { x: 20, y: 18, pressure: 0.6 },
    { x: 40, y: 22, pressure: 0.5 },
    { x: 55, y: 40, pressure: 0.3 },
  ];
  assert.equal(freehandDoesNotMutate(pts, { size: 8 }), true);
  const outline = freehandOutline(pts, { size: 8 });
  assert.ok(outline.length >= 8);
  assert.equal(pts.length, 4);
  assert.equal(pts[0]!.x, 10);
});
test('getStrokes 形狀護欄：Board 仍只 map x,y；raw 另存', () => {
  const board = readFileSync(join(root, 'src/HandwritingBoard.tsx'), 'utf8');
  assert.match(board, /getStrokes:\s*\(\)\s*=>\s*strokesRef\.current\.map\(\s*\(s\)\s*=>\s*s\.map\(\(\{ x, y \}\)\s*=>\s*\(\{ x, y \}\)\)\)/);
  assert.match(board, /getRawStrokes/);
  // scoring 路徑零改
  const scoring = readFileSync(join(root, 'src/scoring.ts'), 'utf8');
  assert.match(scoring, /SCORING_VERSION = 3/);
  assert.match(scoring, /THRESHOLDS = \{ good: 0\.065, okay: 0\.15 \}/);
});
test('fillFreehandStroke 可呼叫（無 canvas 時跳過實畫）', () => {
  assert.equal(typeof fillFreehandStroke, 'function');
  assert.equal(typeof freehandOutline, 'function');
});

summary();
