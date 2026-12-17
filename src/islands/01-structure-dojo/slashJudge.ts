/**
 * 武士切字判定（規格版，唔分難度關卡）：
 *   - 感應帶 = 字庫 tolerance × HITBOX_MULTIPLIER（1.4），上限 HITBOX_CAP（0.15）
 *   - 容許 ±30° 斜切（同縫線方向比）
 *   - 以劃線「中點」到縫線（彎線 path）嘅距離判定
 *   - 兩刀字：每條縫獨立記住；一筆只會觸發「最接近而又未完成」嗰 1 條
 *   - 包圍結構：要切齊所有內外框縫，可一筆連住切或一刀一刀切；連筆時按沿縫覆蓋率（≥60%）逐邊計
 * 座標：劃線點用字格 0–1000；縫線 path 用 0–1。
 */
import type { CutResult } from '../../structure-island/cutEngine';

export const HITBOX_MULTIPLIER = 1.4;
export const HITBOX_CAP = 0.15;
export const ANGLE_TOLERANCE_DEG = 30;
/** 劃線沿縫方向最少要拉過字格幾多（0–1），避免輕輕一點都當切。 */
export const MIN_SWEEP = 0.28;
export const ENCLOSURE_COVERAGE = 0.6;

export type JudgeZone = {
  id: string;
  axis: 'horizontal' | 'vertical';
  start: number;
  end: number;
  tolerance: number;
  path: [number, number][];
  disabled?: boolean;
};

type P = { x: number; y: number };

export function hitboxHalfWidth(tolerance: number): number {
  return Math.min(HITBOX_CAP, tolerance * HITBOX_MULTIPLIER);
}

function pathLength1000(pts: P[]): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y);
  return total;
}

function arcMidpoint(pts: P[]): P {
  const total = pathLength1000(pts);
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + d >= total / 2 && d > 0) {
      const t = (total / 2 - acc) / d;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    acc += d;
  }
  return pts[Math.floor(pts.length / 2)]!;
}

function pathArcLength(path: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1]!;
    const [bx, by] = path[i]!;
    total += Math.hypot(bx - ax, by - ay);
  }
  return total;
}

function progressOnPath(pt: [number, number], path: [number, number][]): number {
  let bestDist = Infinity;
  let bestProg = 0;
  let acc = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1]!;
    const [bx, by] = path[i]!;
    const dx = bx - ax;
    const dy = by - ay;
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      const t = Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / (len * len)));
      const d = Math.hypot(pt[0] - ax - t * dx, pt[1] - ay - t * dy);
      if (d < bestDist) {
        bestDist = d;
        bestProg = acc + t * len;
      }
      acc += len;
    }
  }
  return bestProg;
}

export function distanceToPath(pt: [number, number], path: [number, number][]): number {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1]!;
    const [bx, by] = path[i]!;
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / l2));
    best = Math.min(best, Math.hypot(pt[0] - ax - t * dx, pt[1] - ay - t * dy));
  }
  return best;
}

export type ZoneVerdict = { id: string; pass: boolean; distance: number; reason?: string };

export function judgeZone(points1000: P[], zone: JudgeZone): ZoneVerdict {
  const pts = points1000.map((p) => ({ x: p.x / 1000, y: p.y / 1000 }));
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const horizontal = zone.axis === 'horizontal';
  const along = Math.abs(horizontal ? dx : dy);
  const across = Math.abs(horizontal ? dy : dx);
  const mid = arcMidpoint(pts);
  const distance = distanceToPath([mid.x, mid.y], zone.path);
  const half = hitboxHalfWidth(zone.tolerance);
  // 縫本身短（包圍內框）就按縫長計，最多要求 MIN_SWEEP
  const need = Math.min(MIN_SWEEP, (zone.end - zone.start) * 0.6);
  if (along < need) return { id: zone.id, pass: false, distance, reason: 'short' };
  const angle = (Math.atan2(across, along) * 180) / Math.PI;
  if (angle > ANGLE_TOLERANCE_DEG) return { id: zone.id, pass: false, distance, reason: 'direction' };
  const s = horizontal ? mid.x : mid.y;
  if (s < zone.start - half || s > zone.end + half) return { id: zone.id, pass: false, distance, reason: 'outside' };
  if (distance > half) return { id: zone.id, pass: false, distance, reason: 'corridor' };
  return { id: zone.id, pass: true, distance };
}

/** 一筆劃線 → 結果（左右、上下、兩刀字）。completed = 已切中嘅縫 id。 */
export function judgeSlash(points1000: P[], zones: JudgeZone[], completed: string[] = []): CutResult {
  if (points1000.length < 2) return { kind: 'ignore', reason: 'empty' };
  // 輕點／手震：用路徑總長度計，避免閉合圈頭尾接近被誤當輕點
  if (pathLength1000(points1000) < 70) return { kind: 'ignore', reason: 'short' };
  const live = zones.filter((z) => !z.disabled && z.path.length >= 2);
  if (!live.length) return { kind: 'blocked', reason: 'no-zone' };
  const verdicts = live.map((z) => judgeZone(points1000, z));
  const passing = verdicts.filter((v) => v.pass).sort((p, q) => p.distance - q.distance);
  const fresh = passing.filter((v) => !completed.includes(v.id));
  if (fresh.length) return { kind: 'accept', cutId: fresh[0]!.id };
  if (passing.length) return { kind: 'ignore', reason: 'already-cut' };
  const nearest = [...verdicts].sort((p, q) => p.distance - q.distance)[0]!;
  return { kind: 'retry', reason: nearest.reason ?? 'corridor' };
}

/** 搵劃線入面貼近某一條縫（≤ half）嘅最長連續片段，俾連筆 L / U / 閉合圈逐邊評分。 */
function longestRunNearZone(points1000: P[], zone: JudgeZone): { run: P[]; minDist: number } {
  const half = hitboxHalfWidth(zone.tolerance);
  let best: P[] = [];
  let cur: P[] = [];
  let minDist = Infinity;
  for (const pt of points1000) {
    const d = distanceToPath([pt.x / 1000, pt.y / 1000], zone.path);
    if (d < minDist) minDist = d;
    if (d <= half) {
      cur.push(pt);
    } else {
      if (cur.length > best.length) best = cur;
      cur = [];
    }
  }
  if (cur.length > best.length) best = cur;
  return { run: best, minDist };
}

/** 包圍結構：要切齊所有內外框縫，可一筆連住切或一刀一刀切。 */
export function judgeEnclosure(points1000: P[], zones: JudgeZone[], completed: string[] = []): CutResult {
  if (points1000.length < 2) return { kind: 'ignore', reason: 'empty' };
  if (pathLength1000(points1000) < 70) return { kind: 'ignore', reason: 'short' };
  const live = zones.filter((z) => !z.disabled && z.path.length >= 2);
  if (!live.length) return { kind: 'blocked', reason: 'no-zone' };
  const verdicts: ZoneVerdict[] = live.map((z) => {
    const half = hitboxHalfWidth(z.tolerance);
    const arc = pathArcLength(z.path);
    const near: { pt: P; dist: number }[] = [];
    for (const pt of points1000) {
      const dist = distanceToPath([pt.x / 1000, pt.y / 1000], z.path);
      if (dist <= half) near.push({ pt, dist });
    }
    if (near.length >= 3 && arc > 0) {
      let minP = Infinity;
      let maxP = -Infinity;
      let minD = Infinity;
      for (const { pt, dist } of near) {
        const prog = progressOnPath([pt.x / 1000, pt.y / 1000], z.path);
        if (prog < minP) minP = prog;
        if (prog > maxP) maxP = prog;
        if (dist < minD) minD = dist;
      }
      if ((maxP - minP) / arc >= ENCLOSURE_COVERAGE) {
        return { id: z.id, pass: true, distance: minD };
      }
    }
    const { run, minDist } = longestRunNearZone(points1000, z);
    if (run.length < 2) return { id: z.id, pass: false, distance: minDist, reason: 'corridor' };
    return judgeZone(run, z);
  });
  const passing = verdicts.filter((v) => v.pass).map((v) => v.id);
  const fresh = passing.filter((id) => !completed.includes(id));
  if (fresh.length) return { kind: 'accept', cutId: fresh[0]!, cutIds: fresh };
  if (passing.length) return { kind: 'ignore', reason: 'already-cut' };
  const nearest = [...verdicts].sort((p, q) => p.distance - q.distance)[0]!;
  return { kind: 'retry', reason: nearest.reason ?? 'corridor' };
}
