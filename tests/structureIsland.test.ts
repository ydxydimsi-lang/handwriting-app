import assert from 'node:assert/strict';
import { test, section, summary } from './harness.ts';
import {
  ADULT_EXTRA_CHARS,
  ALL_STRUCTURES,
  STRUCTURE_LEVELS,
  DOJO_LEVELS,
  buildCatalog,
  getLevelQuestions,
  getAdultQuestions,
} from '../src/structure-island/catalog.ts';
import {
  HINT_AFTER_MISSES,
  applyCutResult,
  createDojoRun,
  evaluateCut,
  advanceQuestion,
  enclosureCutEdges,
  evaluateEnclosureEdges,
} from '../src/structure-island/cutEngine.ts';
import { ISLAND_BY_ID } from '../src/worldMap.ts';

const catalog = buildCatalog();

section('結構島 t401u 字庫');

test('第 2 關係精選上下字，不含見尖看魚；第 5 關無學', () => {
  const l2 = STRUCTURE_LEVELS[2]!.words.map((w) => w.char);
  for (const c of '字家安花草菜笑筆等雲雪雷早星昌思忘念') assert.ok(l2.includes(c), c);
  for (const c of '見尖看魚') assert.ok(!l2.includes(c), c);
  for (const lv of Object.values(STRUCTURE_LEVELS)) {
    assert.ok(!lv.words.some((w) => w.char === '學'), lv.title);
  }
  assert.equal(STRUCTURE_LEVELS[5]!.words.map((w) => w.char).join(''), '鼻愛意藍茶藥算高京亮');
  for (const lv of Object.values(STRUCTURE_LEVELS)) {
    assert.ok(!lv.words.some((w) => w.char === '畫'), lv.title);
  }
});

test('電 parts 保留用戶原文', () => {
  const dian = STRUCTURE_LEVELS[2]!.words.find((w) => w.char === '電');
  assert.ok(dian);
  assert.deepEqual(dian!.parts, ['雨', '電']);
});

test('所有字庫字都有切縫與字形', () => {
  for (const lv of Object.values(STRUCTURE_LEVELS)) {
    for (const w of lv.words) {
      const g = catalog[w.char];
      assert.ok(g, `missing catalog ${w.char}`);
      assert.equal(g.tasks.length, w.cuts, `cuts ${w.char}`);
      assert.ok(g.path.length > 10, `path ${w.char}`);
    }
  }
});

test('大人字庫含體休困閑莫草街贏', () => {
  for (const ch of ADULT_EXTRA_CHARS) assert.ok(catalog[ch], ch);
});

test('地圖結構島可進入；座標未改', () => {
  assert.equal(ISLAND_BY_ID.structure.enterable, true);
  assert.equal(ISLAND_BY_ID.structure.x, 1320);
  assert.equal(ISLAND_BY_ID.adventure.x, 431);
});

section('getLevelQuestions 洗牌');

test('提示一律 2 次', () => {
  assert.equal(HINT_AFTER_MISSES, 2);
});

test('每關抽 6 題；再抽可不同；isCore 不影響強制置頂', () => {
  const a = getLevelQuestions(1, 6).map((w) => w.char).join('');
  const b = getLevelQuestions(1, 6).map((w) => w.char).join('');
  assert.equal(a.length, 6);
  assert.equal(b.length, 6);
  // 多次嘗試：不應永遠同一串（極低機率失敗則再抽）
  let differed = a !== b;
  for (let i = 0; i < 20 && !differed; i++) {
    if (getLevelQuestions(1, 6).map((w) => w.char).join('') !== a) differed = true;
  }
  assert.ok(differed, 'shuffle should vary order/selection across runs');
  // isCore 字不應永遠佔前 4
  let coreAlwaysFront = true;
  for (let i = 0; i < 15; i++) {
    const qs = getLevelQuestions(1, 6);
    const cores = new Set(STRUCTURE_LEVELS[1]!.words.filter((w) => w.isCore).map((w) => w.char));
    if (!qs.slice(0, 4).every((w) => cores.has(w.char))) coreAlwaysFront = false;
  }
  assert.equal(coreAlwaysFront, false);
});

test('第 3 關保證左右與上下都有', () => {
  for (let i = 0; i < 40; i++) {
    const qs = getLevelQuestions(3, 6);
    assert.equal(qs.length, 6);
    const structs = new Set(qs.map((w) => w.structure));
    assert.ok(structs.has('左右'), JSON.stringify(qs.map((w) => w.char + w.structure)));
    assert.ok(structs.has('上下'), JSON.stringify(qs.map((w) => w.char + w.structure)));
  }
});

test('第 6／10 關純隨機抽 6', () => {
  const q6 = getLevelQuestions(6, 6);
  const q10 = getLevelQuestions(10, 6);
  assert.equal(q6.length, 6);
  assert.equal(q10.length, 6);
});

test('大人進階可抽 8 題', () => {
  const qs = getAdultQuestions([...ALL_STRUCTURES], catalog, 8);
  assert.equal(qs.length, 8);
});

section('切縫');

test('林命中／未中／兩次提示', () => {
  const g = catalog['林']!;
  const line = g.tasks[0]!.line;
  const along: { x: number; y: number }[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      along.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  along.push({ ...line[line.length - 1]! });
  assert.equal(evaluateCut(along, g, []).kind, 'accept');
  const miss = evaluateCut(along.map((p) => ({ x: 120, y: p.y })), g, []);
  assert.equal(miss.kind, 'retry');
  let run = createDojoRun(1, ['林']);
  const r1 = applyCutResult(run, g, miss);
  assert.equal(r1.run.questions[0]!.hint, false);
  const r2 = applyCutResult(r1.run, g, miss);
  assert.equal(r2.run.questions[0]!.hint, true);
});

test('班兩刀進度', () => {
  const g = catalog['班']!;
  const cutAlong = (taskIdx: number) => {
    const line = g.tasks[taskIdx]!.line;
    const along: { x: number; y: number }[] = [];
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!;
      const b = line[i + 1]!;
      for (let k = 0; k < 10; k++) {
        const t = k / 10;
        along.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    along.push({ ...line[line.length - 1]! });
    return along;
  };
  let run = createDojoRun(4, ['班']);
  const first = evaluateCut(cutAlong(0), g, []);
  assert.equal(first.kind, 'accept');
  const partial = applyCutResult(run, g, first);
  assert.equal(partial.feedback, 'partial');
  const second = evaluateCut(cutAlong(1), g, partial.run.questions[0]!.accepted);
  assert.equal(second.kind, 'accept');
  const done = applyCutResult(partial.run, g, second);
  assert.equal(done.feedback, 'hit');
  assert.equal(advanceQuestion(done.run).complete, true);
});

test('班先切右邊再切左邊都算對應嗰條縫', () => {
  const g = catalog['班']!;
  const strokeAt = (taskIdx: number) => {
    const line = g.tasks[taskIdx]!.line;
    const along: { x: number; y: number }[] = [];
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!;
      const b = line[i + 1]!;
      for (let k = 0; k < 10; k++) {
        const t = k / 10;
        along.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    along.push({ ...line[line.length - 1]! });
    return along;
  };
  const right = evaluateCut(strokeAt(1), g, []);
  assert.equal(right.kind, 'accept');
  if (right.kind === 'accept') assert.equal(right.cutId, g.tasks[1]!.id);
  const partial = applyCutResult(createDojoRun(4, ['班']), g, right);
  assert.equal(partial.feedback, 'partial');
  const again = evaluateCut(strokeAt(1), g, partial.run.questions[0]!.accepted);
  assert.equal(again.kind, 'ignore');
  const left = evaluateCut(strokeAt(0), g, partial.run.questions[0]!.accepted);
  assert.equal(left.kind, 'accept');
  if (left.kind === 'accept') assert.equal(left.cutId, g.tasks[0]!.id);
  assert.equal(applyCutResult(partial.run, g, left).feedback, 'hit');
});

test('包圍要切齊每一條白縫；一筆連住掃過都算', () => {
  const box = { x: 200, y: 220, r: 800, b: 820 };
  const line = (a: { x: number; y: number }, b: { x: number; y: number }) => {
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
    return pts;
  };
  const full = enclosureCutEdges('ENCLOSED', '回', box);
  assert.equal(full.length, 4);
  const top = evaluateEnclosureEdges(line({ x: 230, y: 184 }, { x: 770, y: 184 }), full);
  assert.equal(top.kind, 'accept');
  if (top.kind === 'accept') assert.deepEqual(top.cutIds, ['encl-top']);
  const semi = enclosureCutEdges('SEMI', '問', box);
  assert.equal(semi.length, 3);
  const semiTop = evaluateEnclosureEdges(line({ x: 240, y: 184 }, { x: 760, y: 184 }), semi);
  assert.equal(semiTop.kind, 'accept');
  if (semiTop.kind === 'accept') assert.deepEqual(semiTop.cutIds, ['encl-top']);
  assert.equal(evaluateEnclosureEdges(line({ x: 500, y: 400 }, { x: 500, y: 700 }), semi).kind, 'retry');
  const openRight = enclosureCutEdges('SEMI', '區', box);
  assert.equal(openRight.length, 3);
  assert.equal(evaluateEnclosureEdges(line({ x: 836, y: 250 }, { x: 836, y: 790 }), openRight).kind, 'retry');

  const g = catalog['回']!;
  const run = createDojoRun(8, ['回']);
  const step = applyCutResult(run, g, top, full.length);
  assert.equal(step.feedback, 'partial');
  assert.equal(step.message, '還差三刀！');

  const loop = [
    { x: 164, y: 820 },
    { x: 164, y: 184 },
    { x: 836, y: 184 },
    { x: 836, y: 856 },
    { x: 164, y: 856 },
  ];
  const all = evaluateEnclosureEdges(loop, full);
  assert.equal(all.kind, 'accept');
  if (all.kind === 'accept') assert.deepEqual(all.cutIds, ['encl-top', 'encl-bottom', 'encl-left', 'encl-right']);
  assert.equal(applyCutResult(run, g, all, full.length).feedback, 'hit');
  assert.equal(evaluateEnclosureEdges(line({ x: 230, y: 184 }, { x: 770, y: 184 }), full, ['encl-top']).kind, 'ignore');
});

test('關卡標題對齊 DOJO_LEVELS', () => {
  assert.equal(DOJO_LEVELS.length, 10);
  assert.equal(DOJO_LEVELS[0]!.title, STRUCTURE_LEVELS[1]!.title);
});

summary();
