// 寫字紀錄 Part B：buildRecord / memory+idb store / recorder / 小朋友畫面規則
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import 'fake-indexeddb/auto';
import { section, summary, test, testAsync } from './harness.ts';
import {
  buildWritingRecord,
  getOrCreateDeviceId,
  hasInk,
  quantizePoint,
  quantizePressure,
  rawToRecStrokes,
  DEVICE_ID_KEY,
} from '../src/records/buildRecord.ts';
import { memoryRecordStore } from '../src/records/memoryStore.ts';
import { openRecordStore } from '../src/records/idbStore.ts';
import {
  newRecordSessionId,
  recordSubmission,
  resetAttemptCountsForTests,
  setRecordStoreForTests,
} from '../src/records/recorder.ts';
import type { RawStroke } from '../src/HandwritingBoard.ts';
import type { Judgement as JudgeOut } from '../src/judge.ts';
import type { StrokeDiagnostics } from '../src/diagnostics.ts';
import { CHILD_ID_KEY } from '../src/childSettings.ts';

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, '../src');

const emptyDiag = (): StrokeDiagnostics => ({
  version: 1,
  refStrokeCount: 1,
  userStrokeCount: 1,
  strayTaps: [],
  order: { applicable: false, correct: true, sequence: [], inversions: 0, mae: 0, outOfOrder: [] },
  reversed: [],
  missing: [],
  extra: [],
  split: [],
  joined: [],
  perStroke: [],
});

const judged = (tier: 'good' | 'okay' | 'poor' = 'good'): JudgeOut => ({
  shapeTier: tier,
  tier,
  distance: 0.02,
  diagnostics: emptyDiag(),
  checks: { strokeCount: 'na', order: 'na', direction: 'pass', spacing: 'pass', offCentre: 'na' },
  failed: [],
  hint: null,
  advisory: [],
  hintText: null,
  battle: null,
});

const rawLine = (): RawStroke[] => [
  {
    pointerType: 'touch',
    points: [
      { x: 50, y: 50, time: 1000, pressure: 0.4 },
      { x: 300, y: 50, time: 1100, pressure: 0.5 },
      { x: 300, y: 300, time: 1250 },
    ],
  },
];

section('quantize / buildRecord');
test('quantize 0–1000 比例，出格唔 clamp', () => {
  assert.deepEqual(quantizePoint(0, 0, 5, 350, 5), [0, 0, 0]);
  assert.deepEqual(quantizePoint(350, 350, 5, 350, 5), [1000, 1000, 0]);
  assert.deepEqual(quantizePoint(-35, 385, 15, 350, 5), [-100, 1100, 10]);
});
test('pressure：0..1 → 0..100；手指唔存', () => {
  assert.equal(quantizePressure(0.5), 50);
  assert.equal(quantizePressure(undefined), 50);
  const pen: RawStroke[] = [{ pointerType: 'pen', points: [{ x: 1, y: 1, time: 0, pressure: 0.8 }, { x: 2, y: 2, time: 10, pressure: 0.2 }] }];
  const { strokes, durationMs } = rawToRecStrokes(pen, 100);
  assert.equal(durationMs, 10);
  assert.equal(strokes[0].pointer, 'pen');
  assert.deepEqual(strokes[0].pressure, [80, 20]);
  const touch = rawToRecStrokes(rawLine(), 350).strokes[0];
  assert.equal(touch.pointer, 'touch');
  assert.equal(touch.pressure, undefined);
});
test('hasInk：空 / 有點', () => {
  assert.equal(hasInk([]), false);
  assert.equal(hasInk([{ pointerType: 'mouse', points: [] }]), false);
  assert.equal(hasInk(rawLine()), true);
});
test('buildWritingRecord：欄位齊、immutable 結構', () => {
  const rec = buildWritingRecord({
    rawStrokes: rawLine(),
    char: '一',
    mode: 'practice',
    levelId: 3,
    itemIdx: 0,
    attemptNo: 2,
    sessionId: 'sess-1',
    difficulty: 'normal',
    canvas: { sizePx: 350, dpr: 2, grid: 'mi', inkWidthPx: 9 },
    judgement: { tier: 'okay', adult: { distance: 0.08, leniency: 1, orderFree: false, diagnostics: emptyDiag() } },
    childId: 'child-a',
    deviceId: 'dev-b',
    id: '00000000-0000-4000-8000-000000000001',
    createdAt: '2026-10-05T12:00:00.000+08:00',
    appVersion: '0.1.0',
    scoringVersion: 1,
  });
  assert.equal(rec.schemaVersion, 1);
  assert.equal(rec.attemptNo, 2);
  assert.equal(rec.sessionId, 'sess-1');
  assert.equal(rec.strokes.length, 1);
  assert.equal(rec.strokes[0].points[0][0], Math.round((50 / 350) * 1000));
  assert.equal(rec.durationMs, 250);
  assert.equal(rec.judgement.tier, 'okay');
  assert.equal(rec.appVersion, '0.1.0');
});
test('getOrCreateDeviceId 後備 UUID 並持久化', () => {
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  const a = getOrCreateDeviceId(store, { randomUUID: () => '11111111-1111-4111-8111-111111111111' });
  const b = getOrCreateDeviceId(store);
  assert.equal(a, b);
  assert.equal(mem.get(DEVICE_ID_KEY), a);
});

section('memory RecordStore');
testAsync('add / list / setOtResult / delete', async () => {
  const s = memoryRecordStore(10);
  const rec = buildWritingRecord({
    rawStrokes: rawLine(),
    char: '口',
    mode: 'battle',
    levelId: 1,
    itemIdx: 2,
    floor: 1,
    attemptNo: 1,
    difficulty: 'hard',
    canvas: { sizePx: 350, dpr: 1, grid: 'mi', inkWidthPx: 8 },
    judgement: { tier: 'poor', adult: { distance: 0.2, leniency: 1.15, orderFree: false, diagnostics: emptyDiag() } },
    childId: 'c1',
    deviceId: 'd1',
    id: 'rec-mem-1',
  });
  await s.add(rec, 'local_only');
  await s.add(rec, 'local_only'); // idempotent
  const list = await s.list({ childId: 'c1', char: '口' });
  assert.equal(list.length, 1);
  assert.equal(list[0].record.floor, 1);
  const ot = await s.setOtResult({
    recordId: rec.id,
    childId: 'c1',
    shapeTier: 'okay',
    checks: { strokeCount: 'fail', order: 'na', direction: 'pass', spacing: 'pass', offCentre: 'na' },
    enabled: { strokeCount: true, order: false, direction: true, spacing: true, offCentre: false },
    failed: ['strokeCount'],
    hint: 'strokeCount',
    computedAt: '2026-10-05T12:00:00.000+08:00',
  });
  assert.equal(ot.rev, 1);
  assert.equal((await s.getOtResult(rec.id))?.failed[0], 'strokeCount');
  assert.equal(await s.deleteRecords([rec.id], { propagate: false }), 1);
  assert.equal((await s.list({ childId: 'c1' })).length, 0);
  assert.equal(await s.getOtResult(rec.id), null);
});

section('IndexedDB RecordStore (fake-indexeddb)');
testAsync('openRecordStore 寫入同讀返', async () => {
  const lazy = openRecordStore({ factory: indexedDB, defer: (fn) => fn() });
  const store = await lazy.ready();
  assert.equal(store.kind, 'indexeddb');
  const rec = buildWritingRecord({
    rawStrokes: rawLine(),
    char: '木',
    mode: 'practice',
    levelId: 3,
    itemIdx: 0,
    attemptNo: 1,
    difficulty: 'normal',
    canvas: { sizePx: 300, dpr: 1, grid: 'mi', inkWidthPx: 9 },
    judgement: { tier: 'good', adult: { distance: 0.01, leniency: 1, orderFree: false, diagnostics: emptyDiag() } },
    childId: 'idb-child',
    deviceId: 'idb-dev',
    id: 'rec-idb-1',
  });
  await store.add(rec, 'local_only');
  const got = await store.get(rec.id);
  assert.equal(got?.record.char, '木');
  await store.setOtResult({
    recordId: rec.id,
    childId: 'idb-child',
    shapeTier: 'good',
    checks: { strokeCount: 'pass', order: 'na', direction: 'pass', spacing: 'pass', offCentre: 'pass' },
    enabled: { strokeCount: false, order: false, direction: true, spacing: true, offCentre: false },
    failed: [],
    hint: null,
    computedAt: '2026-10-05T12:01:00.000+08:00',
  });
  assert.ok(await store.getOtResult(rec.id));
  await store.deleteByChild('idb-child', { propagate: false });
});

section('recorder fire-and-forget');
testAsync('recordSubmission：skip 空；attemptNo 遞增；寫入 store', async () => {
  resetAttemptCountsForTests();
  const mem = memoryRecordStore(50);
  setRecordStoreForTests(mem);
  // 固定 child id，避免污染
  try {
    localStorage.setItem(CHILD_ID_KEY, 'rec-test-child');
  } catch {
    /* node 可能冇 localStorage — fake 唔理 */
  }
  const sessionId = newRecordSessionId();
  assert.equal(recordSubmission({
    rawStrokes: [],
    judged: judged(),
    mode: 'practice',
    levelId: 3,
    itemIdx: 0,
    char: '一',
    sessionId,
    canvas: { sizePx: 350, dpr: 1, grid: 'mi', inkWidthPx: 8 },
    orderFree: false,
    leniency: 1,
  }), null);

  const id1 = recordSubmission({
    rawStrokes: rawLine(),
    judged: judged('good'),
    mode: 'practice',
    levelId: 3,
    itemIdx: 0,
    char: '一',
    sessionId,
    canvas: { sizePx: 350, dpr: 1, grid: 'mi', inkWidthPx: 8 },
    orderFree: false,
    leniency: 1,
  });
  const id2 = recordSubmission({
    rawStrokes: rawLine(),
    judged: judged('poor'),
    mode: 'practice',
    levelId: 3,
    itemIdx: 0,
    char: '一',
    sessionId,
    canvas: { sizePx: 350, dpr: 1, grid: 'mi', inkWidthPx: 8 },
    orderFree: false,
    leniency: 1,
  });
  assert.ok(id1 && id2 && id1 !== id2);
  // 畀 microtask / promise 行完
  await new Promise((r) => setTimeout(r, 20));
  const rows = await mem.list({ childId: (await mem.get(id1!))!.record.childId, char: '一' });
  assert.ok(rows.length >= 2);
  const attempts = rows.map((r) => r.record.attemptNo).sort((a, b) => a - b);
  assert.deepEqual(attempts.slice(0, 2), [1, 2]);
  assert.ok(await mem.getOtResult(id1!));
  setRecordStoreForTests(null);
});

section('小朋友畫面規則（records）');
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
test('Practice / Battle 用 recordSubmission，唔 await、唔讀 list/render/judgement', () => {
  for (const f of ['PracticeMode.tsx', 'BattleScreen.tsx']) {
    const code = stripComments(readFileSync(join(srcDir, f), 'utf8'));
    assert.match(code, /recordSubmission\(/, f);
    assert.doesNotMatch(code, /await\s+recordSubmission/, f);
    assert.doesNotMatch(code, /appendDiagnosticsLog/, f);
    assert.doesNotMatch(code, /records\/(?:memoryStore|idbStore|buildRecord|renderRecord|types)/, f);
    assert.doesNotMatch(code, /\.list\s*\(|getOtResult|RenderRecord|openRecordStore/, f);
    assert.doesNotMatch(code, /\.judgement\b/, f);
  }
});
test('src/*.tsx 唔 import list/render 或讀 judgement（App 除外可開大人頁）', () => {
  for (const f of readdirSync(srcDir).filter((x) => x.endsWith('.tsx'))) {
    const code = stripComments(readFileSync(join(srcDir, f), 'utf8'));
    if (f === 'App.tsx') {
      // P1：大人樞紐 AdultHub（內含 Records）
      assert.match(code, /adult\/AdultHub/);
      continue;
    }
    assert.doesNotMatch(code, /renderRecord|Records|getOtResult|\.list\(/, f);
    assert.doesNotMatch(code, /\.judgement\b/, f);
  }
});
test('writing-log-schema.md 指向 backend 文件並記 otResults 偏差', () => {
  const md = readFileSync(join(here, '../../game-design/writing-log-schema.md'), 'utf8');
  assert.match(md, /writing-record-interface\.md/);
  assert.match(md, /otResults/);
});

await summary();
