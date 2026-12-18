// 評分引擎測試：npm test
// 用 hanzi-writer-data (Make Me a Hanzi medians) 合成筆跡
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { isBoxGlyph, mmahToCanvas, normalizeStrokes, scoreHandwriting, type StrokePoints, type Tier } from '../src/scoring.ts';
import { CUSTOM_GUIDES } from '../src/shapes.ts';
import { LEVEL1_SHAPES, LEVEL3_CHARS, LEVEL4_CHARS, LEVEL5_CHARS, LEVEL6_CHARS } from '../src/characters.ts';
import { LEVELS } from '../src/levels.ts';
import { applyHkOverride, bundledGlyph } from '../src/hkStrokeOrder.ts';

const require = createRequire(import.meta.url);
const dataDir = dirname(require.resolve('hanzi-writer-data/package.json'));

function ref(char: string): StrokePoints[] {
  const json = JSON.parse(readFileSync(join(dataDir, `${char}.json`), 'utf8')) as { medians: number[][][] };
  return mmahToCanvas(json.medians);
}

// 決定性亂數 (mulberry32)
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

/** 轉去 350px 畫布座標：scale 0–1 → px，再平移 */
function toCanvas(strokes: StrokePoints[], scale: number, dx: number, dy: number): StrokePoints[] {
  // MMAH 座標約 0–1024 → 350px 畫布
  return strokes.map((s) => s.map((p) => ({ x: (p.x / 1024) * 350 * scale + dx, y: (p.y / 1024) * 350 * scale + dy })));
}

/** 加入手震 (每點隨機偏移，單位 = 畫布 px) + 密集取樣 */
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
    // 低頻抖動：每筆一個整體偏移 + 細微逐點噪音
    const ox = (r() - 0.5) * amount * 2;
    const oy = (r() - 0.5) * amount * 2;
    return dense.map((p) => ({ x: p.x + ox + (r() - 0.5) * amount * 0.6, y: p.y + oy + (r() - 0.5) * amount * 0.6 }));
  });
}

function scribble(seed: number, nStrokes: number): StrokePoints[] {
  const r = rng(seed);
  return Array.from({ length: nStrokes }, () => {
    let x = r() * 350;
    let y = r() * 350;
    return Array.from({ length: 20 }, () => {
      x = Math.min(350, Math.max(0, x + (r() - 0.5) * 120));
      y = Math.min(350, Math.max(0, y + (r() - 0.5) * 120));
      return { x, y };
    });
  });
}

let pass = 0;
let fail = 0;
function expectTier(name: string, got: { tier: Tier; distance: number }, allowed: Tier[]) {
  const ok = allowed.includes(got.tier);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(46)} -> ${got.tier.padEnd(4)} (d=${got.distance.toFixed(3)}) expected ${allowed.join('/')}`);
}

const allChars = [...LEVEL3_CHARS, ...LEVEL4_CHARS, ...LEVEL5_CHARS, ...LEVEL6_CHARS];
const unique = [...new Set(allChars)];

console.log('--- 1. 完全照抄 (exact copy) -> good ---');
for (const c of ['一', '二', '十', '人', '七', '口', '日', '明', '媽', '學', '贏']) {
  expectTier(`exact ${c}`, scoreHandwriting(toCanvas(ref(c), 1, 0, 0), ref(c)), ['good']);
}

console.log('--- 2. 移位 + 縮放 (off-centre / smaller / bigger) -> good ---');
const variants: [number, number, number][] = [[0.45, 10, 10], [0.5, 170, 160], [1.3, -40, -30], [0.7, 120, 0]];
for (const c of ['二', '十', '人', '水', '好', '飛', '遊', '龜']) {
  variants.forEach(([s, dx, dy], i) => {
    expectTier(`shift/scale#${i} ${c}`, scoreHandwriting(toCanvas(ref(c), s, dx, dy), ref(c)), ['good']);
  });
}

console.log('--- 2a. 「七」照 MMAH／範本形（有上端豎筆）→ good/okay；「二」當「十」仍拒 ---');
{
  const r7 = ref('七');
  expectTier('exact 七', scoreHandwriting(toCanvas(r7, 1, 0, 0), r7), ['good']);
  expectTier('七 off-centre small', scoreHandwriting(toCanvas(r7, 0.5, 80, 60), r7), ['good', 'okay']);
  // 合理楷書比例：橫 + 上端出頭嘅豎彎鈎（同 TargetGlyph／hanzi-writer 範本）
  const kaiQi: StrokePoints[] = (() => {
    const base = toCanvas(r7, 0.85, 40, 30);
    return base.map((s) => {
      const dense: StrokePoints = [];
      for (let i = 1; i < s.length; i++) {
        for (let k = 0; k < 8; k++) {
          const t = k / 8;
          dense.push({ x: s[i - 1].x + (s[i].x - s[i - 1].x) * t, y: s[i - 1].y + (s[i].y - s[i - 1].y) * t });
        }
      }
      dense.push(s[s.length - 1]);
      return dense;
    });
  })();
  expectTier('七 kai-like densified', scoreHandwriting(kaiQi, toCanvas(r7, 1, 0, 0)), ['good', 'okay']);
}

console.log('--- 2b. 位置中立：整字平移 / 角落 / 出界 → 同置中一樣 tier+distance；相似錯字照拒 ---');
{
  const sameScore = (name: string, a: { tier: Tier; distance: number }, b: { tier: Tier; distance: number }) => {
    const ok = a.tier === b.tier && Math.abs(a.distance - b.distance) < 1e-9;
    if (ok) pass++; else fail++;
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(46)} -> ${a.tier}/${a.distance.toFixed(6)} vs ${b.tier}/${b.distance.toFixed(6)}`);
  };
  const placements: [string, number, number, number][] = [
    ['centred', 0.8, 30, 30],
    ['top-left corner', 0.45, 8, 8],
    ['top-right corner', 0.45, 190, 8],
    ['bottom-left corner', 0.45, 8, 190],
    ['bottom-right corner', 0.45, 190, 190],
    ['partly outside pad', 0.9, 120, -40],
  ];
  for (const c of ['直', '上', '土', '木', '明', '好']) {
    const r = ref(c);
    const centred = scoreHandwriting(toCanvas(r, 0.8, 30, 30), r);
    for (const [label, s, dx, dy] of placements) {
      const got = scoreHandwriting(toCanvas(r, s, dx, dy), r);
      sameScore(`${c} ${label} == centred tier+distance`, got, centred);
      expectTier(`${c} ${label} accepted`, got, ['good', 'okay']);
    }
  }
  // 相似錯字：即使寫喺角落都要拒
  for (const [tChar, wChar] of [['上', '土'], ['土', '上'], ['直', '真']] as const) {
    try {
      const bad = scoreHandwriting(toCanvas(ref(wChar), 0.45, 8, 8), ref(tChar));
      expectTier(`${wChar} for ${tChar} (top-left) still poor`, bad, ['poor']);
    } catch {
      // 真 may miss medians in some installs — skip if no file
      console.log(`SKIP  ${wChar} for ${tChar} (no glyph data)`);
    }
  }
}

console.log('--- 3. 手震照抄 (jittered copy) -> good/okay ---');
for (const c of ['一', '十', '大', '山', '木', '早', '花', '書', '寫']) {
  expectTier(`jitter ${c}`, scoreHandwriting(jitter(toCanvas(ref(c), 0.8, 30, 30), 6, c.charCodeAt(0)), ref(c)), ['good', 'okay']);
}

console.log('--- 3b. 大幅手震 (messy but correct) -> good/okay ---');
for (const c of ['二', '十', '人', '口', '日', '好', '星', '魚', '樹']) {
  expectTier(`strong jitter ${c}`, scoreHandwriting(jitter(toCanvas(ref(c), 0.8, 30, 30), 14, c.charCodeAt(0) + 7), ref(c)), ['good', 'okay']);
}

console.log('--- 4. 「二」寫成「十」等錯字 -> poor ---');
expectTier('十 written for 二', scoreHandwriting(toCanvas(ref('十'), 1, 0, 0), ref('二')), ['poor']);
expectTier('十 written for 二 (shifted, small)', scoreHandwriting(toCanvas(ref('十'), 0.5, 100, 40), ref('二')), ['poor']);
expectTier('二 written for 十', scoreHandwriting(toCanvas(ref('二'), 1, 0, 0), ref('十')), ['poor']);
expectTier('丨 written for 一', scoreHandwriting(toCanvas(ref('丨'), 1, 0, 0), ref('一')), ['poor']);
expectTier('三 written for 二', scoreHandwriting(toCanvas(ref('三'), 1, 0, 0), ref('二')), ['poor']);
expectTier('人 written for 八', scoreHandwriting(toCanvas(ref('人'), 1, 0, 0), ref('八')), ['poor', 'okay']);
expectTier('上 written for 下', scoreHandwriting(toCanvas(ref('上'), 1, 0, 0), ref('下')), ['poor']);
expectTier('日 written for 目', scoreHandwriting(toCanvas(ref('日'), 1, 0, 0), ref('目')), ['poor', 'okay']);
// 兩筆都係「一橫」但寫成「十」：手動合成
const hStroke = (y: number): StrokePoints => [{ x: 60, y }, { x: 290, y }];
const vStroke: StrokePoints = [{ x: 175, y: 60 }, { x: 175, y: 290 }];
expectTier('synthetic 一橫一直 for 二', scoreHandwriting([hStroke(175), vStroke], ref('二')), ['poor']);
expectTier('synthetic 兩橫 for 二', scoreHandwriting([hStroke(120), hStroke(240)], ref('二')), ['good', 'okay']);

console.log('--- 5. 亂畫 (random scribble) -> poor ---');
for (const [i, c] of ['一', '二', '十', '口', '明', '學', '贏', '水'].entries()) {
  expectTier(`scribble vs ${c}`, scoreHandwriting(scribble(1000 + i, 1 + (i % 4)), ref(c)), ['poor']);
  expectTier(`dense scribble vs ${c}`, scoreHandwriting(scribble(2000 + i, 12), ref(c)), ['poor']);
}

console.log('--- 6. Level 1 / 2 自訂路徑 ---');
const g = (k: string) => CUSTOM_GUIDES[k].strokes.map((s) => s.map((p) => ({ x: p.x * 1024, y: p.y * 1024 })));
for (const k of Object.keys(CUSTOM_GUIDES)) {
  const guide = CUSTOM_GUIDES[k];
  expectTier(`exact ${k}`, scoreHandwriting(toCanvas(g(k), 0.6, 50, 80), guide.strokes, { orderFree: guide.orderFree }), ['good']);
}
expectTier('cross for x', scoreHandwriting(toCanvas(g('shape:cross'), 1, 0, 0), CUSTOM_GUIDES['shape:x'].strokes, { orderFree: true }), ['poor']);
expectTier('vertical for horizontal', scoreHandwriting(toCanvas(g('shape:vertical'), 1, 0, 0), CUSTOM_GUIDES['shape:horizontal'].strokes, { orderFree: true }), ['poor']);
expectTier('square for circle', scoreHandwriting(toCanvas(g('shape:square'), 1, 0, 0), CUSTOM_GUIDES['shape:circle'].strokes, { orderFree: true }), ['poor']);
expectTier('scribble for circle', scoreHandwriting(scribble(77, 3), CUSTOM_GUIDES['shape:circle'].strokes, { orderFree: true }), ['poor']);
for (const [drawn, target, label] of [
  ['shape:circle', 'shape:square', 'circle for square'],
  ['shape:circle', 'shape:rectangle', 'circle for rectangle'],
  ['shape:square', 'shape:square-cross', 'square for square-cross'],
  ['shape:square-cross', 'shape:square', 'square-cross for square'],
  ['shape:vertical', 'shape:cross', 'vertical for cross'],
  ['shape:cross', 'shape:vertical', 'cross for vertical'],
  ['shape:circle', 'shape:circle-cross', 'circle for circle-cross'],
  ['shape:circle-cross', 'shape:circle', 'circle-cross for circle'],
  ['shape:rectangle', 'shape:triangle', 'rectangle for triangle'],
  ['shape:triangle', 'shape:rectangle', 'triangle for rectangle'],
] as const) {
  expectTier(label, scoreHandwriting(toCanvas(g(drawn), 1, 0, 0), CUSTOM_GUIDES[target].strokes, { orderFree: true, leniency: 1.15 }), ['poor']);
}
{
  const skipPairs = new Set([
    'shape:double-vertical<=shape:rectangle',
    'shape:double-vertical<=shape:ladder',
    'shape:rectangle<=shape:double-vertical',
  ]);
  for (const target of LEVEL1_SHAPES) {
    for (const drawn of LEVEL1_SHAPES) {
      if (target === drawn || skipPairs.has(`${target}<=${drawn}`)) continue;
      expectTier(`${drawn} for ${target}`, scoreHandwriting(toCanvas(g(drawn), 1, 0, 0), CUSTOM_GUIDES[target].strokes, { orderFree: true, leniency: 1.15 }), ['poor']);
    }
  }
  const scale1024 = (strokes: StrokePoints[]) => strokes.map((s) => s.map((p) => ({ x: p.x * 1024, y: p.y * 1024 })));
  const oneSquare: StrokePoints[] = [[{ x: 0.22, y: 0.22 }, { x: 0.78, y: 0.22 }, { x: 0.78, y: 0.78 }, { x: 0.22, y: 0.78 }, { x: 0.22, y: 0.22 }]];
  const oneRect: StrokePoints[] = [[{ x: 0.3, y: 0.15 }, { x: 0.7, y: 0.15 }, { x: 0.7, y: 0.85 }, { x: 0.3, y: 0.85 }, { x: 0.3, y: 0.15 }]];
  const oneTri: StrokePoints[] = [[{ x: 0.5, y: 0.22 }, { x: 0.22, y: 0.815 }, { x: 0.78, y: 0.815 }, { x: 0.5, y: 0.22 }]];
  const rot6 = (strokes: StrokePoints[]) => {
    const a = (6 * Math.PI) / 180;
    const cs = Math.cos(a), sn = Math.sin(a);
    return strokes.map((s) => s.map((p) => ({ x: 0.5 + (p.x - 0.5) * cs - (p.y - 0.5) * sn, y: 0.5 + (p.x - 0.5) * sn + (p.y - 0.5) * cs })));
  };
  const squashX = (strokes: StrokePoints[], kx: number) =>
    strokes.map((s) => s.map((p) => ({ x: 0.5 + (p.x - 0.5) * kx, y: p.y })));

  expectTier('one-stroke square', scoreHandwriting(toCanvas(scale1024(oneSquare), 0.7, 40, 40), CUSTOM_GUIDES['shape:square'].strokes, { orderFree: true, leniency: 1.15 }), ['good', 'okay']);
  expectTier('one-stroke rectangle', scoreHandwriting(toCanvas(scale1024(oneRect), 0.7, 40, 40), CUSTOM_GUIDES['shape:rectangle'].strokes, { orderFree: true, leniency: 1.15 }), ['good', 'okay']);
  expectTier('one-stroke triangle', scoreHandwriting(toCanvas(scale1024(oneTri), 0.7, 40, 40), CUSTOM_GUIDES['shape:triangle'].strokes, { orderFree: true, leniency: 1.15 }), ['good', 'okay']);
  expectTier('square rotated 6 deg', scoreHandwriting(toCanvas(scale1024(rot6(CUSTOM_GUIDES['shape:square'].strokes)), 0.7, 40, 40), CUSTOM_GUIDES['shape:square'].strokes, { orderFree: true, leniency: 1.15 }), ['good', 'okay']);
  expectTier('square squashed x=0.88', scoreHandwriting(toCanvas(scale1024(squashX(CUSTOM_GUIDES['shape:square'].strokes, 0.88)), 0.7, 40, 40), CUSTOM_GUIDES['shape:square'].strokes, { orderFree: true, leniency: 1.15 }), ['good', 'okay']);
  expectTier('circle squashed x=0.85', scoreHandwriting(toCanvas(scale1024(squashX(CUSTOM_GUIDES['shape:circle'].strokes, 0.85)), 0.7, 40, 40), CUSTOM_GUIDES['shape:circle'].strokes, { orderFree: true, leniency: 1.15 }), ['good', 'okay']);
  for (const [idx, k] of (['shape:square', 'shape:rectangle', 'shape:square-cross', 'shape:circle-cross'] as const).entries()) {
    expectTier(`jittered ${k}`, scoreHandwriting(jitter(toCanvas(g(k), 0.7, 40, 40), 6, 20 + idx), CUSTOM_GUIDES[k].strokes, { orderFree: true, leniency: 1.15 }), ['good', 'okay']);
  }
}

console.log('--- 6b. 唔用筆畫數目評分：斷筆 / 漏一點 仍然算中 ---');
{
  // 「口」第一筆分開兩段寫
  const k = toCanvas(ref('口'), 0.8, 20, 20);
  const first = k[0];
  const mid = Math.floor(first.length / 2) || 1;
  const split = [first.slice(0, mid + 1), first.slice(mid), ...k.slice(1)];
  expectTier('口 with first stroke split in two', scoreHandwriting(split, ref('口')), ['good', 'okay']);
  // 「學」漏咗一筆短筆
  const x = toCanvas(ref('學'), 0.8, 20, 20);
  expectTier('學 missing one short stroke', scoreHandwriting(x.slice(0, 1).concat(x.slice(2)), ref('學')), ['good', 'okay']);
  // 「一」由右寫去左 (方向錯)
  const rev = toCanvas(ref('一'), 1, 0, 0).map((s) => [...s].reverse());
  expectTier('一 written right-to-left', scoreHandwriting(rev, ref('一')), ['okay', 'poor']);
  // 手震圓形
  expectTier('jittered circle', scoreHandwriting(jitter(toCanvas(g('shape:circle'), 0.7, 40, 40), 6, 9), CUSTOM_GUIDES['shape:circle'].strokes, { orderFree: true }), ['good', 'okay']);
  expectTier('jittered triangle', scoreHandwriting(jitter(toCanvas(g('shape:triangle'), 0.7, 40, 40), 6, 10), CUSTOM_GUIDES['shape:triangle'].strokes, { orderFree: true }), ['good', 'okay']);
}

console.log('--- 7. 全部字庫照抄都係 good ---');
let allGood = true;
for (const c of unique) {
  const r = scoreHandwriting(toCanvas(ref(c), 0.6, 40, 70), ref(c));
  if (r.tier !== 'good') { allGood = false; console.log('  not good:', c, r); }
}
expectTier(`all ${unique.length} library chars exact`, { tier: allGood ? 'good' : 'poor', distance: 0 }, ['good']);

console.log('--- 8. 穩健性 (P0-3，2026-10 用戶批准)：誤觸 / 斷筆 / 連筆 ---');
{
  const R = (c: string) => toCanvas(ref(c), 0.8, 30, 30);
  const tap = (x: number, y: number): StrokePoints => [{ x, y }, { x: x + 4, y: y + 4 }, { x: x + 6, y }];
  // 誤觸：角落一粒 6px 點 (舊版：口 poor、明/十/學 okay)
  expectTier('口 + 角落 6px 誤觸點', scoreHandwriting([...R('口'), tap(340, 340)], ref('口')), ['good']);
  expectTier('明 + 角落 6px 誤觸點', scoreHandwriting([...R('明'), tap(5, 340)], ref('明')), ['good']);
  expectTier('十 + 角落 6px 誤觸點', scoreHandwriting([...R('十'), tap(345, 5)], ref('十')), ['good']);
  expectTier('學 + 角落 6px 誤觸點', scoreHandwriting([...R('學'), tap(345, 345)], ref('學')), ['good']);
  expectTier('口 + 先點一下先寫 (誤觸喺第 1 筆)', scoreHandwriting([tap(8, 8), ...R('口')], ref('口')), ['good']);
  // 真正嘅短點唔可以當誤觸刪走
  expectTier('心 照抄 (短點保留)', scoreHandwriting(R('心'), ref('心')), ['good']);
  expectTier('小 照抄 (兩點保留)', scoreHandwriting(R('小'), ref('小')), ['good']);
  // 斷筆
  const half = (s: StrokePoints): StrokePoints[] => { const m = Math.floor(s.length / 2); return [s.slice(0, m + 1), s.slice(m)]; };
  const splitAt = (ss: StrokePoints[], k: number) => ss.flatMap((s, i) => (i === k ? half(s) : [s]));
  const splitAll = (ss: StrokePoints[]) => ss.flatMap(half);
  const dense = (ss: StrokePoints[]) => jitter(ss, 0, 1);
  expectTier('口 第 2 筆 (橫折) 喺轉角斷兩段', scoreHandwriting(splitAt(R('口'), 1), ref('口')), ['good', 'okay']);
  expectTier('日 每筆斷兩段', scoreHandwriting(splitAll(dense(R('日'))), ref('日')), ['good', 'okay']);
  expectTier('十 兩筆各斷兩段', scoreHandwriting(splitAll(dense(R('十'))), ref('十')), ['good', 'okay']);
  expectTier('口 每筆斷三段', scoreHandwriting(dense(R('口')).flatMap((s) => { const a = Math.floor(s.length / 3); return [s.slice(0, a + 1), s.slice(a, 2 * a + 1), s.slice(2 * a)]; }), ref('口')), ['good', 'okay']);
  expectTier('學 每筆斷兩段', scoreHandwriting(splitAll(dense(R('學'))), ref('學')), ['good', 'okay']);
  expectTier('日 每筆斷兩段 + 手震 6px', scoreHandwriting(splitAll(jitter(R('日'), 6, 5)), ref('日')), ['good', 'okay']);
  expectTier('田 每筆斷兩段 + 手震 6px', scoreHandwriting(splitAll(jitter(R('田'), 6, 6)), ref('田')), ['good', 'okay']);
  // 連筆
  const joinRun = (ss: StrokePoints[], k: number, n: number) => [...ss.slice(0, k), ss.slice(k, k + n).flat(), ...ss.slice(k + n)];
  expectTier('口 一筆過連寫', scoreHandwriting(joinRun(dense(R('口')), 0, 3), ref('口')), ['good', 'okay']);
  expectTier('口 第 2、3 筆連寫', scoreHandwriting(joinRun(dense(R('口')), 1, 2), ref('口')), ['good', 'okay']);
  expectTier('日 第 3、4 筆連寫', scoreHandwriting(joinRun(dense(R('日')), 2, 2), ref('日')), ['good', 'okay']);
  expectTier('木 第 1、2 筆連寫 + 手震 6px', scoreHandwriting(joinRun(jitter(R('木'), 6, 8), 0, 2), ref('木')), ['good', 'okay']);
  // 錯字 / 亂畫唔可以因為合併而過關
  expectTier('十 斷筆寫 for 二', scoreHandwriting(splitAll(dense(toCanvas(ref('十'), 1, 0, 0))), ref('二')), ['poor']);
  expectTier('二 斷筆寫 for 三', scoreHandwriting(splitAll(dense(toCanvas(ref('二'), 1, 0, 0))), ref('三')), ['poor', 'okay']);
  expectTier('口 加一橫 (=日) 連寫 for 口', scoreHandwriting(joinRun(dense(R('日')), 2, 2), ref('口')), ['poor', 'okay']);
  expectTier('scribble + 誤觸點 vs 口', scoreHandwriting([...scribble(4242, 3), tap(345, 345)], ref('口')), ['poor']);
  expectTier('亂畫斷開 (12 段) vs 學', scoreHandwriting(splitAll(scribble(5151, 6)), ref('學')), ['poor']);
}

console.log('--- 9. 結構檢查 (測試報告 r1 第 5 項)：錯字唔收貨，正確 / 手震 / 歪位照收 ---');
{
  // 同 app 一樣用香港筆順參考 (bundled glyph / HK override)
  const hkRef = (c: string): StrokePoints[] => {
    const local = bundledGlyph(c);
    const json = local ? applyHkOverride(c, local) : applyHkOverride(c, JSON.parse(readFileSync(join(dataDir, `${c}.json`), 'utf8')));
    return mmahToCanvas(json.medians);
  };
  const R = (c: string) => toCanvas(hkRef(c), 0.8, 30, 30);
  // 上 / 土 互寫 (理想筆畫、移位縮細、手震)
  for (const [t, w] of [['上', '土'], ['土', '上']]) {
    expectTier(`${w} written for ${t}`, scoreHandwriting(toCanvas(hkRef(w), 1, 0, 0), hkRef(t)), ['poor']);
    expectTier(`${w} written for ${t} (small, off-centre)`, scoreHandwriting(toCanvas(hkRef(w), 0.45, 170, 20), hkRef(t)), ['poor']);
    expectTier(`${w} written for ${t} (jitter 4px)`, scoreHandwriting(jitter(R(w), 4, 31), hkRef(t)), ['poor']);
    expectTier(`${w} written for ${t} (leniency 1.25)`, scoreHandwriting(toCanvas(hkRef(w), 1, 0, 0), hkRef(t), { leniency: 1.25 }), ['poor']);
  }
  expectTier('士 written for 土', scoreHandwriting(toCanvas(hkRef('士'), 1, 0, 0), hkRef('土')), ['poor']);
  // 正確 上 / 土：手震、歪位、細字照收
  for (const c of ['上', '土', '士', '未']) {
    for (let k = 0; k < 4; k++) expectTier(`${c} jitter 6px #${k}`, scoreHandwriting(jitter(R(c), 6, 900 + k), hkRef(c)), ['good', 'okay']);
    expectTier(`${c} off-centre small`, scoreHandwriting(toCanvas(hkRef(c), 0.4, 190, 190), hkRef(c)), ['good']);
  }
  // 測試報告 r2：自然長短 / 位置變化嘅正確字唔可以誤拒
  {
    const cen = (st: StrokePoints) => ({ x: st.reduce((a, p) => a + p.x, 0) / st.length, y: st.reduce((a, p) => a + p.y, 0) / st.length });
    const scaleStroke = (ss: StrokePoints[], i: number, k: number) => ss.map((st, j) => { if (j !== i) return st; const c = cen(st); return st.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k })); });
    const moveStroke = (ss: StrokePoints[], i: number, dx: number, dy: number) => ss.map((st, j) => (j === i ? st.map((p) => ({ x: p.x + dx, y: p.y + dy })) : st));
    const lv3 = LEVELS.find((l) => l.items.includes('下'))?.leniency ?? 1;
    // r2 #1：「下」嘅點掂到 / 穿過直筆
    const xia = R('下');
    const vx = xia[1].reduce((a, p) => a + p.x, 0) / xia[1].length;
    const dotLeft = Math.min(...xia[2].map((p) => p.x));
    for (const over of [0, 10, 20]) expectTier(`下 dot touching/crossing vertical (+${over}px)`, scoreHandwriting(moveStroke(xia, 2, vx - dotLeft - over, 0), hkRef('下'), { leniency: lv3 }), ['good', 'okay']);
    // r2 #2：正 中間豎縮到一半、天 長橫縮到一半、石 短橫加長 → 照收
    expectTier('正 middle vertical x0.5', scoreHandwriting(scaleStroke(R('正'), 1, 0.5), hkRef('正'), { leniency: lv3 }), ['good', 'okay']);
    expectTier('天 long horizontal x0.5', scoreHandwriting(scaleStroke(R('天'), 1, 0.5), hkRef('天'), { leniency: lv3 }), ['good', 'okay']);
    expectTier('天 top horizontal x1.4', scoreHandwriting(scaleStroke(R('天'), 0, 1.4), hkRef('天'), { leniency: lv3 }), ['good', 'okay']);
    expectTier('石 top horizontal x0.75', scoreHandwriting(scaleStroke(R('石'), 0, 0.75), hkRef('石'), { leniency: lv3 }), ['good', 'okay']);
    // r2 #3：口 / 田 每筆長短 ±20% + 手震
    for (const c of ['口', '田', '目']) for (let k = 0; k < 3; k++) {
      const ks = [1.2, 0.8, 1.15, 0.85, 1.1];
      const varied = R(c).map((_, i) => i).reduce((ss, i) => scaleStroke(ss, i, ks[(i + k) % ks.length]), R(c));
      expectTier(`${c} stroke lengths ±20% + jitter #${k}`, scoreHandwriting(jitter(varied, 6, 700 + k), hkRef(c), { leniency: lv3 }), ['good', 'okay']);
    }
  }
  // 測試報告 r3 #1：字庫入面嘅相似錯字 (三↔土、日→月、木→中、目↔田) 理想 / 手震都唔收；
  // 口 / 田 框字放寬只限 isBoxGlyph，正確 口 / 正 / 下 / 天 照收 (上面 r2 測試)
  {
    const lv = (c: string) => LEVELS.find((l) => l.items.includes(c))?.leniency ?? 1;
    for (const [t, w] of [['三', '土'], ['土', '三'], ['月', '日'], ['中', '木'], ['目', '田'], ['田', '目']]) {
      expectTier(`${w} written for ${t}`, scoreHandwriting(toCanvas(hkRef(w), 1, 0, 0), hkRef(t), { leniency: lv(t) }), ['poor']);
      for (let k = 0; k < 3; k++) expectTier(`${w} written for ${t} (jitter 6px #${k})`, scoreHandwriting(jitter(R(w), 6, 500 + k), hkRef(t), { leniency: lv(t) }), ['poor']);
    }
    for (const c of ['口', '田']) expectTier(`${c} is a box glyph (fewStroke)`, { tier: isBoxGlyph(normalizeStrokes(hkRef(c))) ? 'good' : 'poor', distance: 0 }, ['good']);
    for (const c of ['日', '月', '目', '中', '三', '土', '小', '心']) expectTier(`${c} is not a box glyph`, { tier: isBoxGlyph(normalizeStrokes(hkRef(c))) ? 'good' : 'poor', distance: 0 }, ['poor']);
    for (const c of ['口', '田', '日', '月', '目', '中', '三', '木']) for (let k = 0; k < 3; k++) {
      expectTier(`${c} correct jitter 6px #${k}`, scoreHandwriting(jitter(R(c), 6, 610 + k), hkRef(c), { leniency: lv(c) }), ['good', 'okay']);
    }
  }
  // 測試報告 r3 #3：「土」嘅短橫明顯穿過直筆 (首尾點越過比例) → 唔當「上」；「上」短橫稍為出頭照收
  {
    const shang = R('上');
    const tu = R('土');
    const vx = shang[0].reduce((a, p) => a + p.x, 0) / shang[0].length;
    const short = shang[1];
    const left = Math.min(...short.map((p) => p.x));
    const crossBy = (d: number) => shang.map((st, j) => (j === 1 ? st.map((p) => ({ x: p.x - (left - vx) - d, y: p.y })) : st));
    expectTier('上 short horizontal starting 8px left of vertical', scoreHandwriting(crossBy(8), hkRef('上')), ['good', 'okay']);
    expectTier('上 short horizontal pushed half-way across vertical', scoreHandwriting(crossBy((short[short.length - 1].x - short[0].x) / 2), hkRef('上')), ['poor']);
    for (let k = 0; k < 3; k++) expectTier(`土 written for 上 (wobble 10px #${k})`, scoreHandwriting(jitter(tu, 10, 300 + k), hkRef('上')), ['poor']);
  }
  // 同級錯字收貨率 (報告方法：同一級每對字，理想筆畫)：L5 / L6 要 < 10% (舊版 36% / 43%)
  for (const L of LEVELS.filter((l) => l.key === 'T3' || l.key === 'T4' || l.key === 'T5' || l.key === 'T6')) {
    const chars = L.items.filter((c) => !CUSTOM_GUIDES[c]);
    const refs = new Map(chars.map((c) => [c, hkRef(c)] as const));
    let n = 0, acc = 0;
    for (const t of chars) for (const w of chars) {
      if (t === w) continue;
      n++;
      if (scoreHandwriting(refs.get(w)!, refs.get(t)!, { leniency: L.leniency }).tier !== 'poor') acc++;
    }
    const pct = (100 * acc) / Math.max(1, n);
    expectTier(`L${L.id} wrong-char acceptance ${acc}/${n} (${pct.toFixed(1)}%) < 10%`, { tier: pct < 10 ? 'poor' : 'good', distance: pct / 100 }, ['poor']);
  }
  // 全部字庫：手震照抄 (每字 2 個種子) 都要收
  let jitterRejects = 0;
  const rejected: string[] = [];
  for (const c of unique) for (let k = 0; k < 2; k++) {
    if (scoreHandwriting(jitter(R(c), 6, c.charCodeAt(0) * 3 + k), hkRef(c)).tier === 'poor') { jitterRejects++; rejected.push(c); }
  }
  expectTier(`all library chars jittered 6px accepted (rejects: ${rejected.join('') || 'none'})`, { tier: jitterRejects === 0 ? 'good' : 'poor', distance: jitterRejects }, ['good']);
  // 政策中立：筆順 / 反筆 / 部件距離唔會因結構檢查而唔收
  for (const c of ['明', '好', '林', '班']) {
    const s = R(c);
    expectTier(`${c} all strokes reversed order`, scoreHandwriting([...s].reverse(), hkRef(c)), ['good', 'okay']);
    expectTier(`${c} every stroke reversed direction`, scoreHandwriting(s.map((st) => [...st].reverse()), hkRef(c)), ['good', 'okay']);
  }
  // 部件距離：左右部件拉闊 / 擠埋 (按 x 中線分左右)
  for (const c of ['明', '林', '好', '班']) {
    const s = R(c);
    const xs = s.flat().map((p) => p.x);
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    for (const d of [-14, 24]) {
      const moved = s.map((st) => {
        const cx = st.reduce((a, p) => a + p.x, 0) / st.length;
        const off = cx < mid ? -d : d;
        return st.map((p) => ({ x: p.x + off, y: p.y }));
      });
      expectTier(`${c} components ${d > 0 ? 'spread' : 'squeezed'} ${Math.abs(d)}px`, scoreHandwriting(moved, hkRef(c)), ['good', 'okay']);
    }
  }
}


console.log('--- 10. 漏寫覆蓋閘：缺筆改形必須 fail；完整字 / 短點仍可過 ---');
{
  const hkRef = (c: string): StrokePoints[] => {
    const local = bundledGlyph(c);
    const json = local ? applyHkOverride(c, local) : applyHkOverride(c, JSON.parse(readFileSync(join(dataDir, `${c}.json`), 'utf8')));
    return mmahToCanvas(json.medians);
  };
  const song = hkRef('送');
  const Rsong = toCanvas(song, 0.8, 30, 30);
  // 完整「送」可以 good/okay
  expectTier('送 complete', scoreHandwriting(Rsong, song), ['good', 'okay']);
  expectTier('送 complete jitter 6px', scoreHandwriting(jitter(Rsong, 6, 42), song), ['good', 'okay']);
  // 漏寫改變字形：走之底 / 多筆 → 唔可以 good/okay（戰鬥會顯示「寫得很好」並扣血）
  expectTier('送 missing last stroke (辶 bottom)', scoreHandwriting(toCanvas(song.slice(0, -1), 0.8, 30, 30), song), ['poor']);
  expectTier('送 missing last 2 strokes', scoreHandwriting(toCanvas(song.slice(0, -2), 0.8, 30, 30), song), ['poor']);
  expectTier('送 missing strokes [6,7,8]', scoreHandwriting(toCanvas(song.filter((_, i) => ![6, 7, 8].includes(i)), 0.8, 30, 30), song), ['poor']);
  expectTier('送 missing strokes [7,8]', scoreHandwriting(toCanvas(song.filter((_, i) => ![7, 8].includes(i)), 0.8, 30, 30), song), ['poor']);
  // 錯字形狀仍 poor
  expectTier('十 written for 二 (coverage suite)', scoreHandwriting(toCanvas(hkRef('十'), 1, 0, 0), hkRef('二')), ['poor']);
  // 唔用筆數：漏一筆短點仍可過（同 6b）
  const xue = hkRef('學');
  const x = toCanvas(xue, 0.8, 20, 20);
  expectTier('學 missing one short stroke (coverage suite)', scoreHandwriting(x.slice(0, 1).concat(x.slice(2)), xue), ['good', 'okay']);
}


console.log('--- 11. v3 手震／框類放寬 (OT 2026-10-26)：可辨識手震 ≥ okay；形近仍 poor ---');
{
  const hkRef = (c: string): StrokePoints[] => {
    const local = bundledGlyph(c);
    const json = local ? applyHkOverride(c, local) : applyHkOverride(c, JSON.parse(readFileSync(join(dataDir, `${c}.json`), 'utf8')));
    return mmahToCanvas(json.medians);
  };
  /** 高頻垂直手震：膨脹弧長、大致保留弦長（舊版 lengthFlip 用弧長會誤判 poor） */
  const perpTremor = (strokes: StrokePoints[], amp: number, seed: number): StrokePoints[] => {
    const r = rng(seed);
    return strokes.map((s) => {
      const dense: StrokePoints = [];
      for (let i = 1; i < s.length; i++) {
        const dx = s[i].x - s[i - 1].x, dy = s[i].y - s[i - 1].y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const steps = Math.max(8, Math.ceil(len / 4));
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          const base = { x: s[i - 1].x + dx * t, y: s[i - 1].y + dy * t };
          const off = (r() - 0.5) * 2 * amp;
          dense.push({ x: base.x + nx * off, y: base.y + ny * off });
        }
      }
      dense.push({ ...s[s.length - 1] });
      return dense;
    });
  };
  const skewAboutCentroid = (strokes: StrokePoints[], deg: number): StrokePoints[] => {
    let cx = 0, cy = 0, n = 0;
    for (const s of strokes) for (const p of s) { cx += p.x; cy += p.y; n++; }
    cx /= n; cy /= n;
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    return strokes.map((s) => s.map((p) => {
      const x = p.x - cx, y = p.y - cy;
      return { x: cx + x * cos - y * sin, y: cy + x * sin + y * cos };
    }));
  };

  // 必須：合成手震「石」→ 至少 okay（唔係 poor）
  const shi = toCanvas(hkRef('石'), 0.85, 25, 25);
  for (const amp of [12, 16, 20]) {
    for (let k = 0; k < 3; k++) {
      expectTier(`v3 石 perpTremor amp=${amp} #${k}`, scoreHandwriting(perpTremor(shi, amp, 900 + amp * 10 + k), hkRef('石')), ['good', 'okay']);
    }
  }
  // 必須：上↔土 仍 poor
  for (const [t, w] of [['上', '土'], ['土', '上']] as const) {
    expectTier(`v3 ${w}→${t} still poor`, scoreHandwriting(toCanvas(hkRef(w), 1, 0, 0), hkRef(t)), ['poor']);
    expectTier(`v3 ${w}→${t} jitter still poor`, scoreHandwriting(jitter(toCanvas(hkRef(w), 0.85, 20, 20), 8, 44), hkRef(t)), ['poor']);
  }
  // 口／田輕微歪框／毛邊 → okay；明顯錯字仍 poor
  for (const c of ['口', '田'] as const) {
    const base = toCanvas(hkRef(c), 0.85, 25, 25);
    expectTier(`v3 ${c} skew 6°`, scoreHandwriting(skewAboutCentroid(base, 6), hkRef(c)), ['good', 'okay']);
    expectTier(`v3 ${c} skew 8°`, scoreHandwriting(skewAboutCentroid(base, 8), hkRef(c)), ['good', 'okay']);
    expectTier(`v3 ${c} fray/jitter 8px`, scoreHandwriting(jitter(base, 8, 55), hkRef(c)), ['good', 'okay']);
  }
  expectTier('v3 日→口 still poor', scoreHandwriting(toCanvas(hkRef('日'), 1, 0, 0), hkRef('口')), ['poor']);
  expectTier('v3 目→田 still poor', scoreHandwriting(toCanvas(hkRef('目'), 1, 0, 0), hkRef('田')), ['poor']);
  expectTier('v3 士→土 still poor', scoreHandwriting(toCanvas(hkRef('士'), 1, 0, 0), hkRef('土')), ['poor']);
}


console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
