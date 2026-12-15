// Batch A：每日任務／印章圖鑑／日界（THRESHOLDS.good|okay 不變；DAMAGE 跟戰鬥定稿；SCORING_VERSION 跟引擎修訂）
import assert from 'node:assert/strict';
import { test, section, summary } from './harness.ts';
import { memoryStore } from '../src/saveData.ts';
import { dateHK, dateTimeHK } from '../src/dateHK.ts';
import {
  DAILY_QUESTS_KEY,
  QUEST_ALL_CLEAR_BONUS,
  QUEST_COIN_REWARD,
  QUEST_COPY,
  applyQuestCoins,
  emptyQuests,
  loadDailyQuests,
  noteClearLayer,
  noteGoodWriting,
  notePracticeGroup,
  writeDailyQuests,
} from '../src/dailyQuests.ts';
import {
  SEAL_ALBUM_KEY,
  allSealTargets,
  emptyAlbum,
  isSealed,
  loadSealAlbum,
  sealProgress,
  stampDailySeal,
  stampFirstGood,
  stampFirstOk,
  sealLitState,
  writeSealAlbum,
} from '../src/sealAlbum.ts';
import { DAMAGE } from '../src/levels.ts';
import { SCORING_VERSION, THRESHOLDS } from '../src/scoring.ts';
import { defaultSave, chooseStarter } from '../src/progression.ts';

const CHILD = 'test-child-batch-a';

section('常數未改（Batch A 硬約束）');
test('SCORING_VERSION 為 3（v3 手震／框類放寬）', () => {
  assert.equal(SCORING_VERSION, 3);
});
test('DAMAGE 為 good90／okay45／poor0（好一擊／一般兩擊）', () => {
  assert.deepEqual(DAMAGE, { good: 90, okay: 45, poor: 0 });
});
test('THRESHOLDS 仍為 good0.065／okay0.15', () => {
  assert.equal(THRESHOLDS.good, 0.065);
  assert.equal(THRESHOLDS.okay, 0.15);
});

section('dateHK');
test('dateHK 回傳 YYYY-MM-DD', () => {
  assert.match(dateHK(new Date('2026-10-26T04:00:00+08:00')), /^\d{4}-\d{2}-\d{2}$/);
});
test('HK 午夜前仍屬前一日（相對 UTC）', () => {
  // 2026-10-25 23:30 HKT = 2026-10-25T15:30:00Z
  assert.equal(dateHK(new Date('2026-10-25T15:30:00.000Z')), '2026-10-25');
  // 2026-10-26 00:30 HKT = 2026-10-25T16:30:00Z
  assert.equal(dateHK(new Date('2026-10-25T16:30:00.000Z')), '2026-10-26');
});
test('dateTimeHK 含日期與時分', () => {
  assert.match(dateTimeHK(new Date('2026-10-26T04:05:00+08:00')), /^2026-10-26 \d{2}:\d{2}$/);
});

section('印章圖鑑');
test('首次好蓋章；第二次唔重複', () => {
  const store = memoryStore();
  const a = stampFirstGood('一', 'practice', store, new Date('2026-10-26T10:00:00+08:00'), CHILD);
  assert.equal(a.isNew, true);
  assert.ok(isSealed(a.album, '一'));
  const b = stampFirstGood('一', 'battle', store, new Date('2026-10-26T11:00:00+08:00'), CHILD);
  assert.equal(b.isNew, false);
  assert.equal(b.album.byTarget['一'].firstGoodAt, a.album.byTarget['一'].firstGoodAt);
  assert.equal(b.album.byTarget['一'].source, 'practice');
});
test('差唔經 stamp；一般淡燈；好升級章', () => {
  const store = memoryStore();
  assert.equal(Object.keys(loadSealAlbum(store, CHILD).byTarget).length, 0);
  const ok = stampFirstOk('木', 'practice', store, new Date('2026-10-26T09:00:00+08:00'), CHILD);
  assert.equal(ok.isNew, true);
  assert.equal(sealLitState(ok.album.byTarget['木']), 'ok');
  assert.equal(isSealed(ok.album, '木'), false);
  const ok2 = stampFirstOk('木', 'battle', store, new Date('2026-10-26T09:30:00+08:00'), CHILD);
  assert.equal(ok2.isNew, false);
  const good = stampFirstGood('木', 'practice', store, new Date('2026-10-26T10:00:00+08:00'), CHILD);
  assert.equal(good.isNew, true);
  assert.equal(sealLitState(good.album.byTarget['木']), 'good');
  assert.ok(good.album.byTarget['木'].firstOkAt);
  assert.equal(good.album.byTarget['木'].firstOkAt, ok.album.byTarget['木'].firstOkAt);
  assert.equal(isSealed(good.album, '木'), true);
});
test('今日印章 idempotent；圖鑑進度計數', () => {
  const store = memoryStore();
  stampFirstGood('一', 'practice', store, new Date(), CHILD);
  stampFirstGood('二', 'battle', store, new Date(), CHILD);
  const d1 = stampDailySeal('2026-10-26', store, CHILD);
  assert.equal(d1.isNew, true);
  const d2 = stampDailySeal('2026-10-26', store, CHILD);
  assert.equal(d2.isNew, false);
  const prog = sealProgress(loadSealAlbum(store, CHILD));
  assert.ok(prog.total === allSealTargets().length);
  assert.ok(prog.collected >= 2);
});
test('壞 JSON → 空圖鑑', () => {
  const store = memoryStore();
  store.setItem(SEAL_ALBUM_KEY, '{not-json');
  const a = loadSealAlbum(store, CHILD);
  assert.deepEqual(a.byTarget, {});

test('舊只有 firstGoodAt 嘅條目維持好章', () => {
  const store = memoryStore();
  store.setItem(SEAL_ALBUM_KEY, JSON.stringify({
    childId: CHILD,
    byTarget: { '一': { firstGoodAt: '2026-10-01T12:00:00+08:00', source: 'practice' } },
    dailySeals: [],
  }));
  const a = loadSealAlbum(store, CHILD);
  assert.equal(sealLitState(a.byTarget['一']), 'good');
  assert.equal(isSealed(a, '一'), true);
});

});

section('每日小任務');
test('寫 5 個好 → 領 +3 金幣', () => {
  const store = memoryStore();
  const now = new Date('2026-10-26T12:00:00+08:00');
  let coins = 0;
  let lastToast: string | null = null;
  for (let i = 0; i < 5; i++) {
    const r = noteGoodWriting(store, now, CHILD);
    coins += r.coinsGained;
    if (r.toast) lastToast = r.toast;
  }
  assert.equal(coins, QUEST_COIN_REWARD);
  assert.ok(lastToast === QUEST_COPY.taskDone || lastToast === QUEST_COPY.allClear);
  const s = loadDailyQuests(store, now, CHILD);
  assert.equal(s.tasks.good5.done, 5);
  assert.equal(s.tasks.good5.claimed, true);
});
test('打 1 層＋練 1 組＋寫 5 好 → 全完成 +2 與今日印章', () => {
  const store = memoryStore();
  const now = new Date('2026-10-26T14:00:00+08:00');
  for (let i = 0; i < 5; i++) noteGoodWriting(store, now, CHILD);
  noteClearLayer(store, now, CHILD);
  const last = notePracticeGroup(store, now, CHILD);
  assert.ok(last.coinsGained >= QUEST_COIN_REWARD + QUEST_ALL_CLEAR_BONUS || last.dailySealNew || last.state.allClearClaimed);
  const s = loadDailyQuests(store, now, CHILD);
  assert.equal(s.allClearClaimed, true);
  assert.ok(s.tasks.clearLayer.claimed);
  assert.ok(s.tasks.practiceGroup.claimed);
  const album = loadSealAlbum(store, CHILD);
  assert.ok(album.dailySeals.includes('2026-10-26'));
});
test('跨日重置進度、保留印章', () => {
  const store = memoryStore();
  const day1 = new Date('2026-10-26T10:00:00+08:00');
  const day2 = new Date('2026-10-27T10:00:00+08:00');
  stampFirstGood('水', 'practice', store, day1, CHILD);
  for (let i = 0; i < 5; i++) noteGoodWriting(store, day1, CHILD);
  noteClearLayer(store, day1, CHILD);
  notePracticeGroup(store, day1, CHILD);
  assert.ok(loadSealAlbum(store, CHILD).byTarget['水']);
  assert.ok(loadSealAlbum(store, CHILD).dailySeals.includes('2026-10-26'));
  const next = loadDailyQuests(store, day2, CHILD);
  assert.equal(next.dateHK, '2026-10-27');
  assert.equal(next.tasks.good5.done, 0);
  assert.equal(next.allClearClaimed, false);
  // 印章保留
  assert.ok(loadSealAlbum(store, CHILD).byTarget['水']);
  assert.ok(loadSealAlbum(store, CHILD).dailySeals.includes('2026-10-26'));
});
test('applyQuestCoins 只加唔減', () => {
  let s = chooseStarter(defaultSave(), 'otter');
  const before = s.coins;
  s = applyQuestCoins(s, 3);
  assert.equal(s.coins, before + 3);
  s = applyQuestCoins(s, 0);
  assert.equal(s.coins, before + 3);
});
test('文案為書面繁中關鍵句', () => {
  assert.equal(QUEST_COPY.title, '今日小任務');
  assert.match(QUEST_COPY.good5, /漂亮/);
  assert.match(QUEST_COPY.allClear, /今日印章/);
});

section('空狀態序列化');
test('empty helpers 可寫回', () => {
  const store = memoryStore();
  writeSealAlbum(emptyAlbum(CHILD), store);
  writeDailyQuests(emptyQuests(CHILD, '2026-10-26'), store);
  assert.ok(store.getItem(SEAL_ALBUM_KEY));
  assert.ok(store.getItem(DAILY_QUESTS_KEY));
});

summary();
