/** 結構島切縫評估（DOM-free）。門檻為預覽候選，未臨床測試。 */
import type { Box, CutTask, GlyphDef, Pt } from './catalog';

export const CUT_METRICS = {
  minLength: 70,
  minDisplacement: 50,
  sampleStep: 4,
  maxRaw: 2048,
  maxSamples: 256,
  padding: 80,
  tail: 140,
  angleDegrees: 36,
  reverseRatio: 0.22,
  forbiddenLen: 16,
} as const;

export const HINT_AFTER_MISSES = 2; // 用戶規格：一律連續切錯 2 次

export type CutResult =
  | { kind: 'accept'; cutId: string; cutIds?: string[] }
  | { kind: 'retry'; reason: string }
  | { kind: 'ignore'; reason: string }
  | { kind: 'blocked'; reason: string };

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export function pathLength(points: Pt[]): number {
  let v = 0;
  for (let i = 1; i < points.length; i++) v += dist(points[i - 1]!, points[i]!);
  return v;
}

export function resample(points: Pt[], step = CUT_METRICS.sampleStep): Pt[] {
  if (points.length < 2) return points.slice();
  const total = pathLength(points);
  const count = Math.max(2, Math.min(CUT_METRICS.maxSamples, Math.ceil(total / step) + 1));
  const out: Pt[] = [{ ...points[0]! }];
  let seg = 1;
  let base = 0;
  for (let j = 1; j < count - 1; j++) {
    const target = (total * j) / (count - 1);
    while (seg < points.length - 1 && base + dist(points[seg - 1]!, points[seg]!) < target) {
      base += dist(points[seg - 1]!, points[seg]!);
      seg++;
    }
    const a = points[seg - 1]!;
    const b = points[seg]!;
    const d = dist(a, b);
    const t = d ? (target - base) / d : 0;
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  }
  out.push({ ...points[points.length - 1]! });
  return out;
}

function project(point: Pt, line: Pt[]) {
  let best = { distance: Infinity, progress: 0, tangent: { x: 0, y: 1 } };
  let base = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (len * len)));
    const distance = Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
    if (distance < best.distance) {
      best = { distance, progress: base + t * len, tangent: { x: dx / len, y: dy / len } };
    }
    base += len;
  }
  return best;
}

function segmentBox(a: Pt, b: Pt, r: Box): { lo: number; hi: number; length: number } | null {
  if (r.w <= 0 || r.h <= 0) return null;
  let lo = 0;
  let hi = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const pp = [-dx, dx, -dy, dy];
  const qq = [a.x - r.x, r.x + r.w - a.x, a.y - r.y, r.y + r.h - a.y];
  for (let i = 0; i < 4; i++) {
    if (pp[i] === 0) {
      if (qq[i]! < 0) return null;
      continue;
    }
    const t = qq[i]! / pp[i]!;
    if (pp[i]! < 0) lo = Math.max(lo, t);
    else hi = Math.min(hi, t);
    if (lo > hi) return null;
  }
  return { lo, hi, length: dist(a, b) * (hi - lo) };
}

function forbiddenLength(points: Pt[], task: CutTask): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    for (const r of task.forbidden) {
      const hit = segmentBox(a, b, r);
      if (!hit) continue;
      let intervals: [number, number][] = [[hit.lo, hit.hi]];
      for (const bridge of task.allowedBridges ?? []) {
        const z = segmentBox(a, b, bridge);
        if (!z) continue;
        intervals = intervals.flatMap(([lo, hi]) =>
          z.hi <= lo || z.lo >= hi
            ? [[lo, hi] as [number, number]]
            : ([[lo, Math.max(lo, z.lo)], [Math.min(hi, z.hi), hi]] as [number, number][]).filter(
                ([l, h]) => h > l,
              ),
        );
      }
      total += intervals.reduce((s, [lo, hi]) => s + (hi - lo) * dist(a, b), 0);
    }
  }
  return total;
}

function routeEvaluation(raw: Pt[], task: CutTask) {
  const line = task.line;
  const ref = pathLength(line);
  let pts = resample(raw);
  if (
    dist(pts[0]!, line[line.length - 1]!) + dist(pts[pts.length - 1]!, line[0]!) <
    dist(pts[0]!, line[0]!) + dist(pts[pts.length - 1]!, line[line.length - 1]!)
  ) {
    pts = pts.slice().reverse();
  }
  const entry = pts.findIndex((pt) => dist(pt, line[0]!) <= task.endpointRadius);
  let exit = -1;
  for (let i = pts.length - 1; i >= 0; i--) {
    if (dist(pts[i]!, line[line.length - 1]!) <= task.endpointRadius) {
      exit = i;
      break;
    }
  }
  if (entry < 0 || exit <= entry) return { pass: false as const, reason: 'entry-exit' };
  const tail = task.tail ?? CUT_METRICS.tail;
  if (pathLength(pts.slice(0, entry + 1)) > tail || pathLength(pts.slice(exit)) > tail) {
    return { pass: false as const, reason: 'tails' };
  }
  const central = pts.slice(entry, exit + 1);
  const projections = central.map((pt) => project(pt, line));
  // 包圍虛線只覆蓋白縫本身。刀路由字外伸入、伸出，唔好當成偏離條線。
  const keep = central.map((pt, i) => ({ pt, proj: projections[i]! })).filter(({ pt, proj }) => {
    if (task.tail == null) return true;
    const a = line[0]!;
    const b = line[line.length - 1]!;
    if (proj.progress <= 1) {
      const nx = line[Math.min(1, line.length - 1)]!;
      if ((pt.x - a.x) * (nx.x - a.x) + (pt.y - a.y) * (nx.y - a.y) < 0) return false;
    }
    if (proj.progress >= ref - 1) {
      const prev = line[Math.max(0, line.length - 2)]!;
      if ((pt.x - b.x) * (b.x - prev.x) + (pt.y - b.y) * (b.y - prev.y) > 0) return false;
    }
    return true;
  });
  if (keep.length < 2) return { pass: false as const, reason: 'entry-exit' };
  const keptPts = keep.map((item) => item.pt);
  const keptProj = keep.map((item) => item.proj);
  const min = Math.min(...keptProj.map((p) => p.progress));
  const max = Math.max(...keptProj.map((p) => p.progress));
  const coverage = (max - min) / ref;
  if (coverage < task.coverage) return { pass: false as const, reason: 'coverage', coverage };
  let total = 0;
  let within = 0;
  let reverse = 0;
  let angleGood = 0;
  for (let i = 1; i < keptPts.length; i++) {
    const len = dist(keptPts[i - 1]!, keptPts[i]!);
    total += len;
    if ((keptProj[i - 1]!.distance + keptProj[i]!.distance) / 2 <= task.halfWidth) within += len;
    reverse += Math.max(0, keptProj[i - 1]!.progress - keptProj[i]!.progress);
    const dx = keptPts[i]!.x - keptPts[i - 1]!.x;
    const dy = keptPts[i]!.y - keptPts[i - 1]!.y;
    const t = keptProj[i]!.tangent;
    if (len && Math.abs((dx * t.x + dy * t.y) / len) >= Math.cos((CUT_METRICS.angleDegrees * Math.PI) / 180)) {
      angleGood += len;
    }
  }
  const maxDeviation = Math.max(...keptProj.map((p) => p.distance));
  if (maxDeviation > task.maxDeviation || within / total < task.inRatio) {
    return { pass: false as const, reason: 'corridor', maxDeviation };
  }
  if (total / ref > task.detour || reverse / ref > CUT_METRICS.reverseRatio) {
    return { pass: false as const, reason: 'scribble' };
  }
  if (angleGood / total < 0.75) return { pass: false as const, reason: 'direction' };
  if (forbiddenLength(raw, task) > CUT_METRICS.forbiddenLen) {
    return { pass: false as const, reason: 'component-core' };
  }
  const deviation = projections.reduce((s, item) => s + item.distance, 0) / projections.length;
  return { pass: true as const, coverage, ratio: within / total, routeLength: ref, deviation };
}

export function evaluateCut(points: Pt[], glyph: GlyphDef, accepted: string[] = []): CutResult {
  if (glyph.blocked) return { kind: 'blocked', reason: glyph.blockReason ?? 'blocked' };
  if (!Array.isArray(points) || points.length < 2) return { kind: 'ignore', reason: 'empty' };
  if (
    points.some(
      (pt) =>
        pt.x < -CUT_METRICS.padding ||
        pt.x > 1000 + CUT_METRICS.padding ||
        pt.y < -CUT_METRICS.padding ||
        pt.y > 1000 + CUT_METRICS.padding,
    )
  ) {
    return { kind: 'ignore', reason: 'outside' };
  }
  if (pathLength(points) < CUT_METRICS.minLength || dist(points[0]!, points[points.length - 1]!) < CUT_METRICS.minDisplacement) {
    return { kind: 'ignore', reason: 'short' };
  }
  const all = glyph.tasks.map((t) => ({ id: t.id, ...routeEvaluation(points, t) }));
  const passing = all
    .filter((v) => v.pass)
    .sort((a, b) => (a.deviation ?? Infinity) - (b.deviation ?? Infinity));
  if (!passing.length) {
    return {
      kind: 'retry',
      reason: all.find((v) => !accepted.includes(v.id))?.reason ?? 'no-task',
    };
  }
  // 多條縫都入到走廊時，跟最近嗰條，唔好一律當成第一條（左邊／上邊）。
  const nearest = passing[0]!;
  if (accepted.includes(nearest.id)) return { kind: 'ignore', reason: 'already-cut' };
  return { kind: 'accept', cutId: nearest.id };
}

const OPEN_RIGHT = new Set(['區', '醫', '匹']);

/** 全包圍四邊；上包下係上、左、右；右開口係上、左、下。座標同字格一樣 0–1000。 */
export function enclosureCutEdges(
  structure: 'SEMI' | 'ENCLOSED',
  ch: string,
  rect: { x: number; y: number; r: number; b: number },
): Pt[][] {
  const pad = 36;
  const top: Pt[] = [{ x: rect.x, y: rect.y - pad }, { x: rect.r, y: rect.y - pad }];
  const bottom: Pt[] = [{ x: rect.x, y: rect.b + pad }, { x: rect.r, y: rect.b + pad }];
  const left: Pt[] = [{ x: rect.x - pad, y: rect.y }, { x: rect.x - pad, y: rect.b }];
  const right: Pt[] = [{ x: rect.r + pad, y: rect.y }, { x: rect.r + pad, y: rect.b }];
  if (structure === 'ENCLOSED') return [top, bottom, left, right];
  if (OPEN_RIGHT.has(ch)) return [top, left, bottom];
  return [top, left, right];
}

/** 橫線由上至下叫上、下；直線由左至右叫左、右。右開口只有左邊一條直線。 */
export function labelEnclosureEdges(edges: Pt[][]): { id: string; line: Pt[] }[] {
  const horiz: Pt[][] = [];
  const vert: Pt[][] = [];
  for (const line of edges) {
    if (line.length < 2) continue;
    const a = line[0]!;
    const b = line[line.length - 1]!;
    if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) horiz.push(line);
    else vert.push(line);
  }
  const mid = (line: Pt[], axis: 'x' | 'y') =>
    (line[0]![axis] + line[line.length - 1]![axis]) / 2;
  horiz.sort((a, b) => mid(a, 'y') - mid(b, 'y'));
  vert.sort((a, b) => mid(a, 'x') - mid(b, 'x'));
  const out: { id: string; line: Pt[] }[] = [];
  if (horiz[0]) out.push({ id: 'encl-top', line: horiz[0] });
  if (horiz.length > 1) out.push({ id: 'encl-bottom', line: horiz[horiz.length - 1]! });
  if (vert[0]) out.push({ id: 'encl-left', line: vert[0] });
  if (vert.length > 1) out.push({ id: 'encl-right', line: vert[vert.length - 1]! });
  return out;
}

function clipNearSegment(points: Pt[], line: Pt[], radius: number): Pt[] {
  const a = line[0]!;
  const b = line[line.length - 1]!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const near = (pt: Pt) => {
    const t = len2 ? Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / len2)) : 0;
    return Math.hypot(pt.x - a.x - t * dx, pt.y - a.y - t * dy) <= radius;
  };
  let best: Pt[] = [];
  let cur: Pt[] = [];
  const keep = () => {
    if (cur.length > best.length) best = cur;
    cur = [];
  };
  for (const pt of points) {
    if (near(pt)) cur.push(pt);
    else keep();
  }
  keep();
  return best.length >= 2 ? best : points;
}

/**
 * 每一條白縫都要切到。一筆可以連住掃過幾條；今次新切到的縫放在 cutIds。
 * 連筆時只取貼住該邊的一段，避免折返經過另一邊時把這條縫判歪。
 */
export function evaluateEnclosureEdges(points: Pt[], edges: Pt[][], accepted: string[] = []): CutResult {
  const labeled = labelEnclosureEdges(edges);
  if (!labeled.length) return { kind: 'retry', reason: 'no-task' };
  const loose: CutTask = {
    id: 'outer-inner',
    line: labeled[0]!.line,
    groups: [],
    forbidden: [],
    allowedBridges: [],
    halfWidth: 96,
    endpointRadius: 210,
    coverage: 0.42,
    maxDeviation: 150,
    inRatio: 0.5,
    detour: 2.8,
    tail: 8000,
  };
  const hit: string[] = [];
  for (const edge of labeled) {
    const scored = routeEvaluation(clipNearSegment(points, edge.line, loose.maxDeviation), {
      ...loose,
      id: edge.id,
      line: edge.line,
    });
    if (scored.pass) hit.push(edge.id);
  }
  const fresh = hit.filter((id) => !accepted.includes(id));
  if (fresh.length) return { kind: 'accept', cutId: fresh[0]!, cutIds: fresh };
  if (hit.length) return { kind: 'ignore', reason: 'already-cut' };
  return { kind: 'retry', reason: 'corridor' };
}

function remainKnife(n: number): string {
  const word = ['', '一', '兩', '三', '四'][n];
  return `還差${word ?? n}刀！`;
}

export type QuestionState = {
  char: string;
  accepted: string[];
  errors: number;
  hint: boolean;
  done: boolean;
};

export type DojoRun = {
  levelId: number;
  chars: string[];
  cursor: number;
  questions: QuestionState[];
  complete: boolean;
};

export function createDojoRun(levelId: number, chars: string[]): DojoRun {
  return {
    levelId,
    chars: [...chars],
    cursor: 0,
    questions: chars.map((char) => ({ char, accepted: [], errors: 0, hint: false, done: false })),
    complete: false,
  };
}

export function applyCutResult(
  run: DojoRun,
  glyph: GlyphDef,
  result: CutResult,
  requiredCuts?: number,
): { run: DojoRun; feedback: 'hit' | 'miss' | 'partial' | 'ignore'; message: string } {
  const next: DojoRun = {
    ...run,
    questions: run.questions.map((q) => ({ ...q, accepted: [...q.accepted] })),
  };
  const q = next.questions[next.cursor]!;
  if (q.done || next.complete) return { run, feedback: 'ignore', message: '' };

  if (result.kind === 'ignore' || result.kind === 'blocked') {
    return { run, feedback: 'ignore', message: '' };
  }
  if (result.kind === 'retry') {
    q.errors += 1;
    if (q.errors >= HINT_AFTER_MISSES) q.hint = true;
    return {
      run: next,
      feedback: 'miss',
      message: q.hint ? '再看一看要分開的地方，輕輕一劃。' : '再試一次，沿著字的縫分開。',
    };
  }
  // accept
  const ids = result.cutIds?.length ? result.cutIds : [result.cutId];
  for (const id of ids) if (!q.accepted.includes(id)) q.accepted.push(id);
  const need = requiredCuts && requiredCuts > 0 ? requiredCuts : glyph.tasks.length;
  if (q.accepted.length >= need) {
    q.done = true;
    const allDone = next.questions.every((qq) => qq.done);
    if (allDone) {
      next.complete = true;
    } else {
      // advance after brief UI delay handled by caller; mark ready to advance
    }
    return {
      run: next,
      feedback: 'hit',
      message: glyph.structureNameZh,
    };
  }
  return {
    run: next,
    feedback: 'partial',
    message: remainKnife(need - q.accepted.length),
  };
}

export function advanceQuestion(run: DojoRun): DojoRun {
  if (run.complete) return run;
  const q = run.questions[run.cursor];
  if (!q?.done) return run;
  if (run.cursor >= run.chars.length - 1) return { ...run, complete: true };
  return { ...run, cursor: run.cursor + 1 };
}

/** 直線與 seam 的簡易距離（測試／除錯） */
export function seamPolyline(task: CutTask): Pt[] {
  return task.line.map((pt) => ({ ...pt }));
}
