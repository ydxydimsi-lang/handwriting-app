// 戰鬥模式嚴格 OT 判定測試：npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { test, section, summary } from './harness.ts';
import { NEAT_REWRITE_DISTANCE } from '../src/battleStrict.ts';
import { LEVEL1_SHAPES, LEVEL3_CHARS, LEVEL4_CHARS, LEVEL5_CHARS, LEVEL6_CHARS } from '../src/characters.ts';
import { CUSTOM_GUIDES } from '../src/shapes.ts';
import { applyHkOverride, bundledGlyph, type CharJson } from '../src/hkStrokeOrder.ts';
import { judgeHandwriting } from '../src/judge.ts';
import { resolveCheckConfig } from '../src/otChecks.ts';
import { mmahToCanvas, type StrokePoints } from '../src/scoring.ts';

const require = createRequire(import.meta.url);
const dataDir = dirname(require.resolve('hanzi-writer-data/package.json'));

const B = 320;
const DEF = resolveCheckConfig();

function loadRef(char: string): StrokePoints[] {
  const local = bundledGlyph(char);
  const raw: CharJson = local ?? JSON.parse(readFileSync(join(dataDir, `${char}.json`), 'utf8')) as CharJson;
  const final = applyHkOverride(char, raw);
  return mmahToCanvas(final.medians);
}

function toBoard(strokes: StrokePoints[], boardSize = B): StrokePoints[] {
  return strokes.map((s) => s.map((p) => ({ x: (p.x / 1024) * boardSize, y: (p.y / 1024) * boardSize })));
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function jitter(strokes: StrokePoints[], amount: number, seed: number): StrokePoints[] {
  const r = rng(seed);
  return strokes.map((s) => {
    const dense: StrokePoints = [];
    for (let i = 1; i < s.length; i++) {
      for (let k = 0; k < 6; k++) {
        const t = k / 6;
        dense.push({ x: s[i - 1].x + (s[i].x - s[i - 1].x) * t, y: s[i - 1].y + (s[i].y - s[i - 1].y) * t });
      }
    }
    dense.push(s[s.length - 1]);
    const ox = (r() - 0.5) * amount * 2;
    const oy = (r() - 0.5) * amount * 2;
    return dense.map((p) => ({
      x: p.x + ox + (r() - 0.5) * amount * 0.6,
      y: p.y + oy + (r() - 0.5) * amount * 0.6,
    }));
  });
}

const UNIQUE_CHARS = [...new Set([...LEVEL3_CHARS, ...LEVEL4_CHARS, ...LEVEL5_CHARS, ...LEVEL6_CHARS])];

section('(a) LEVEL3–6 完全照抄全部過關');
test(`所有 ${UNIQUE_CHARS.length} 個字完全照抄 battle.pass === true`, () => {
  const failures: string[] = [];
  for (const ch of UNIQUE_CHARS) {
    const ref = loadRef(ch);
    const res = judgeHandwriting(toBoard(ref), ref, {
      boardSize: B,
      difficulty: 'normal',
      enabled: DEF,
      mode: 'battle',
    });
    if (!res.battle?.pass) {
      failures.push(`${ch}: tier=${res.tier}, fault=${res.battle?.fault}, d=${res.distance.toFixed(3)}`);
    }
  }
  assert.deepEqual(failures, [], `照抄失敗:\n${failures.join('\n')}`);
});

section('(b) ±6px 手震寬容度 (>= 95%)');
test('LEVEL3–6 各字 6px 隨機手震通過率 >= 95%', () => {
  let passCount = 0;
  const failures: string[] = [];
  UNIQUE_CHARS.forEach((ch, idx) => {
    const ref = loadRef(ch);
    const user = jitter(toBoard(ref), 6, 1000 + idx);
    const res = judgeHandwriting(user, ref, {
      boardSize: B,
      difficulty: 'normal',
      enabled: DEF,
      mode: 'battle',
    });
    if (res.battle?.pass) passCount++;
    else failures.push(`${ch}(fault=${res.battle?.fault}, tier=${res.tier}, d=${res.distance.toFixed(3)})`);
  });
  const pct = (passCount / UNIQUE_CHARS.length) * 100;
  console.log(`  [jitter ±6px] ${passCount}/${UNIQUE_CHARS.length} (${pct.toFixed(1)}%)`);
  if (failures.length > 0) console.log(`  [jitter failures] ${failures.join(', ')}`);
  assert.ok(pct >= 95, `通過率 ${pct.toFixed(1)}% < 95%`);
});

section('(c) 混淆字 / 筆畫長短互換');
test('「士」寫成「土」→ 不過關', () => {
  const target = loadRef('士');
  const wrong = toBoard(loadRef('土'));
  const res = judgeHandwriting(wrong, target, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
  assert.equal(res.battle?.pass, false, `預期不過關，實際=${JSON.stringify(res.battle)}`);
});

test('「未」上橫寫長、下橫寫短（寫成「末」形態）→ 不過關', () => {
  // 備註：hanzi-writer-data 原生「末」首兩橫長度比僅 610.8/445.2 ≈ 1.37（低於 lengthFlipUserRatio 1.45）；
  // 將「末」第一橫略拉長至 1.15x（比 ≈ 1.58）模擬明顯上長下短錯字。
  const target = loadRef('未');
  const scaleFirst = toBoard(loadRef('末')).map((st, idx) => {
    if (idx !== 0) return st;
    const cx = st.reduce((a, p) => a + p.x, 0) / st.length;
    return st.map((p) => ({ x: cx + (p.x - cx) * 1.15, y: p.y }));
  });
  const res = judgeHandwriting(scaleFirst, target, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
  assert.equal(res.battle?.pass, false, `預期不過關，實際=${JSON.stringify(res.battle)}`);
  assert.equal(res.battle?.fault, 'length');
});

section('(d) 漏筆／多筆');
test('「明」漏寫最後一筆 → fault = missing', () => {
  const ref = loadRef('明');
  const missing = toBoard(ref).slice(0, -1);
  const res = judgeHandwriting(missing, ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
  assert.equal(res.battle?.pass, false);
  assert.equal(res.battle?.fault, 'missing');
});

test('「明」多寫一筆 → fault = extra 且不過關', () => {
  const ref = loadRef('明');
  const board = toBoard(ref);
  const extra = [...board, board[0].map((p) => ({ x: p.x + 2, y: p.y + 2 }))];
  const res = judgeHandwriting(extra, ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
  assert.equal(res.battle?.pass, false);
  assert.equal(res.battle?.fault, 'extra');
});

section('(e) 部件散開 / 間距錯誤');
test('「明／村」左右部件對稱拉開 30% → fault = spacing', () => {
  for (const ch of ['明', '村']) {
    const ref = loadRef(ch);
    const board = toBoard(ref);
    const xs = board.flat().map((p) => p.x);
    const w = Math.max(...xs) - Math.min(...xs);
    const cx = (s: StrokePoints) => s.reduce((a, p) => a + p.x, 0) / s.length;
    const shifted = board.map((s) => {
      const off = ((cx(s) < B / 2 ? 0 : 1) - 0.5) * 0.3 * w;
      return s.map((p) => ({ x: p.x + off, y: p.y }));
    });
    const res = judgeHandwriting(shifted, ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
    assert.equal(res.battle?.pass, false, `${ch} 應該不過關`);
    assert.equal(res.battle?.fault, 'spacing', `${ch} fault=${res.battle?.fault}`);
    assert.equal(res.battle?.hint, '各部分不要太開或太擠', `${ch} hint=${res.battle?.hint}`);
  }
});

section('(f) 一般 (okay) 練習照過，戰鬥要重寫 (neat)');
test('練習 tier=okay + battle=null；同字喺戰鬥 fault=neat + pass=false', () => {
  const ref = loadRef('王');
  const base = toBoard(ref);
  let sample: StrokePoints[] | null = null;
  // 搵一個練習計分屬於 okay (distance > NEAT_REWRITE_DISTANCE)，同時未觸發漏多筆／形態嚴重錯誤嘅樣本
  for (let amt = 10; amt <= 60; amt += 1) {
    for (let seed = 1; seed <= 40; seed++) {
      const candidate = jitter(base, amt, seed);
      const pr = judgeHandwriting(candidate, ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'practice' });
      if (pr.tier !== 'okay') continue;
      const bt = judgeHandwriting(candidate, ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
      if (bt.battle?.fault === 'neat') {
        sample = candidate;
        break;
      }
    }
    if (sample) break;
  }
  assert.ok(sample !== null, '搵唔到純 neat / okay 嘅樣本');
  const practiceRes = judgeHandwriting(sample, ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'practice' });
  assert.equal(practiceRes.tier, 'okay');
  assert.equal(practiceRes.battle, null);

  const battleRes = judgeHandwriting(sample, ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
  assert.equal(battleRes.battle?.pass, false);
  assert.equal(battleRes.battle?.fault, 'neat');
  assert.equal(battleRes.battle?.hint, '寫得不錯，請再寫工整一點');
});

section('(g) 港式楷書筆畫關項目 (AnimCJK)');
test('「ㄱ」(對應 ㇕) 同「stroke:pingpie」完全照抄過關', () => {
  for (const item of ['ㄱ', 'stroke:pingpie']) {
    const g = bundledGlyph(item);
    assert.ok(g, `bundledGlyph 缺少 ${item}`);
    const ref = mmahToCanvas(g.medians);
    const res = judgeHandwriting(toBoard(ref), ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
    assert.equal(res.battle?.pass, true, `${item} 應該過關，實際=${JSON.stringify(res.battle)}`);
  }
});

section('(h) 截圖實例：「止」結構正確但比例／位置略偏 → 戰鬥過關（一般半傷）');
test('「止」截圖重現樣本喺戰鬥評為 okay 且 battle.pass === true (fault=null)', () => {
  const ref = loadRef('止');
  const line = (x0: number, y0: number, x1: number, y1: number): StrokePoints =>
    Array.from({ length: 12 }, (_, i) => ({
      x: (x0 + ((x1 - x0) * i) / 11) * B,
      y: (y0 + ((y1 - y0) * i) / 11) * B,
    }));
  const user = [
    line(0.503, 0.246, 0.503, 0.721),
    line(0.514, 0.458, 0.749, 0.453),
    line(0.335, 0.425, 0.335, 0.721),
    line(0.168, 0.737, 1.0, 0.754),
  ];
  const practiceRes = judgeHandwriting(user, ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'practice' });
  assert.equal(practiceRes.tier, 'okay');
  assert.equal(practiceRes.battle, null);

  const battleRes = judgeHandwriting(user, ref, { boardSize: B, difficulty: 'normal', enabled: DEF, mode: 'battle' });
  assert.equal(battleRes.tier, 'okay');
  assert.equal(battleRes.battle?.pass, true);
  assert.equal(battleRes.battle?.fault, null);
});

section('(i) NEAT_REWRITE_DISTANCE 門檻');
test('NEAT_REWRITE_DISTANCE === 0.11', () => {
  assert.equal(NEAT_REWRITE_DISTANCE, 0.11);
});

section('(j) T1a–T1c 幼兒發展形狀關（23 項）完全照抄戰鬥過關');
test('LEVEL1_SHAPES 全數 23 項照抄 battle.pass === true', () => {
  const failures: string[] = [];
  for (const item of LEVEL1_SHAPES) {
    const g = CUSTOM_GUIDES[item];
    assert.ok(g, `缺少 CUSTOM_GUIDES[${item}]`);
    const ref: StrokePoints[] = g.strokes.map((st) => st.map((p) => ({ x: p.x * 1024, y: p.y * 1024 })));
    const user: StrokePoints[] = jitter(
      g.strokes.map((st) => st.map((p) => ({ x: p.x * B, y: p.y * B }))),
      0,
      1,
    );
    const res = judgeHandwriting(user, ref, {
      boardSize: B,
      difficulty: 'normal',
      enabled: DEF,
      mode: 'battle',
      orderFree: g.orderFree,
      leniency: 1.15,
    });
    if (!res.battle?.pass) {
      failures.push(`${item}: tier=${res.tier}, fault=${res.battle?.fault}, d=${res.distance.toFixed(3)}`);
    }
  }
  assert.deepEqual(failures, [], `形狀照抄失敗:\n${failures.join('\n')}`);
});

summary();
