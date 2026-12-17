// 香港筆順覆蓋 (src/hkStrokeOrder.ts + src/data/hkStrokeOrder.json) 測試：npm test
// - 資料合法 (排列 / 範圍 / 狀態)
// - 字庫每個字都有核實紀錄；覆蓋字一定標記 edb-diff
// - 覆蓋真係套用到「示範動畫 loader」同「評分標準 getReference」(同一份資料)
// - 幾何地標 (唔依賴 EDB 資料)：例如「學」第 1 筆喺中間、艹 先橫後豎、飯/聽 撇由右向左
// - 冇 EDB 資料 / 動畫入 repo
// HK_STROKE_STRICT=1 npm test → 要求全部字 OT 已確認 (verified)
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { section, summary, test } from './harness.ts';
import {
  HK_STROKE_DATA,
  applyHkOverride,
  bundledGlyph,
  hasHkOverride,
  validateHkEntry,
  type CharJson,
} from '../src/hkStrokeOrder.ts';
import { LEVELS } from '../src/levels.ts';
import { CUSTOM_GUIDES } from '../src/shapes.ts';
import { BANK_CHARACTERS } from '../src/islands/01-structure-dojo/cutZones.ts';
import { mmahToCanvas, scoreHandwriting, strokeLength, type StrokePoints } from '../src/scoring.ts';
import { assessHandwriting } from '../src/diagnostics.ts';

const require = createRequire(import.meta.url);
const dataDir = dirname(require.resolve('hanzi-writer-data/package.json'));
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mmah = (c: string): CharJson => JSON.parse(readFileSync(join(dataDir, `${c}.json`), 'utf8')) as CharJson;
const hk = (c: string): CharJson => applyHkOverride(c, bundledGlyph(c) ?? mmah(c));
const canvasStrokes = (j: CharJson): StrokePoints[] => mmahToCanvas(j.medians);

const appChars = [...new Set(LEVELS.flatMap((l) => l.items))].filter((c) => !(c in CUSTOM_GUIDES));
const entries = HK_STROKE_DATA.chars;
const overridden = Object.keys(entries).filter((c) => hasHkOverride(entries[c]));

// ---- 幾何小工具 (canvas 座標，y 向下) ----
const first = (s: StrokePoints) => s[0];
const last = (s: StrokePoints) => s[s.length - 1];
const isHorizontal = (s: StrokePoints) => Math.abs(last(s).x - first(s).x) > Math.abs(last(s).y - first(s).y);
const isVertical = (s: StrokePoints) => !isHorizontal(s);
const rightToLeft = (s: StrokePoints) => last(s).x < first(s).x;
const cx = (s: StrokePoints) => s.reduce((a, p) => a + p.x, 0) / s.length;
function relX(strokes: StrokePoints[], k: number[]): number {
  const xs = strokes.flat().map((p) => p.x);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  return k.reduce((a, i) => a + (cx(strokes[i - 1]) - x0) / (x1 - x0), 0) / k.length;
}

section('1. 資料合法');
test('每個 entry 嘅 order / reverse / status 合法', () => {
  for (const [c, e] of Object.entries(entries)) {
    const base = bundledGlyph(c) ?? (existsSync(join(dataDir, `${c}.json`)) ? mmah(c) : null);
    if (!base) {
      assert.ok(!hasHkOverride(e), `${c} 冇基礎字形但有覆蓋`);
      continue;
    }
    assert.deepEqual(validateHkEntry(e, base.medians.length), [], c);
    assert.ok(['pending-ot', 'verified', 'unsure'].includes(e.status), `${c} status`);
    assert.ok(['edb-same', 'edb-same-weak', 'edb-diff', 'no-edb'].includes(e.auto), `${c} auto`);
  }
});
test('覆蓋字一定係自動比對 edb-diff 或者 OT 已確認，而且有說明', () => {
  for (const c of overridden) {
    assert.ok(entries[c].auto === 'edb-diff' || entries[c].status === 'verified', `${c}：有覆蓋但冇 edb-diff / verified`);
    assert.ok((entries[c].note ?? '').length > 5, `${c} 冇 note`);
  }
});
test('自動比對 edb-diff 嘅字一定有覆蓋 (除非 OT 確認唔使改)', () => {
  for (const c of Object.keys(entries).filter((k) => entries[k].auto === 'edb-diff')) {
    assert.ok(hasHkOverride(entries[c]) || entries[c].status === 'verified', c);
  }
});
test('2026-10 自動比對搵到嘅 16 個字已覆蓋 (或 OT 已確認)', () => {
  for (const c of '學贏葉藍藥貓快動童龜體飯聽花警遊') {
    assert.ok(hasHkOverride(entries[c]) || entries[c].status === 'verified', c);
  }
});

section('2. 每個字都有核實紀錄 (OT 工具標記)');
test(`字庫 ${appChars.length} 個字全部有 hkStrokeOrder entry`, () => {
  const missing = appChars.filter((c) => !entries[c]);
  assert.deepEqual(missing, []);
});
test('hkStrokeOrder 冇多餘 (唔喺字庫或結構島字庫) 嘅字', () => {
  const allowed = new Set([...appChars, ...BANK_CHARACTERS.map((c) => c.char)]);
  assert.deepEqual(Object.keys(entries).filter((c) => !allowed.has(c)), []);
});
{
  const pending = appChars.filter((c) => entries[c]?.status !== 'verified');
  const pendingOverride = overridden.filter((c) => entries[c].status !== 'verified');
  console.log(`      OT 未確認：${pending.length} 字 (其中覆蓋字 ${pendingOverride.length}：${pendingOverride.join('')})`);
  if (process.env.HK_STROKE_STRICT === '1') {
    test('[strict] 全部字已經 OT 確認 (verified)', () => assert.deepEqual(pending, []));
  }
}

section('3. 覆蓋套用到示範動畫 + 評分標準 (同一份資料)');
test('花 / 警 / 遊 用內置 AnimCJK 字形 (8 / 20 / 13 筆)', () => {
  assert.equal(hk('花').medians.length, 8);
  assert.equal(hk('警').medians.length, 20);
  assert.equal(hk('遊').medians.length, 13);
  for (const c of ['花', '警', '遊']) {
    const j = hk(c);
    assert.equal(j.strokes.length, j.medians.length);
    assert.notEqual(j.medians.length, mmah(c).medians.length, `${c} 筆數應同 MMAH 唔同`);
  }
});
test('説：內置 AnimCJK 繁體字形 (14 筆)', () => {
  const base = bundledGlyph('説');
  assert.ok(base);
  assert.equal(applyHkOverride('説', base).strokes.length, 14);
});
test('冇覆蓋嘅字原封不動', () => {
  for (const c of ['十', '口', '明', '媽', '讀']) {
    const j = mmah(c);
    assert.equal(applyHkOverride(c, j), j, c);
  }
});
test('重排時 strokes 同 medians 一齊郁', () => {
  const base = mmah('學');
  const o = hk('學');
  const order = entries['學'].order!;
  order.forEach((k, i) => {
    assert.equal(o.strokes[i], base.strokes[k - 1]);
    assert.deepEqual(o.medians[i], base.medians[k - 1]);
  });
});
test('getReference (評分) 同 hanziWriterLoader (示範) 都用香港次序', async () => {
  // 模擬 CDN：由 node_modules 讀 hanzi-writer-data
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL) => {
    const c = decodeURIComponent(String(url).split('/').pop()!.replace('.json', ''));
    const p = join(dataDir, `${c}.json`);
    return new Response(existsSync(p) ? readFileSync(p, 'utf8') : '{}', { status: existsSync(p) ? 200 : 404 });
  }) as typeof fetch;
  try {
    const { getReference, hanziWriterLoader } = await import('../src/strokeData.ts');
    for (const c of ['學', '飯', '花', '遊', '十']) {
      const ref = await getReference(c);
      assert.deepEqual(ref.strokes, canvasStrokes(hk(c)), `${c} getReference`);
      const demo = await new Promise<CharJson>((res, rej) => hanziWriterLoader(c, res, rej));
      assert.deepEqual(demo.medians, hk(c).medians, `${c} demo loader`);
      assert.deepEqual(demo.strokes, hk(c).strokes, `${c} demo strokes`);
    }
  } finally {
    globalThis.fetch = realFetch;
  }
});

section('4. 幾何地標 (香港筆順，唔依賴 EDB 資料)');
test('學：第 1–4 筆喺中間 (先中間後兩旁)', () => {
  const s = canvasStrokes(hk('學'));
  const r = relX(s, [1, 2, 3, 4]);
  assert.ok(r > 0.35 && r < 0.65, `relX=${r}`);
  assert.ok(relX(s, [5, 6, 7, 8]) < 0.35, '第 5–8 筆喺左');
});
test('贏：下半部先中間 (7–13)、再左 (14–17)、後右 (18–20)', () => {
  const s = canvasStrokes(hk('贏'));
  const mid = relX(s, [7, 8, 9, 10, 11, 12, 13]);
  const left = relX(s, [14, 15, 16, 17]);
  const right = relX(s, [18, 19, 20]);
  assert.ok(left < mid && mid < right, `${left} ${mid} ${right}`);
});
for (const c of ['葉', '藍', '藥', '花', '警', '英', '茶', '菜']) {
  test(`${c}：艹 = 橫、豎、橫、豎`, () => {
    const s = canvasStrokes(hk(c));
    assert.ok(isHorizontal(s[0]) && isVertical(s[1]) && isHorizontal(s[2]) && isVertical(s[3]));
  });
}
test('貓：右上艹 (第 8–11 筆) = 橫、豎、橫、豎', () => {
  const s = canvasStrokes(hk('貓'));
  assert.ok(isHorizontal(s[7]) && isVertical(s[8]) && isHorizontal(s[9]) && isVertical(s[10]));
});
test('快：忄 第 2 筆係長豎 (點、豎、點)', () => {
  const s = canvasStrokes(hk('快'));
  assert.ok(strokeLength(s[1]) > 2 * strokeLength(s[0]) && strokeLength(s[1]) > 2 * strokeLength(s[2]));
});
test('動：「土」形 第 7–9 筆 = 橫、豎、橫', () => {
  const s = canvasStrokes(hk('動'));
  assert.ok(isHorizontal(s[6]) && isVertical(s[7]) && isHorizontal(s[8]));
});
test('童：底部「土」形 第 10–12 筆 = 橫、豎、橫', () => {
  const s = canvasStrokes(hk('童'));
  assert.ok(isHorizontal(s[9]) && isVertical(s[10]) && isHorizontal(s[11]));
});
test('龜：第 7、8 筆對調', () => {
  const base = mmah('龜').medians;
  const o = hk('龜').medians;
  assert.deepEqual(o[6], base[7]);
  assert.deepEqual(o[7], base[6]);
});
test('體：「骨」內部 第 3 筆短橫 (左至右)、第 4 筆豎', () => {
  const s = canvasStrokes(hk('體'));
  assert.ok(isHorizontal(s[2]) && !rightToLeft(s[2]) && isVertical(s[3]));
});
test('飯：第 9 筆 (反 嘅平撇) 由右向左', () => {
  assert.ok(rightToLeft(canvasStrokes(hk('飯'))[8]));
  assert.ok(!rightToLeft(canvasStrokes(mmah('飯'))[8]), 'MMAH 原本方向相反');
});
test('聽：第 7 筆 (耳內短筆／由右向左) 由右向左', () => {
  assert.ok(rightToLeft(canvasStrokes(hk('聽'))[6]));
  assert.ok(!rightToLeft(canvasStrokes(mmah('聽'))[6]), 'MMAH 原本方向相反');
});
test('花：第 7 筆 (匕 嘅撇) 由右向左', () => {
  assert.ok(rightToLeft(canvasStrokes(hk('花'))[6]));
});

section('5. 評分 / 診斷用香港標準');
test('全部覆蓋字：照香港標準抄 → good', () => {
  for (const c of overridden) {
    const ref = canvasStrokes(hk(c));
    const user = ref.map((s) => s.map((p) => ({ x: (p.x / 1024) * 300 + 20, y: (p.y / 1024) * 300 + 20 })));
    assert.equal(scoreHandwriting(user, ref).tier, 'good', c);
  }
});
test('照香港次序寫 → 筆順正確；照 MMAH (內地) 次序寫 → 標記筆順錯 (tier 不變)', () => {
  for (const c of ['學', '葉', '快', '動', '童', '龜', '贏']) {
    const ref = canvasStrokes(hk(c));
    const hkUser = ref.map((s) => s.map((p) => ({ x: p.x * 0.3 + 10, y: p.y * 0.3 + 10 })));
    const mmahUser = canvasStrokes(mmah(c)).map((s) => s.map((p) => ({ x: p.x * 0.3 + 10, y: p.y * 0.3 + 10 })));
    const a = assessHandwriting(hkUser, ref);
    const b = assessHandwriting(mmahUser, ref);
    assert.equal(a.diagnostics.order.inversions, 0, `${c} HK`);
    assert.ok(b.diagnostics.order.inversions > 0, `${c} MMAH 次序應被標記`);
    assert.equal(a.tier, 'good');
    assert.equal(b.tier, 'good', `${c}：筆順只入診斷，唔改 tier`);
  }
});
test('飯 / 聽：照 MMAH 方向寫嗰筆 → 診斷標記反方向', () => {
  for (const [c, k] of [['飯', 9], ['聽', 7]] as const) {
    const ref = canvasStrokes(hk(c));
    const user = canvasStrokes(mmah(c));
    const d = assessHandwriting(user, ref).diagnostics;
    assert.ok(d.reversed.includes(k), `${c} reversed=${d.reversed}`);
  }
});

section('6. 唔可以將 EDB 資料 / 動畫放入 app');
test('src / public / tests / scripts 冇 EDB 動畫檔或資料', () => {
  const banned = /EmbziciwebRes|stkdemo|cjs\.Tween|createjs/i;
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) {
        if (f === 'edb-cache') hits.push(p);
        else walk(p);
      } else if (/\.(ts|tsx|js|mjs|json|html|md|txt|css)$/.test(f) && !p.endsWith('hkStrokeOrder.test.ts')) {
        if (banned.test(readFileSync(p, 'utf8'))) hits.push(p);
      }
    }
  };
  for (const d of ['src', 'public', 'tests', 'scripts']) if (existsSync(join(root, d))) walk(join(root, d));
  assert.ok(!existsSync(join(root, 'edb-cache')), 'project 唔應該有 edb-cache');
  assert.deepEqual(hits, []);
});

summary();
