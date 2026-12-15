// Round 6 (test-report-6) 修正測試
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import 'fake-indexeddb/auto';
import { test, testAsync, section, summary } from './harness.ts';
import { openRecordStore, safeIndexedDB } from '../src/records/idbStore.ts';
import { createLoadGuard, otImpactLabel, resolveStoreKind, storageNotice } from '../src/adult/recordsView.ts';
import {
  createGuardedLongPress,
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


section('1. indexedDB getter 拋錯 → 記憶體 store + 提示（唔白屏）');
test('safeIndexedDB：正常環境有 factory', () => {
  const f = safeIndexedDB();
  assert.ok(f);
  assert.equal(typeof f!.open, 'function');
});
test('safeIndexedDB：getter 拋 SecurityError → null（唔拋出）', () => {
  const g = globalThis as { indexedDB?: IDBFactory };
  const prev = g.indexedDB;
  Object.defineProperty(g, 'indexedDB', {
    configurable: true,
    enumerable: true,
    get() {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    },
  });
  try {
    assert.equal(safeIndexedDB(), null);
    const lazy = openRecordStore({ defer: () => {} });
    assert.equal(lazy.kind, 'memory');
    assert.ok(storageNotice(lazy.kind));
  } finally {
    Object.defineProperty(g, 'indexedDB', { configurable: true, enumerable: true, writable: true, value: prev });
  }
});
testAsync('openRecordStore：getter 拋錯 → ready() 係 memory + storageNotice', async () => {
  const g = globalThis as { indexedDB?: IDBFactory };
  const prev = g.indexedDB;
  Object.defineProperty(g, 'indexedDB', {
    configurable: true,
    enumerable: true,
    get() {
      throw new DOMException('The operation is insecure.', 'SecurityError');
    },
  });
  try {
    const lazy = openRecordStore({ defer: (fn) => fn() });
    assert.equal(lazy.kind, 'memory');
    assert.equal(await resolveStoreKind(lazy), 'memory');
    assert.ok(storageNotice(await resolveStoreKind(lazy)));
    await lazy.ready();
  } finally {
    Object.defineProperty(g, 'indexedDB', { configurable: true, enumerable: true, writable: true, value: prev });
  }
});
test('idbStore 用 safeIndexedDB；recorder 唔直接讀 indexedDB', () => {
  const idb = src('records/idbStore.ts');
  assert.match(idb, /safeIndexedDB/);
  assert.match(idb, /catch\s*\{/);
  assert.doesNotMatch(idb, /opts\.factory !== undefined \? opts\.factory : \(\(globalThis/);
  assert.doesNotMatch(src('records/recorder.ts'), /indexedDB/);
});


section('2. 紀錄篩選競態：忽略過期回應 + 篩選改就重置分頁');
test('createLoadGuard：begin 令舊 seq 過期', () => {
  const g = createLoadGuard();
  const a = g.begin();
  assert.equal(g.isCurrent(a), true);
  const b = g.begin();
  assert.equal(g.isCurrent(a), false);
  assert.equal(g.isCurrent(b), true);
  assert.equal(g.current(), b);
});
testAsync('模擬慢查詢：後發篩選先返 → 舊回應唔應套用', async () => {
  const g = createLoadGuard();
  const results: string[] = [];
  const apply = (seq: number, label: string) => {
    if (g.isCurrent(seq)) results.push(label);
  };
  // 第一次：慢
  const seq1 = g.begin();
  const slow = new Promise<void>((resolve) => {
    setTimeout(() => {
      apply(seq1, 'old-filter');
      resolve();
    }, 30);
  });
  // 第二次：快
  const seq2 = g.begin();
  apply(seq2, 'new-filter');
  await slow;
  assert.deepEqual(results, ['new-filter']);
});
test('Records.tsx：reload 用 loadGuard；篩選改會清空 rows / 重設 hasMore / 清 selected', () => {
  const s = src('adult/Records.tsx');
  assert.match(s, /createLoadGuard/);
  assert.match(s, /loadGuard\.begin\(/);
  assert.match(s, /loadGuard\.isCurrent\(/);
  assert.match(s, /setRows\(\[\]\)/);
  assert.match(s, /setHasMore\(false\)/);
  assert.match(s, /setSelectedId\(null\)/);
});


section('3. blur 後第二隻手指唔可以開大人閘');
test('報告重現：A 撳住 → reset(blur) → A 唔放手 → B 撳 3.5 秒 → 唔開', () => {
  const { t, g, opened } = setup();
  press(g, finger(1));
  t.advance(1000);
  g.reset(); // window blur / visibilitychange
  assert.equal(g.isHolding(), false);
  // A 仍然喺 active（唔放手）；B 再撳
  assert.equal(press(g, finger(2, 70, 20, { isPrimary: false })), false);
  t.advance(3500);
  assert.equal(opened(), 0);
  assert.equal(g.lastCancelReason(), 'multi-touch');
});
test('blur 後要 A、B 全部放手，先可以重新長撳開閘', () => {
  const { t, g, opened } = setup();
  press(g, finger(1));
  t.advance(500);
  g.reset();
  press(g, finger(2, 70, 20, { isPrimary: false }));
  t.advance(3500);
  assert.equal(opened(), 0);
  g.anyPointerUp(1);
  g.anyPointerUp(2);
  // 全部放手後可以再開
  assert.equal(press(g, finger(3, 50, 20, { isPrimary: true })), true);
  t.advance(3000);
  assert.equal(opened(), 1);
});
test('blur 時冇手指 → 唔會永遠封鎖', () => {
  const { t, g, opened } = setup();
  g.reset();
  assert.equal(press(g, finger(1)), true);
  t.advance(3000);
  assert.equal(opened(), 1);
});


section('4. 大人設定「最後更改」用香港時間');
test('AdultSettings 用 formatHkDateTime，唔用 toLocaleString', () => {
  const s = src('adult/AdultSettings.tsx');
  assert.match(s, /formatHkDateTime\(/);
  assert.match(s, /香港時間/);
  assert.doesNotMatch(s, /toLocaleString\(/);
});


section('5. 紀錄 OT 標籤：一律只作提示（唔再降級 / 拒收）');
test('otImpactLabel：普通 / 困難 failed → 只作提示，冇改評級', () => {
  assert.equal(
    otImpactLabel('direction', { failed: ['direction'], advisory: [], difficulty: 'normal' }),
    '只作提示，冇改評級',
  );
  assert.equal(
    otImpactLabel('direction', { failed: ['direction'], advisory: [], difficulty: 'hard' }),
    '只作提示，冇改評級',
  );
});
test('otImpactLabel：任何 shapeTier + failed → 都係只作提示（唔再「因此…」）', () => {
  for (const d of ['normal', 'hard'] as const) {
    for (const st of ['good', 'okay', 'poor'] as const) {
      assert.equal(
        otImpactLabel('direction', { failed: ['direction'], difficulty: d, shapeTier: st }),
        '只作提示，冇改評級',
        `${d}/${st}`,
      );
    }
  }
  assert.doesNotMatch(
    otImpactLabel('direction', { failed: ['direction'], difficulty: 'normal', shapeTier: 'good' }) ?? '',
    /因此/,
  );
});
test('otImpactLabel：advisory → 只作提示，冇改評級；通過 → null', () => {
  assert.equal(
    otImpactLabel('spacing', { failed: [], advisory: ['spacing'], difficulty: 'normal' }),
    '只作提示，冇改評級',
  );
  assert.equal(otImpactLabel('spacing', { failed: [], advisory: [], difficulty: 'normal' }), null);
});
test('otImpactLabel：同時喺 failed 同 advisory → 一樣只作提示', () => {
  assert.equal(
    otImpactLabel('spacing', { failed: ['spacing'], advisory: ['spacing'], difficulty: 'hard' }),
    '只作提示，冇改評級',
  );
});
test('Records.tsx 冇「影響評語」／「因此降為一般」／「因此要寫過」；用 otImpactLabel', () => {
  const s = src('adult/Records.tsx');
  assert.doesNotMatch(s, /影響評語|因此降為一般|因此要寫過/);
  assert.match(s, /otImpactLabel/);
});

void summary();
