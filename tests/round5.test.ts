// Round 5 (test-report-5) 修正測試
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import 'fake-indexeddb/auto';
import { test, testAsync, section, summary } from './harness.ts';
import { buildWritingRecord } from '../src/records/buildRecord.ts';
import { memoryRecordStore } from '../src/records/memoryStore.ts';
import { openRecordStore } from '../src/records/idbStore.ts';
import type { RecordStore, WritingRecord } from '../src/records/types.ts';
import type { StrokeDiagnostics } from '../src/diagnostics.ts';
import {
  formatHkDateTime,
  hkEndOfDay,
  hkInputDate,
  hkStartOfDay,
  loadFirstPage,
  loadNextPage,
  RECORDS_PAGE_SIZE,
  resolveStoreKind,
  storageNotice,
} from '../src/adult/recordsView.ts';
import { BATTLE_FEEDBACK, feedbackSentence, PRACTICE_FEEDBACK } from '../src/feedback.ts';
import { ALL_HINT_TEXTS, applyAdvisory, applyDifficulty, resolveCheckConfig, SPACING_ADVISORY, spacingAdvisory, type OtCheckResults } from '../src/otChecks.ts';
import { judgeHandwriting } from '../src/judge.ts';
import { mmahToCanvas, type StrokePoints, type StructureCheck } from '../src/scoring.ts';
import { createRequire } from 'node:module';
import { isSameAttempt, itemKey, safeRecord } from '../src/records/recordGuard.ts';
import {
  createGuardedLongPress,
  isPalmContact,
  MOVE_CANCEL_PX,
  PALM_CONTACT_PX,
  type PointerSample,
  type TimerApi,
} from '../src/adult/longPress.ts';

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, '..', 'src');
const src = (f: string) => readFileSync(join(srcDir, f), 'utf8');

function fakeTimers() {
  let now = 0;
  let seq = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  const api: TimerApi = {
    set: (fn, ms) => (pending.set(++seq, { at: now + ms, fn }), seq),
    clear: (h) => void pending.delete(h as number),
  };
  const advance = (ms: number) => {
    now += ms;
    for (const [k, t] of pending) if (t.at <= now) { pending.delete(k); t.fn(); }
  };
  return { api, advance };
}
const finger = (id: number, x = 50, y = 20, extra: Partial<PointerSample> = {}): PointerSample => ({
  pointerId: id, x, y, width: 18, height: 18, pointerType: 'touch', isPrimary: id === 1, ...extra,
});
/** 模擬真實次序：window capture 先，再到個掣 */
function press(g: ReturnType<typeof createGuardedLongPress>, p: PointerSample) {
  g.anyPointerDown(p);
  return g.buttonDown(p);
}
function setup() {
  const t = fakeTimers();
  let opened = 0;
  const g = createGuardedLongPress(() => opened++, t.api);
  return { t, g, opened: () => opened };
}

section('1. 大人閘：長撳防誤入');
test('門檻：移動 10px、手掌 40px', () => {
  assert.equal(MOVE_CANCEL_PX, 10);
  assert.equal(PALM_CONTACT_PX, 40);
});
test('一隻手指撳住唔郁 3 秒 → 開一次', () => {
  const { t, g, opened } = setup();
  assert.equal(press(g, finger(1)), true);
  t.advance(1000);
  g.buttonMove(finger(1, 54, 23), true); // 手指輕微震 5px：唔取消
  t.advance(2000);
  assert.equal(opened(), 1);
});
test('手指滑走 > 10px (仍喺掣內) → 取消，之後撳夠 4 秒都唔開', () => {
  const { t, g, opened } = setup();
  press(g, finger(1));
  t.advance(1000);
  g.buttonMove(finger(1, 62, 20), true);
  assert.equal(g.isHolding(), false);
  assert.equal(g.lastCancelReason(), 'moved');
  t.advance(3000);
  g.buttonMove(finger(1, 50, 20), true); // 返回原位都唔會重新開始
  t.advance(5000);
  assert.equal(opened(), 0);
});
test('報告重現：觸控撳住 1 秒後滑出個掣 150px 繼續撳到 4 秒 → 唔開', () => {
  const { t, g, opened } = setup();
  press(g, finger(1));
  t.advance(1000);
  g.buttonMove(finger(1, 200, 20), false);
  assert.equal(g.lastCancelReason(), 'left');
  t.advance(3000);
  assert.equal(opened(), 0);
});
test('pointerleave (滑鼠拖出) → 取消', () => {
  const { t, g, opened } = setup();
  press(g, finger(1, 50, 20, { pointerType: 'mouse', width: 1, height: 1 }));
  t.advance(1500);
  g.buttonEnd('left');
  t.advance(3000);
  assert.equal(opened(), 0);
});
test('兩隻手指一齊撳個掣 → 唔開', () => {
  const { t, g, opened } = setup();
  press(g, finger(1));
  t.advance(100);
  assert.equal(press(g, finger(2, 70, 20, { isPrimary: false })), false);
  assert.equal(g.lastCancelReason(), 'multi-touch');
  t.advance(3300);
  assert.equal(opened(), 0);
});
test('一隻手指撳住，另一隻手 / 手掌壓喺畫面其他位 → 取消', () => {
  const { t, g, opened } = setup();
  press(g, finger(1));
  t.advance(1000);
  g.anyPointerDown(finger(7, 600, 500, { width: 80, height: 90, isPrimary: false }));
  assert.equal(g.isHolding(), false);
  t.advance(4000);
  assert.equal(opened(), 0);
});
test('畫面上已經有另一隻手指 / 手掌，先撳個掣 → 唔開始計時；放開之後先可以', () => {
  const { t, g, opened } = setup();
  g.anyPointerDown(finger(5, 600, 500, { isPrimary: true }));
  assert.equal(press(g, finger(6, 50, 20, { isPrimary: false })), false);
  t.advance(4000);
  assert.equal(opened(), 0);
  g.anyPointerUp(6);
  g.anyPointerUp(5);
  assert.equal(press(g, finger(8, 50, 20, { isPrimary: true })), true);
  t.advance(3000);
  assert.equal(opened(), 1);
});
test('手掌 (接觸面積大) 直接壓落個掣 → 唔開', () => {
  const { t, g, opened } = setup();
  assert.equal(press(g, finger(1, 50, 20, { width: 70, height: 60 })), false);
  assert.equal(g.lastCancelReason(), 'palm');
  t.advance(4000);
  assert.equal(opened(), 0);
});
test('手指撳住之後接觸面積變大 (成隻手壓落) → 取消', () => {
  const { t, g, opened } = setup();
  press(g, finger(1));
  t.advance(500);
  g.buttonMove(finger(1, 51, 20, { width: 65, height: 65 }), true);
  assert.equal(g.lastCancelReason(), 'palm');
  t.advance(4000);
  assert.equal(opened(), 0);
});
test('isPalmContact：滑鼠 / 冇 width 資料唔當手掌', () => {
  assert.equal(isPalmContact({ pointerId: 1, x: 0, y: 0, pointerType: 'mouse', width: 100, height: 100 }), false);
  assert.equal(isPalmContact({ pointerId: 1, x: 0, y: 0, pointerType: 'touch' }), false);
  assert.equal(isPalmContact({ pointerId: 1, x: 0, y: 0, pointerType: 'touch', width: 1, height: 1 }), false);
  assert.equal(isPalmContact({ pointerId: 1, x: 0, y: 0, pointerType: 'touch', width: 41, height: 10 }), true);
});
test('漏咗 pointerup 嘅舊手指唔會永遠擋住 (觸控 isPrimary 清走)', () => {
  const { t, g, opened } = setup();
  g.anyPointerDown(finger(3, 10, 10, { isPrimary: true })); // 冇 pointerup
  assert.equal(press(g, finger(4, 50, 20, { isPrimary: true })), true);
  t.advance(3000);
  assert.equal(opened(), 1);
});
test('放手 → 取消；視窗失焦 reset → 取消', () => {
  const { t, g, opened } = setup();
  press(g, finger(1));
  t.advance(2000);
  g.anyPointerUp(1);
  t.advance(2000);
  press(g, finger(1));
  t.advance(2000);
  g.reset();
  t.advance(2000);
  assert.equal(opened(), 0);
});
test('AdultGate.tsx 接駁 pointermove + window pointerdown + width/height', () => {
  const s = src('adult/AdultGate.tsx');
  assert.match(s, /onPointerMove=/);
  assert.match(s, /addEventListener\('pointerdown'/);
  assert.match(s, /e\.width/);
  assert.match(s, /createGuardedLongPress/);
});


section('4. OT 提示：小朋友只見到一句 (結果 + 提示)');
test('打怪 一般 + 方向提示 → 「寫得很好，請由左向右寫」', () => {
  assert.equal(feedbackSentence('battle', 'okay', '請由左向右寫'), '寫得很好，請由左向右寫');
});
test('練習 / 再練習 → 一句書面提示', () => {
  assert.equal(feedbackSentence('practice', 'okay', '請依照筆順書寫'), '寫得很好，請依照筆順書寫');
  assert.equal(feedbackSentence('battle', 'poor', '請由上向下寫'), '再試一次，請由上向下寫');
  assert.equal(feedbackSentence('practice', 'poor', '請寫齊每一筆'), '再試一次，請寫齊每一筆');
});
test('冇提示 → 原本嗰句不變', () => {
  for (const t of ['good', 'okay', 'poor'] as const) {
    assert.equal(feedbackSentence('battle', t, null), BATTLE_FEEDBACK[t]);
    assert.equal(feedbackSentence('practice', t), PRACTICE_FEEDBACK[t]);
  }
});
test('所有組合：一句 (冇換行)、冇數字、唔重複「寫得不錯，打中了」兩段評語、≤ 20 字', () => {
  for (const mode of ['battle', 'practice'] as const)
    for (const t of ['good', 'okay', 'poor'] as const)
      for (const h of ALL_HINT_TEXTS) {
        const s = feedbackSentence(mode, t, h);
        assert.doesNotMatch(s, /\n|\d/);
        assert.ok(!s.includes('寫得不錯，打中了') && !s.includes('差少少'), s);
        assert.ok([...s].length <= 20, s);
        assert.ok(s.endsWith(h), s);
      }
});
test('Battle / Practice 冇第二行 feedback-hint', () => {
  for (const f of ['BattleScreen.tsx', 'PracticeMode.tsx']) {
    const s = src(f);
    assert.doesNotMatch(s, /feedback-hint|feedback\.hint/, f);
    assert.match(s, /feedbackSentence\(/, f);
  }
});

section('5. 部件距離：普通模式評級不變，但出提示 + 記錄');
const requireR = createRequire(import.meta.url);
const hwData = dirname(requireR.resolve('hanzi-writer-data/package.json'));
const SZ = 340, PADP = Math.round(SZ * 0.07), INNERP = SZ - 2 * PADP;
function spaced(ch: string, amt: number) {
  const ref = mmahToCanvas((JSON.parse(readFileSync(join(hwData, `${ch}.json`), 'utf8')) as { medians: number[][][] }).medians);
  const ideal: StrokePoints[] = ref.map((st) => st.map((p) => ({ x: PADP + (p.x / 1024) * INNERP, y: PADP + ((p.y + 124) / 1024) * INNERP })));
  const xs = ideal.flat().map((p) => p.x);
  const w = Math.max(...xs) - Math.min(...xs);
  const cx = (st: StrokePoints) => st.reduce((a, p) => a + p.x, 0) / st.length;
  // 左右結構：左部件向左、右部件向右 (amt > 0 拉開；< 0 擠埋)
  const user = ideal.map((st) => { const off = ((cx(st) < SZ / 2 ? 0 : 1) - 0.5) * amt * w; return st.map((p) => ({ x: p.x + off, y: p.y })); });
  return { ref, user };
}
const judgeR = (ch: string, amt: number, difficulty: 'normal' | 'hard', enabled = resolveCheckConfig()) => {
  const { ref, user } = spaced(ch, amt);
  return judgeHandwriting(user, ref, { boardSize: SZ, difficulty, enabled, leniency: 1 });
};
test('門檻常數', () => assert.deepEqual({ ...SPACING_ADVISORY }, { gainRel: 0.4, ratio: 0.5 }));
test('村 寫啱：冇提示、冇 advisory', () => {
  const j = judgeR('村', 0, 'normal');
  assert.equal(j.tier, 'good');
  assert.equal(j.hint, null);
  assert.deepEqual(j.advisory, []);
});
test('村 / 明 左右拉開 30%（普通）：評級照一般，提示部件距離，advisory 記錄 spacing', () => {
  for (const ch of ['村', '明']) {
    const j = judgeR(ch, 0.3, 'normal');
    assert.equal(j.shapeTier, 'okay', ch);
    assert.equal(j.checks.spacing, 'pass', ch); // 嚴格檢查冇觸發 (以前就係咩都冇)
    assert.equal(j.tier, 'okay', ch); // 評級不變
    assert.equal(j.hint, 'spacing', ch);
    assert.deepEqual(j.advisory, ['spacing'], ch);
    assert.equal(j.hintText, '請將各部分寫整齊', ch);
    assert.deepEqual(j.failed, [], ch);
  }
});
test('村 擠埋 30%（普通）：同樣只提示', () => {
  const j = judgeR('村', -0.3, 'normal');
  assert.equal(j.tier, 'okay');
  assert.equal(j.hint, 'spacing');
});
test('困難：提示型唔會令評級變差 (村 拉開 → 照一般)；嚴格檢查唔過亦唔改評級 (好 擠埋 → 照字形)', () => {
  assert.equal(judgeR('村', 0.3, 'hard').tier, 'okay');
  const strict = judgeR('好', -0.3, 'hard');
  assert.equal(strict.checks.spacing, 'fail');
  assert.equal(strict.tier, strict.shapeTier); // 難度 / OT 唔改評級
  assert.notEqual(strict.tier, 'poor'); // 唔可以因為 OT 變差少少
  assert.deepEqual(strict.advisory, []); // 已經喺 failed，唔重複
  assert.deepEqual(strict.failed, ['spacing']);
  // 普通一樣：嚴格唔過都唔改 tier
  const normalStrict = judgeR('好', -0.3, 'normal');
  assert.equal(normalStrict.checks.spacing, 'fail');
  assert.equal(normalStrict.tier, normalStrict.shapeTier);
  assert.deepEqual(normalStrict.failed, ['spacing']);
});
test('大人關咗部件距離 → 冇提示、冇 advisory', () => {
  const j = judgeR('村', 0.3, 'normal', resolveCheckConfig({ spacing: false }));
  assert.equal(j.tier, 'okay');
  assert.equal(j.hint, null);
  assert.deepEqual(j.advisory, []);
});
test('applyAdvisory：tier 永遠唔變；差少少唔出提示；有其他已開檢查唔過 → 提示優先俾嗰項', () => {
  const PASS: OtCheckResults = { strokeCount: 'pass', order: 'pass', direction: 'pass', spacing: 'pass', offCentre: 'pass' };
  const en = resolveCheckConfig();
  for (const tier of ['good', 'okay'] as const) {
    const o = applyAdvisory(applyDifficulty(tier, PASS, en, 'normal'), tier, ['spacing'], en);
    assert.equal(o.tier, tier);
    assert.equal(o.hint, 'spacing');
  }
  const poor = applyAdvisory(applyDifficulty('poor', PASS, en, 'normal'), 'poor', ['spacing'], en);
  assert.deepEqual([poor.tier, poor.hint, poor.advisory], ['poor', null, []]);
  // direction fail：tier 照 good（唔再封頂一般）；hint 優先 direction；spacing 仍 advisory
  for (const d of ['normal', 'hard'] as const) {
    const dir = applyAdvisory(applyDifficulty('good', { ...PASS, direction: 'fail' }, en, d), 'good', ['spacing'], en);
    assert.deepEqual([dir.tier, dir.hint, dir.advisory], ['good', 'direction', ['spacing']], d);
  }
});
test('spacingAdvisory：冇 bandResidual / 單一部件 → false', () => {
  const st = (plain: number, band: number | undefined, limit = 0.1): StructureCheck =>
    ({ residual: plain, limit, protrusion: [], lengthFlip: [], orientation: [], mismatch: false, plainResidual: plain, bandResidual: band }) as StructureCheck;
  assert.equal(spacingAdvisory(null), false);
  assert.equal(spacingAdvisory(st(0.08, undefined)), false);
  assert.equal(spacingAdvisory(st(0.08, 0.08)), false);
  assert.equal(spacingAdvisory(st(0.08, 0.03)), true); // gain 0.05/0.1 = 0.5 > 0.4；0.05/0.08 > 0.5
  assert.equal(spacingAdvisory(st(0.2, 0.15)), false); // ratio 0.25
});
testAsync('紀錄 OT 結果帶 advisory，大人頁顯示', async () => {
  const store = memoryRecordStore(10);
  const { setRecordStoreForTests, recordSubmission, newRecordSessionId } = await import('../src/records/recorder.ts');
  setRecordStoreForTests(store);
  const j = judgeR('村', 0.3, 'normal');
  const id = recordSubmission({
    rawStrokes: [{ pointerType: 'touch', points: [{ x: 1, y: 1, time: 0 }, { x: 50, y: 50, time: 10 }] }],
    judged: j, mode: 'practice', levelId: 1, itemIdx: 0, char: '村', sessionId: newRecordSessionId(),
    canvas: { sizePx: SZ, dpr: 1, grid: 'mi', inkWidthPx: 8 }, orderFree: false, leniency: 1,
  });
  assert.ok(id);
  await new Promise((r) => setTimeout(r, 10));
  const ot = await store.getOtResult(id!);
  assert.deepEqual(ot?.advisory, ['spacing']);
  assert.equal(ot?.hint, 'spacing');
  assert.equal(ot?.checks.spacing, 'pass');
  setRecordStoreForTests(null);
  assert.match(src('adult/Records.tsx'), /otImpactLabel/);
  assert.match(src('adult/recordsView.ts'), /只作提示，冇改評級/);
});

section('6 + 7a. 紀錄同評分分開；轉題後唔寫舊題紀錄');
test('safeRecord：同步拋錯 → false、唔拋出；Promise reject 都吞咗', () => {
  assert.equal(safeRecord(() => { throw new Error('boom'); }), false);
  assert.equal(safeRecord(() => Promise.reject(new Error('later'))), true);
  assert.equal(safeRecord(() => 'id'), true);
});
testAsync('recordSubmission 遇到 store.add 同步拋錯：safeRecord 包住 → 遊戲照行', async () => {
  const { setRecordStoreForTests, recordSubmission, newRecordSessionId } = await import('../src/records/recorder.ts');
  const broken = {
    ...memoryRecordStore(5),
    kind: 'memory' as const,
    add: () => { throw new Error('sync add fail'); },
    setOtResult: () => { throw new Error('sync ot fail'); },
  } as unknown as RecordStore;
  setRecordStoreForTests(broken);
  const j = judgeR('村', 0, 'normal');
  let gameplayRan = false;
  const ok = safeRecord(() =>
    recordSubmission({
      rawStrokes: [{ pointerType: 'touch', points: [{ x: 1, y: 1, time: 0 }, { x: 50, y: 50, time: 10 }] }],
      judged: j, mode: 'battle', levelId: 1, itemIdx: 0, floor: 0, char: '村', sessionId: newRecordSessionId(),
      canvas: { sizePx: SZ, dpr: 1, grid: 'mi', inkWidthPx: 8 }, orderFree: false, leniency: 1,
    }),
  );
  gameplayRan = true; // 之後嘅扣血 / 評語照行
  setRecordStoreForTests(null);
  assert.equal(ok, false);
  assert.equal(gameplayRan, true);
});
test('itemKey / isSameAttempt：轉題 (題號 / 層 / 關 / 字) 或 token 作廢 → 唔寫', () => {
  const a = itemKey({ mode: 'battle', levelId: 3, floor: 1, itemIdx: 2, char: '山' });
  assert.equal(isSameAttempt(true, a, a), true);
  assert.equal(isSameAttempt(false, a, a), false);
  for (const b of [
    itemKey({ mode: 'battle', levelId: 3, floor: 1, itemIdx: 3, char: '水' }),
    itemKey({ mode: 'battle', levelId: 3, floor: 2, itemIdx: 2, char: '山' }),
    itemKey({ mode: 'battle', levelId: 4, floor: 1, itemIdx: 2, char: '山' }),
    itemKey({ mode: 'practice', levelId: 3, itemIdx: 2, char: '山' }),
  ])
    assert.equal(isSameAttempt(true, a, b), false, b);
});
/** 搵 `try {` … 對應嘅 `} catch` 之間嘅文字 (包住 getReference 嗰個) */
function scoringTryBlock(code: string): string {
  const g = code.indexOf('await getReference(');
  const t = code.lastIndexOf('try {', g);
  const c = code.indexOf('} catch', g);
  assert.ok(t >= 0 && c > g, 'scoring try 搵唔到');
  return code.slice(t, c);
}
for (const f of ['BattleScreen.tsx', 'PracticeMode.tsx']) {
  test(`${f}：recordSubmission 唔喺評分 try 入面，用 safeRecord 包住，寫之前查 isSameAttempt`, () => {
    const code = src(f);
    assert.doesNotMatch(scoringTryBlock(code), /recordSubmission/);
    assert.match(code, /safeRecord\(\(\) =>\s*recordSubmission\(/);
    const rec = code.indexOf('recordSubmission({');
    const guard = code.lastIndexOf('isSameAttempt(gateRef.current.isCurrent(token), startKey, currentItemKeyRef.current)', rec);
    assert.ok(guard > 0 && guard < rec, 'isSameAttempt 要喺 recordSubmission 之前');
    // 原始筆畫喺交卷嗰刻 (await 之前) 攞
    assert.ok(code.indexOf('getRawStrokes()') < code.indexOf('await getReference('));
  });
}
test('BattleScreen：isCurrent(token) 檢查喺寫紀錄之前', () => {
  const code = src('BattleScreen.tsx');
  const chk = code.indexOf('if (!gateRef.current.isCurrent(token)) return;');
  assert.ok(chk > 0 && chk < code.indexOf('recordSubmission({'));
});

// ---------- 紀錄 helpers ----------
const emptyDiag = (): StrokeDiagnostics => ({
  version: 1, refStrokeCount: 1, userStrokeCount: 1, strayTaps: [],
  order: { applicable: false, correct: true, sequence: [], inversions: 0, mae: 0, outOfOrder: [] },
  reversed: [], missing: [], extra: [], split: [], joined: [], perStroke: [],
});
function mkRec(id: string, createdAt: string, childId = 'c-r5', char = '口'): WritingRecord {
  return buildWritingRecord({
    rawStrokes: [{ pointerType: 'touch', points: [{ x: 1, y: 1, time: 0 }, { x: 9, y: 9, time: 10 }] }],
    char, mode: 'practice', levelId: 1, itemIdx: 0, attemptNo: 1, difficulty: 'normal',
    canvas: { sizePx: 300, dpr: 1, grid: 'mi', inkWidthPx: 8 },
    judgement: { tier: 'good', adult: { distance: 0.01, leniency: 1, orderFree: false, diagnostics: emptyDiag() } },
    childId, deviceId: 'd', id, createdAt,
  });
}
const BASE = Date.parse('2026-10-01T00:00:00.000+08:00');
const isoAt = (ms: number) => new Date(ms).toISOString();

section('2. IndexedDB 用唔到：大人提示紀錄只係暫存');
test('storageNotice：memory → 清楚講「暫時保留、關閉 / 重新載入會消失」；indexeddb → 冇', () => {
  const n = storageNotice('memory');
  assert.ok(n);
  assert.match(n!, /暫時/);
  assert.match(n!, /關閉|重新載入/);
  assert.match(n!, /消失/);
  assert.equal(storageNotice('indexeddb'), null);
});
testAsync('resolveStoreKind：冇 indexedDB → memory', async () => {
  const lazy = openRecordStore({ factory: null, defer: () => {} });
  assert.equal(await resolveStoreKind(lazy), 'memory');
  assert.ok(storageNotice(await resolveStoreKind(lazy)));
});
testAsync('resolveStoreKind：indexedDB.open() 拋錯 → 退返 memory → 有提示', async () => {
  const broken = { open: () => { throw new Error('SecurityError'); } } as unknown as IDBFactory;
  const lazy = openRecordStore({ factory: broken, defer: () => {} });
  assert.equal(lazy.kind, 'indexeddb'); // 未開之前估係 idb
  assert.equal(await resolveStoreKind(lazy), 'memory');
});
testAsync('resolveStoreKind：正常 IndexedDB → 冇提示', async () => {
  const lazy = openRecordStore({ factory: indexedDB, defer: () => {} });
  assert.equal(storageNotice(await resolveStoreKind(lazy)), null);
});
test('Records.tsx 顯示 storageNotice', () => {
  const s = src('adult/Records.tsx');
  assert.match(s, /storageNotice\(/);
  assert.match(s, /resolveStoreKind\(/);
  assert.match(s, /adult-storage-notice/);
});

section('3. 紀錄列表：載入更多 (冇 100 條上限)');
async function fillStore(store: RecordStore, n: number, tieEvery = 0) {
  for (let i = 0; i < n; i++) {
    // tieEvery > 0：每 tieEvery 條同一毫秒
    const ms = tieEvery ? BASE + Math.floor(i / tieEvery) * 1000 : BASE + i * 1000;
    await store.add(mkRec(`r-${String(i).padStart(4, '0')}`, isoAt(ms)), 'local_only');
  }
}
async function loadAll(store: RecordStore, pageSize: number) {
  const q = { childId: 'c-r5' };
  let page = await loadFirstPage(store, q, pageSize);
  let pages = 1;
  while (page.hasMore) {
    page = await loadNextPage(store, q, page.rows, pageSize);
    pages++;
    if (pages > 100) throw new Error('loop');
  }
  return { rows: page.rows, pages };
}
test('預設每頁 50 條；Records.tsx 冇 limit: 100、有「載入更多」', () => {
  assert.equal(RECORDS_PAGE_SIZE, 50);
  const s = src('adult/Records.tsx');
  assert.doesNotMatch(s, /limit:\s*100/);
  assert.match(s, /載入更多/);
  assert.match(s, /loadNextPage\(/);
});
testAsync('記憶體 store：230 條 → 第一頁 50、hasMore；載完全部 230 條、新 → 舊、冇重複', async () => {
  const store = memoryRecordStore(300);
  await fillStore(store, 230);
  const first = await loadFirstPage(store, { childId: 'c-r5' });
  assert.equal(first.rows.length, 50);
  assert.equal(first.hasMore, true);
  assert.equal(first.rows[0].record.id, 'r-0229');
  const { rows, pages } = await loadAll(store, 50);
  assert.equal(rows.length, 230);
  assert.equal(new Set(rows.map((r) => r.record.id)).size, 230);
  assert.equal(pages, 5);
  assert.equal(rows[229].record.id, 'r-0000');
});
testAsync('剛好 50 條 → 冇「載入更多」', async () => {
  const store = memoryRecordStore(300);
  await fillStore(store, 50);
  const first = await loadFirstPage(store, { childId: 'c-r5' });
  assert.equal(first.rows.length, 50);
  assert.equal(first.hasMore, false);
});
testAsync('同一毫秒嘅紀錄跨頁都唔會漏 / 重複 (記憶體 + IndexedDB)', async () => {
  const mem = memoryRecordStore(300);
  await fillStore(mem, 37, 4);
  const a = await loadAll(mem, 5);
  assert.equal(a.rows.length, 37);
  assert.equal(new Set(a.rows.map((r) => r.record.id)).size, 37);
  const idb = await openRecordStore({ factory: indexedDB, defer: () => {} }).ready();
  await fillStore(idb, 37, 4);
  const b = await loadAll(idb, 5);
  assert.equal(b.rows.length, 37);
  assert.equal(new Set(b.rows.map((r) => r.record.id)).size, 37);
});
testAsync('IndexedDB：150 條全部睇得到 (以前最多 100)', async () => {
  const lazy = openRecordStore({ factory: indexedDB, defer: () => {}, idb: {} });
  const idb = await lazy.ready();
  for (let i = 0; i < 150; i++) await idb.add(mkRec(`big-${i}`, isoAt(BASE + i * 60000), 'c-big'), 'local_only');
  const q = { childId: 'c-big' };
  let page = await loadFirstPage(idb, q);
  while (page.hasMore) page = await loadNextPage(idb, q, page.rows);
  assert.equal(page.rows.length, 150);
});

section('7b. 紀錄頁時間 = 香港時間 (唔理部機時區)');
test('UTC (Z) → 香港時間', () => {
  assert.equal(formatHkDateTime('2026-10-05T05:31:07.000Z'), '2026-10-05 13:31:07');
  assert.equal(formatHkDateTime('2026-10-05T23:30:00.000Z'), '2026-10-06 07:30:00');
});
test('其他時區 offset → 香港時間', () => {
  assert.equal(formatHkDateTime('2026-10-05T00:15:00.000-07:00'), '2026-10-05 15:15:00');
  assert.equal(formatHkDateTime('2026-10-05T13:31:00.000+08:00'), '2026-10-05 13:31:00');
});
test('篩選日子用香港日：起止 = 香港 00:00 / 23:59:59.999', () => {
  assert.equal(hkStartOfDay('2026-10-05').toISOString(), '2026-10-04T16:00:00.000Z');
  assert.equal(hkEndOfDay('2026-10-05').toISOString(), '2026-10-05T15:59:59.999Z');
  assert.equal(hkInputDate(new Date('2026-10-05T17:00:00.000Z')), '2026-10-06');
});
test('部機時區設成 America/Los_Angeles 都係顯示香港時間 (子程序 TZ=)', () => {
  const mod = join(srcDir, 'adult', 'recordsView.ts');
  const code = `import(${JSON.stringify(mod)}).then((m) => console.log(JSON.stringify([new Date().getTimezoneOffset(), m.formatHkDateTime('2026-10-05T05:31:07.000Z'), m.hkStartOfDay('2026-10-05').toISOString()])))`;
  const out = execFileSync(process.execPath, ['--import', 'tsx', '-e', code], {
    env: { ...process.env, TZ: 'America/Los_Angeles' },
    encoding: 'utf8',
  });
  const [offset, shown, start] = JSON.parse(out.trim().split('\n').pop()!);
  assert.notEqual(offset, -480); // 子程序真係唔係香港時區
  assert.equal(shown, '2026-10-05 13:31:07');
  assert.equal(start, '2026-10-04T16:00:00.000Z');
});
test('Records.tsx 唔再用 toLocaleString / 本機 setHours', () => {
  const s = src('adult/Records.tsx');
  assert.doesNotMatch(s, /toLocaleString\(/);
  assert.doesNotMatch(s, /setHours\(/);
  assert.match(s, /formatHkDateTime\(/);
});

void summary();
