import assert from 'node:assert/strict';
import { test, section, summary } from './harness.ts';
import {
  ALL_STRUCTURES,
  STRUCTURE_LEVELS,
  DOJO_LEVELS,
  buildCatalog,
  getLevelQuestions,
  getAdultQuestions,
} from '../src/structure-island/catalog.ts';
import { HINT_AFTER_MISSES, applyCutResult, createDojoRun, advanceQuestion } from '../src/structure-island/cutEngine.ts';
import { BANK_CHARACTERS, liveZones, requiredCuts } from '../src/islands/01-structure-dojo/cutZones.ts';
import {
  HITBOX_CAP,
  HITBOX_MULTIPLIER,
  ANGLE_TOLERANCE_DEG,
  hitboxHalfWidth,
  judgeSlash,
} from '../src/islands/01-structure-dojo/slashJudge.ts';
import { ISLAND_BY_ID } from '../src/worldMap.ts';

const catalog = buildCatalog();
type P = { x: number; y: number };

/** 沿縫拉一條直刀（0–1000），offset = 垂直縫方向偏移（0–1），tiltDeg = 斜切角度 */
function slashAcross(char: string, id: string, offset = 0, tiltDeg = 0): P[] {
  const z = liveZones(char).find((q) => q.id === id)!;
  const h = z.axis === 'horizontal';
  const mid = (z.start + z.end) / 2;
  let pos = z.position;
  let best = Infinity;
  for (const [x, y] of z.path) {
    const s = h ? x : y;
    if (Math.abs(s - mid) < best) {
      best = Math.abs(s - mid);
      pos = h ? y : x;
    }
  }
  const len = Math.max(0.5, z.end - z.start);
  const t = Math.tan((tiltDeg * Math.PI) / 180);
  const pts: P[] = [];
  for (let i = 0; i <= 20; i++) {
    const u = -len / 2 + (len * i) / 20;
    const s = mid + u;
    const c = pos + offset + u * t;
    pts.push(h ? { x: s * 1000, y: c * 1000 } : { x: c * 1000, y: s * 1000 });
  }
  return pts;
}

section('結構島字庫 v2（按筆畫自動切縫）');

test('字庫全部由 auto-stroke 產生，每隻字都有字形同可用縫', () => {
  assert.ok(BANK_CHARACTERS.length >= 60);
  for (const c of BANK_CHARACTERS) {
    assert.equal(c.seamSource, 'auto-stroke', c.char);
    const g = catalog[c.char]!;
    assert.ok(g.strokes && g.strokes.length === c.strokeCount, `strokes ${c.char}`);
    assert.ok(liveZones(c.char).length >= 1, `zones ${c.char}`);
    const total = c.parts.reduce((s, p) => s + p.strokes.length, 0);
    assert.equal(total, c.strokeCount, `部件筆畫加埋 = 全字 ${c.char}`);
  }
});

test('已剔除／有爭議字唔喺字庫；修正字資料正確', () => {
  const chars = new Set(BANK_CHARACTERS.map((c) => c.char));
  for (const c of '眾淼磊轟疊蘋寶童亮畫春最架宴帶蓋翼早遊鬧醫愛藍藥急四') {
    assert.ok(!chars.has(c), c);
  }
  const jiao = BANK_CHARACTERS.find((c) => c.char === '腳')!;
  assert.deepEqual(
    jiao.parts.map((p) => p.label),
    ['月', '谷', '卩'],
  );
  assert.equal(BANK_CHARACTERS.find((c) => c.char === '等')!.structureType, 'top-bottom');
  assert.equal(BANK_CHARACTERS.find((c) => c.char === '游')!.structureType, 'left-center-right');
});

test('部件標籤冇簡體碼位', () => {
  const bad = /[关开电刍门马鸟见贝车页讠饣纟钅东乐业头齐边这说]/u;
  for (const c of BANK_CHARACTERS) {
    for (const p of c.parts) assert.ok(!bad.test(p.label), `${c.char}:${p.label}`);
  }
});

test('英智高京算：縫唔再係舊預設值，而係部件之間', () => {
  const pos = (ch: string, id: string) => liveZones(ch).find((z) => z.id === id)!.position;
  assert.ok(pos('英', 'tb') > 0.28 && pos('英', 'tb') < 0.36, `英 ${pos('英', 'tb')}`);
  assert.ok(pos('智', 'tb') > 0.44 && pos('智', 'tb') < 0.52, `智 ${pos('智', 'tb')}`);
  assert.ok(pos('高', 'mb') < 0.5, `高 mb ${pos('高', 'mb')}`);
  assert.ok(pos('京', 'mb') < 0.6, `京 mb ${pos('京', 'mb')}`);
  assert.ok(pos('算', 'mb') < 0.62, `算 mb ${pos('算', 'mb')}`);
});

test('包圍結構 any-one；requiredCuts 對應 matchMode', () => {
  for (const c of BANK_CHARACTERS) {
    const encl = c.structureType === 'semi-enclosing' || c.structureType === 'full-enclosing';
    assert.equal(c.matchMode, encl ? 'any-one' : 'all', c.char);
    assert.equal(requiredCuts(c.char), encl ? 1 : liveZones(c.char).length, c.char);
  }
});

test('地圖結構島可進入；座標未改', () => {
  assert.equal(ISLAND_BY_ID.structure.enterable, true);
  assert.equal(ISLAND_BY_ID.structure.x, 1320);
  assert.equal(ISLAND_BY_ID.adventure.x, 431);
});

section('出題');

test('提示一律 2 次', () => {
  assert.equal(HINT_AFTER_MISSES, 2);
});

test('每關抽 6 題（品字得 3 字就抽 3）；再抽可不同', () => {
  const a = getLevelQuestions(1, 6).map((w) => w.char).join('');
  assert.equal(a.length, 6);
  let differed = false;
  for (let i = 0; i < 20 && !differed; i++) {
    if (getLevelQuestions(1, 6).map((w) => w.char).join('') !== a) differed = true;
  }
  assert.ok(differed);
  assert.equal(getLevelQuestions(9, 6).length, 3);
});

test('混合關每種結構最少一題', () => {
  for (const [lv, kinds] of [
    [3, ['左右', '上下']],
    [6, ['左中右', '上中下']],
    [10, ['半包圍', '全包圍', '品字']],
  ] as const) {
    for (let i = 0; i < 30; i++) {
      const qs = getLevelQuestions(lv, 6);
      assert.equal(qs.length, 6);
      const s = new Set(qs.map((w) => w.structure));
      for (const k of kinds) assert.ok(s.has(k), `${lv}:${k}:${qs.map((w) => w.char).join('')}`);
    }
  }
});

test('教學關字表同結構一致；大人進階可抽 8 題', () => {
  assert.ok(STRUCTURE_LEVELS[1]!.words.every((w) => w.structure === '左右'));
  assert.ok(STRUCTURE_LEVELS[8]!.words.every((w) => w.structure === '全包圍'));
  assert.equal(getAdultQuestions([...ALL_STRUCTURES], catalog, 8).length, 8);
});

section('判定：×1.4 感應帶、±30°、中點、最近未完成縫');

test('感應帶 = tolerance × 1.4，上限 0.15', () => {
  assert.equal(HITBOX_MULTIPLIER, 1.4);
  assert.equal(HITBOX_CAP, 0.15);
  assert.equal(ANGLE_TOLERANCE_DEG, 30);
  assert.ok(Math.abs(hitboxHalfWidth(0.09) - 0.126) < 1e-9);
  assert.equal(hitboxHalfWidth(0.2), 0.15);
});

test('英：直刀切中彎縫；偏離 0.11 仍算；偏離 0.2 唔算；25° 斜切算、40° 唔算', () => {
  const zones = catalog['英']!.zones!;
  assert.equal(judgeSlash(slashAcross('英', 'tb'), zones).kind, 'accept');
  assert.equal(judgeSlash(slashAcross('英', 'tb', 0.11), zones).kind, 'accept');
  assert.equal(judgeSlash(slashAcross('英', 'tb', 0.2), zones).kind, 'retry');
  assert.equal(judgeSlash(slashAcross('英', 'tb', 0, 25), zones).kind, 'accept');
  assert.equal(judgeSlash(slashAcross('英', 'tb', 0, 40), zones).kind, 'retry');
});

test('輕點唔扣血；方向錯（上下字直切）係 retry', () => {
  const zones = catalog['男']!.zones!;
  assert.equal(judgeSlash([{ x: 500, y: 500 }, { x: 520, y: 510 }], zones).kind, 'ignore');
  const vertical = Array.from({ length: 10 }, (_, i) => ({ x: 500, y: 100 + i * 80 }));
  assert.equal(judgeSlash(vertical, zones).kind, 'retry');
});

test('林：命中／未中／兩次提示', () => {
  const g = catalog['林']!;
  assert.equal(judgeSlash(slashAcross('林', 'lr'), g.zones!).kind, 'accept');
  const miss = judgeSlash(slashAcross('林', 'lr', -0.3), g.zones!);
  assert.equal(miss.kind, 'retry');
  const run = createDojoRun(1, ['林']);
  const r1 = applyCutResult(run, g, miss, requiredCuts('林'));
  assert.equal(r1.run.questions[0]!.hint, false);
  const r2 = applyCutResult(r1.run, g, miss, requiredCuts('林'));
  assert.equal(r2.run.questions[0]!.hint, true);
});

test('班（窄縫兩刀）：先右後左都對應返嗰條縫；切過嘅唔再計', () => {
  const g = catalog['班']!;
  const right = judgeSlash(slashAcross('班', 'mr'), g.zones!);
  assert.equal(right.kind, 'accept');
  if (right.kind === 'accept') assert.equal(right.cutId, 'mr');
  const partial = applyCutResult(createDojoRun(4, ['班']), g, right, requiredCuts('班'));
  assert.equal(partial.feedback, 'partial');
  const accepted = partial.run.questions[0]!.accepted;
  assert.equal(judgeSlash(slashAcross('班', 'mr'), g.zones!, accepted).kind, 'ignore');
  const left = judgeSlash(slashAcross('班', 'lm'), g.zones!, accepted);
  assert.equal(left.kind, 'accept');
  if (left.kind === 'accept') assert.equal(left.cutId, 'lm');
  const done = applyCutResult(partial.run, g, left, requiredCuts('班'));
  assert.equal(done.feedback, 'hit');
  assert.equal(advanceQuestion(done.run).complete, true);
});

test('每隻兩刀字：兩條縫都切得中，而且一刀只觸發一條', () => {
  for (const c of BANK_CHARACTERS.filter((q) => q.matchMode === 'all' && liveZones(q.char).length === 2)) {
    const g = catalog[c.char]!;
    for (const z of liveZones(c.char)) {
      const r = judgeSlash(slashAcross(c.char, z.id), g.zones!);
      assert.equal(r.kind, 'accept', `${c.char} ${z.id}`);
      if (r.kind === 'accept') assert.equal(r.cutId, z.id, `${c.char} ${z.id}`);
    }
  }
});

test('包圍：任何一條內外框縫一刀過關', () => {
  for (const c of BANK_CHARACTERS.filter((q) => q.matchMode === 'any-one')) {
    const g = catalog[c.char]!;
    const z = liveZones(c.char)[0]!;
    const r = judgeSlash(slashAcross(c.char, z.id), g.zones!);
    assert.equal(r.kind, 'accept', `${c.char} ${z.id}`);
    const done = applyCutResult(createDojoRun(7, [c.char]), g, r, requiredCuts(c.char));
    assert.equal(done.feedback, 'hit', c.char);
  }
});

test('關卡標題對齊 DOJO_LEVELS', () => {
  assert.equal(DOJO_LEVELS.length, 10);
  assert.equal(DOJO_LEVELS[0]!.title, STRUCTURE_LEVELS[1]!.title);
});

summary();
