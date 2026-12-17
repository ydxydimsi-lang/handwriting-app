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
  judgeEnclosure,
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

test('全部字 matchMode 係 all；requiredCuts 等於可用縫數目', () => {
  for (const c of BANK_CHARACTERS) {
    assert.equal(c.matchMode, 'all', c.char);
    assert.equal(c.requiresAllZones, true, c.char);
    assert.equal(requiredCuts(c.char), liveZones(c.char).length, c.char);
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
  const twoCuts = new Set(['left-center-right', 'top-center-bottom', 'pinzi']);
  for (const c of BANK_CHARACTERS.filter((q) => twoCuts.has(q.structureType))) {
    const g = catalog[c.char]!;
    for (const z of liveZones(c.char)) {
      const r = judgeSlash(slashAcross(c.char, z.id), g.zones!);
      assert.equal(r.kind, 'accept', `${c.char} ${z.id}`);
      if (r.kind === 'accept') assert.equal(r.cutId, z.id, `${c.char} ${z.id}`);
    }
  }
});

/** 連筆劃線：揀總跳距最短嗰條路線連晒所有可用縫，點距 ≤ 10（0–1000）。 */
function chainStroke(char: string): P[] {
  const paths = liveZones(char).map((z) => z.path.map(([x, y]) => ({ x: x * 1000, y: y * 1000 })));
  let bestOrdered: P[] = [];
  let bestJump = Infinity;
  for (let startIdx = 0; startIdx < paths.length; startIdx++) {
    for (const startRev of [false, true]) {
      const remaining = paths.map((p) => p.map((q) => ({ ...q })));
      const first = remaining.splice(startIdx, 1)[0]!;
      if (startRev) first.reverse();
      const ordered: P[] = [...first];
      let jump = 0;
      while (remaining.length) {
        const cur = ordered[ordered.length - 1]!;
        let bestIdx = 0;
        let bestRev = false;
        let bestD = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const p = remaining[i]!;
          const d0 = Math.hypot(p[0]!.x - cur.x, p[0]!.y - cur.y);
          const d1 = Math.hypot(p[p.length - 1]!.x - cur.x, p[p.length - 1]!.y - cur.y);
          if (d0 < bestD) { bestD = d0; bestIdx = i; bestRev = false; }
          if (d1 < bestD) { bestD = d1; bestIdx = i; bestRev = true; }
        }
        jump += bestD;
        const next = remaining.splice(bestIdx, 1)[0]!;
        if (bestRev) next.reverse();
        ordered.push(...next);
      }
      if (jump < bestJump) {
        bestJump = jump;
        bestOrdered = ordered;
      }
    }
  }
  const dense: P[] = [bestOrdered[0]!];
  for (let i = 1; i < bestOrdered.length; i++) {
    const a = dense[dense.length - 1]!;
    const b = bestOrdered[i]!;
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10));
    for (let k = 1; k <= steps; k++) {
      dense.push({ x: a.x + ((b.x - a.x) * k) / steps, y: a.y + ((b.y - a.y) * k) / steps });
    }
  }
  return dense;
}

test('包圍（一刀一刀切）：每條內外框縫都要切齊先過關，再切同一條唔重計', () => {
  for (const c of BANK_CHARACTERS.filter((q) => q.structureType === 'semi-enclosing' || q.structureType === 'full-enclosing')) {
    const g = catalog[c.char]!;
    const zones = liveZones(c.char);
    let run = createDojoRun(7, [c.char]);
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i]!;
      const accepted = run.questions[0]!.accepted;
      const r = judgeEnclosure(slashAcross(c.char, z.id), g.zones!, accepted);
      assert.equal(r.kind, 'accept', `${c.char} ${z.id}`);
      if (r.kind === 'accept') assert.ok(r.cutIds?.includes(z.id), `${c.char} cutIds ${z.id}`);
      const res = applyCutResult(run, g, r, requiredCuts(c.char));
      assert.equal(res.feedback, i === zones.length - 1 ? 'hit' : 'partial', `${c.char} step ${i}`);
      run = res.run;
      if (i < zones.length - 1) {
        assert.equal(judgeEnclosure(slashAcross(c.char, z.id), g.zones!, run.questions[0]!.accepted).kind, 'ignore', `${c.char} repeat ${z.id}`);
      }
    }
    assert.equal(advanceQuestion(run).complete, true, c.char);
  }
});

test('包圍（一筆連住切）：沿所有白縫連筆拉過一次過關', () => {
  for (const c of BANK_CHARACTERS.filter((q) => q.structureType === 'semi-enclosing' || q.structureType === 'full-enclosing')) {
    const g = catalog[c.char]!;
    const liveIds = liveZones(c.char).map((z) => z.id);
    const r = judgeEnclosure(chainStroke(c.char), g.zones!);
    assert.equal(r.kind, 'accept', c.char);
    if (r.kind === 'accept') {
      for (const id of liveIds) assert.ok(r.cutIds?.includes(id), `${c.char} missing ${id}`);
    }
    const done = applyCutResult(createDojoRun(7, [c.char]), g, r, requiredCuts(c.char));
    assert.equal(done.feedback, 'hit', c.char);
  }
});

test('回：只切一邊唔過關，提示還差三刀；閉合圈唔會當輕點', () => {
  const g = catalog['回']!;
  const one = judgeEnclosure(slashAcross('回', 'encl-top'), g.zones!);
  assert.equal(one.kind, 'accept');
  const step = applyCutResult(createDojoRun(8, ['回']), g, one, requiredCuts('回'));
  assert.equal(step.feedback, 'partial');
  assert.equal(step.message, '還差三刀！');

  const loop = chainStroke('回');
  const back = loop[0]!;
  const tail = loop[loop.length - 1]!;
  const steps = Math.max(1, Math.ceil(Math.hypot(back.x - tail.x, back.y - tail.y) / 10));
  for (let k = 1; k <= steps; k++) {
    loop.push({ x: tail.x + ((back.x - tail.x) * k) / steps, y: tail.y + ((back.y - tail.y) * k) / steps });
  }
  const closed = judgeEnclosure(loop, g.zones!);
  assert.equal(closed.kind, 'accept');
  if (closed.kind === 'accept') assert.equal(closed.cutIds?.length, 4);
});

test('包圍負面測試：回中間直切唔可以過關；國只切頂邊唔會誤中兩條邊', () => {
  const hui = catalog['回']!;
  const midVert = Array.from({ length: 20 }, (_, i) => ({ x: 500, y: 100 + (800 * i) / 19 }));
  const rMid = judgeEnclosure(midVert, hui.zones!);
  if (rMid.kind === 'accept') {
    assert.ok(rMid.cutIds?.every((id) => id === 'encl-top' || id === 'encl-bottom'), JSON.stringify(rMid));
  }
  const applied = applyCutResult(createDojoRun(8, ['回']), hui, rMid, requiredCuts('回'));
  assert.notEqual(applied.feedback, 'hit');

  const guo = catalog['國']!;
  const topOnly = judgeEnclosure(slashAcross('國', 'encl-top'), guo.zones!);
  assert.equal(topOnly.kind, 'accept');
  if (topOnly.kind === 'accept') assert.deepEqual(topOnly.cutIds, ['encl-top']);
});

test('關卡標題對齊 DOJO_LEVELS', () => {
  assert.equal(DOJO_LEVELS.length, 10);
  assert.equal(DOJO_LEVELS[0]!.title, STRUCTURE_LEVELS[1]!.title);
});

summary();
