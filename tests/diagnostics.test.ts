// 逐筆診斷 (src/diagnostics.ts) + 診斷記錄 (src/diagnosticsLog.ts) 測試：npm test
// 重點：診斷只係「記錄」，tier 一定同 scoreHandwriting 一樣。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { section, summary, test } from './harness.ts';
import { assessHandwriting } from '../src/diagnostics.ts';
import {
  DIAGNOSTICS_LOG_KEY,
  DIAGNOSTICS_LOG_MAX,
  appendDiagnosticsLog,
  clearDiagnosticsLog,
  readDiagnosticsLog,
  type DiagnosticsLogEntry,
  type StorageLike,
} from '../src/diagnosticsLog.ts';
import { mmahToCanvas, scoreHandwriting, type StrokePoints } from '../src/scoring.ts';
import { CUSTOM_GUIDES } from '../src/shapes.ts';

const require = createRequire(import.meta.url);
const dataDir = dirname(require.resolve('hanzi-writer-data/package.json'));
const ref = (c: string): StrokePoints[] =>
  mmahToCanvas((JSON.parse(readFileSync(join(dataDir, `${c}.json`), 'utf8')) as { medians: number[][][] }).medians);
const canvas = (s: StrokePoints[], scale = 0.8, dx = 30, dy = 30) =>
  s.map((st) => st.map((p) => ({ x: (p.x / 1024) * 350 * scale + dx, y: (p.y / 1024) * 350 * scale + dy })));
const R = (c: string) => canvas(ref(c));
const rev = (s: StrokePoints) => [...s].reverse();
const half = (s: StrokePoints): StrokePoints[] => {
  const m = Math.floor(s.length / 2);
  return [s.slice(0, m + 1), s.slice(m)];
};
const tap = (x: number, y: number): StrokePoints => [{ x, y }, { x: x + 4, y: y + 4 }, { x: x + 6, y }];
const diag = (user: StrokePoints[], c: string) => assessHandwriting(user, ref(c)).diagnostics;

section('1. 正確書寫 → 冇問題；位置 / 大小唔影響');
test('明 照抄：筆順啱、冇反向、冇多 / 少 / 斷 / 連', () => {
  const d = diag(R('明'), '明');
  assert.equal(d.refStrokeCount, 8);
  assert.equal(d.userStrokeCount, 8);
  assert.deepEqual(d.order.sequence, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(d.order.inversions, 0);
  assert.equal(d.order.correct, true);
  assert.deepEqual([d.reversed, d.missing, d.extra, d.split, d.joined, d.strayTaps], [[], [], [], [], [], []]);
});
test('學：縮細擺角落 / 放大 → 診斷一樣', () => {
  const a = diag(canvas(ref('學'), 0.8, 30, 30), '學');
  const b = diag(canvas(ref('學'), 0.3, 5, 200), '學');
  const c = diag(canvas(ref('學'), 1.3, -40, -20), '學');
  for (const x of [b, c]) {
    assert.deepEqual(x.order, a.order);
    assert.deepEqual([x.reversed, x.missing, x.extra], [a.reversed, a.missing, a.extra]);
  }
});

section('2. 筆順');
test('十 先直後橫 → inversions 1，第 1、2 筆次序錯', () => {
  const t = R('十');
  const d = diag([t[1], t[0]], '十');
  assert.deepEqual(d.order.sequence, [2, 1]);
  assert.equal(d.order.inversions, 1);
  assert.equal(d.order.correct, false);
  assert.deepEqual(d.order.outOfOrder, [1, 2]);
});
test('學 全部倒序 → inversions 120 (16×15/2)', () => {
  const d = diag([...R('學')].reverse(), '學');
  assert.equal(d.order.inversions, 120);
  assert.equal(d.order.mae, 8);
});
test('田 先寫中間十字 → 標記第 1–5 筆次序', () => {
  const t = R('田');
  const d = diag([t[3], t[4], t[0], t[1], t[2]], '田');
  assert.ok(d.order.inversions > 0);
  assert.deepEqual(d.order.outOfOrder, [1, 2, 3, 4, 5]);
});

section('3. 運筆方向');
test('十 橫畫右至左 → reversed [1]', () => {
  const t = R('十');
  assert.deepEqual(diag([rev(t[0]), t[1]], '十').reversed, [1]);
});
test('十 直畫下至上 → reversed [2]', () => {
  const t = R('十');
  assert.deepEqual(diag([t[0], rev(t[1])], '十').reversed, [2]);
});
test('三 全部右至左 → reversed [1,2,3]', () => {
  assert.deepEqual(diag(R('三').map(rev), '三').reversed, [1, 2, 3]);
});
test('短點反方向唔報 (學 第 1 筆點)', () => {
  const t = R('學');
  const d = diag([rev(t[0]), ...t.slice(1)], '學');
  assert.ok(!d.reversed.includes(1));
});

section('4. 多筆 / 少筆 (邊一筆)');
test('大 寫成 太 → extra [4] (多咗嗰點)', () => {
  assert.deepEqual(diag(R('太'), '大').extra, [4]);
});
test('書 少最後一橫 → missing [10]', () => {
  assert.deepEqual(diag(R('書').slice(0, -1), '書').missing, [10]);
});
test('十 少咗直畫 → missing [2]', () => {
  assert.deepEqual(diag([R('十')[0]], '十').missing, [2]);
});

section('5. 誤觸 / 斷筆 / 連筆');
test('口 + 角落誤觸 → strayTaps [4]，唔當多筆', () => {
  const d = diag([...R('口'), tap(340, 340)], '口');
  assert.deepEqual(d.strayTaps, [4]);
  assert.deepEqual(d.extra, []);
  assert.equal(d.userStrokeCount, 4);
});
test('口 橫折斷兩段 → split [{ref 2, user [2,3]}]，冇 missing / extra', () => {
  const t = R('口');
  const d = diag([t[0], ...half(t[1]), t[2]], '口');
  assert.deepEqual(d.split, [{ ref: 2, user: [2, 3] }]);
  assert.deepEqual([d.missing, d.extra], [[], []]);
  assert.equal(d.order.inversions, 0);
});
test('日 每筆斷兩段 → 4 個 split', () => {
  const d = diag(R('日').flatMap(half), '日');
  assert.equal(d.split.length, 4);
  assert.deepEqual(d.split.map((x) => x.ref), [1, 2, 3, 4]);
});
test('口 一筆過連寫 → joined [{user 1, ref [1,2,3]}]', () => {
  const d = diag([R('口').flat()], '口');
  assert.deepEqual(d.joined, [{ user: 1, ref: [1, 2, 3] }]);
  assert.deepEqual(d.missing, []);
});

section('6. 診斷唔改 tier');
test('assessHandwriting tier / distance 同 scoreHandwriting 完全一樣', () => {
  const cases: [StrokePoints[], string][] = [
    [R('明'), '明'],
    [[R('十')[1], R('十')[0]], '十'],
    [R('三').map(rev), '三'],
    [R('太'), '大'],
    [R('十'), '二'],
    [[...R('口'), tap(340, 340)], '口'],
    [R('日').flatMap(half), '日'],
    [[R('口').flat()], '口'],
    [[[{ x: 10, y: 10 }, { x: 300, y: 200 }, { x: 40, y: 290 }]], '學'],
  ];
  for (const [u, c] of cases) {
    const a = assessHandwriting(u, ref(c));
    const s = scoreHandwriting(u, ref(c));
    assert.equal(a.tier, s.tier, c);
    assert.equal(a.distance, s.distance, c);
  }
});
test('筆順錯 / 反方向本身唔會令 tier 變差 (十 先直後橫仍然 good)', () => {
  const t = R('十');
  assert.equal(assessHandwriting([t[1], t[0]], ref('十')).tier, 'good');
});
test('幾何圖形 (orderFree) → 唔評筆順', () => {
  const g = CUSTOM_GUIDES['shape:circle'];
  const d = assessHandwriting(g.strokes.map((s) => s.map((p) => ({ x: p.x * 300, y: p.y * 300 }))), g.strokes, { orderFree: true }).diagnostics;
  assert.equal(d.order.applicable, false);
  assert.deepEqual(d.perStroke, []);
});
test('診斷可以 JSON 化 (冇 Infinity / NaN)', () => {
  const d = diag(R('學'), '學');
  assert.deepEqual(JSON.parse(JSON.stringify(d)), d);
});

section('7. 診斷記錄 (localStorage)');
class MemStorage implements StorageLike {
  data = new Map<string, string>();
  quota = Infinity;
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) {
    if (v.length > this.quota) throw new Error('QuotaExceededError');
    this.data.set(k, v);
  }
  removeItem(k: string) { this.data.delete(k); }
}
const entry = (target: string, i = 0): DiagnosticsLogEntry => ({
  at: new Date(Date.UTC(2026, 9, 5, 0, 0, i)).toISOString(),
  mode: 'practice',
  levelId: 3,
  target,
  tier: 'good',
  diagnostics: diag(R(target), target),
});
test('寫入 / 讀返', () => {
  const st = new MemStorage();
  assert.equal(appendDiagnosticsLog(entry('十'), st), true);
  assert.equal(appendDiagnosticsLog(entry('口'), st), true);
  assert.deepEqual(readDiagnosticsLog(st).map((e) => e.target), ['十', '口']);
  assert.ok(st.getItem(DIAGNOSTICS_LOG_KEY));
});
test(`最多保留 ${DIAGNOSTICS_LOG_MAX} 條 (舊嘅刪走)`, () => {
  const st = new MemStorage();
  const e = entry('十');
  st.setItem(DIAGNOSTICS_LOG_KEY, JSON.stringify(Array.from({ length: DIAGNOSTICS_LOG_MAX }, (_, i) => ({ ...e, levelId: i }))));
  appendDiagnosticsLog({ ...e, target: '口' }, st);
  const log = readDiagnosticsLog(st);
  assert.equal(log.length, DIAGNOSTICS_LOG_MAX);
  assert.equal(log[log.length - 1].target, '口');
  assert.equal(log[0].levelId, 1);
});
test('壞資料 / 冇 localStorage / 空間唔夠 → 唔會 throw', () => {
  const st = new MemStorage();
  st.setItem(DIAGNOSTICS_LOG_KEY, '{not json');
  assert.deepEqual(readDiagnosticsLog(st), []);
  assert.equal(appendDiagnosticsLog(entry('十'), null), false);
  assert.deepEqual(readDiagnosticsLog(null), []);
  const small = new MemStorage();
  for (let i = 0; i < 6; i++) appendDiagnosticsLog(entry('十', i), small);
  small.quota = small.getItem(DIAGNOSTICS_LOG_KEY)!.length; // 再加一條就爆
  assert.equal(appendDiagnosticsLog(entry('口'), small), true); // 自動減半保留最新
  assert.equal(readDiagnosticsLog(small).at(-1)!.target, '口');
  clearDiagnosticsLog(small);
  assert.deepEqual(readDiagnosticsLog(small), []);
});

summary();
