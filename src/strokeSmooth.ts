// ==========================================
// 自訂筆畫／形狀：顯示用平滑取樣（唔改評分門檻）
// 稀疏折線（如捺、鉤）以 Catmull-Rom 加密，畫面呈彎曲而非多角折線
// ==========================================
import type { StrokePoints } from './scoring';
import { getStroke } from 'perfect-freehand';

export type Pt = { x: number; y: number };

/** 兩點直線段是否「應保留尖角」：折角接近直角／銳角 */
function cornerAngleDeg(a: Pt, b: Pt, c: Pt): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const d1 = Math.hypot(v1x, v1y) || 1;
  const d2 = Math.hypot(v2x, v2y) || 1;
  const cos = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (d1 * d2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** 僅當所有轉折皆為銳／直角（無柔順彎段）時視為幾何形，保留尖角 */
export function prefersSharpCorners(pts: readonly Pt[]): boolean {
  if (pts.length < 3) return true;
  let sharp = 0;
  let soft = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const ang = cornerAngleDeg(pts[i - 1]!, pts[i]!, pts[i + 1]!);
    // 內角 < 130° → 尖角／折筆；否則視為彎段
    if (ang < 130) sharp++;
    else soft++;
  }
  // 捺等帶勾的彎筆常有一個尖尾，但只要有柔順段就走曲線平滑
  return sharp > 0 && soft === 0;
}

function catmullRom(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** 沿折線線性加密（保留尖角） */
export function densifyLinear(pts: readonly Pt[], perSeg = 8): Pt[] {
  if (pts.length < 2) return pts.map((p) => ({ ...p }));
  const out: Pt[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  out.push({ ...pts[pts.length - 1]! });
  return out;
}

/** Catmull-Rom 平滑取樣（彎筆／捺／鉤） */
export function densifySmooth(pts: readonly Pt[], perSeg = 10): Pt[] {
  if (pts.length < 2) return pts.map((p) => ({ ...p }));
  if (pts.length === 2) return densifyLinear(pts, perSeg);
  const out: Pt[] = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(n - 1, i + 2)]!;
    for (let k = 0; k < perSeg; k++) {
      out.push(catmullRom(p0, p1, p2, p3, k / perSeg));
    }
  }
  out.push({ ...pts[n - 1]! });
  return out;
}

/**
 * 顯示／描紅／筆順示範用：彎筆平滑，幾何角線性加密。
 * 評分仍用原始 CUSTOM_GUIDES 點列。
 */
export function densifyForRender(pts: StrokePoints, perSeg = 10): StrokePoints {
  // 已夠密（如 circle／wave／curve()）唔再加密，避免過密
  if (pts.length >= 20) return pts.map((p) => ({ ...p }));
  if (pts.length <= 2) return densifyLinear(pts, Math.max(perSeg, 12));
  if (prefersSharpCorners(pts)) return densifyLinear(pts, Math.max(4, Math.floor(perSeg / 2)));
  return densifySmooth(pts, perSeg);
}

/** SVG path（0–1 座標 × scale） */
export function strokeToSvgPath(pts: readonly Pt[], scale = 100, smooth = true): string {
  const d = smooth ? densifyForRender(pts as StrokePoints) : densifyLinear(pts);
  if (d.length === 0) return '';
  const fmt = (p: Pt) => `${+(p.x * scale).toFixed(2)},${+(p.y * scale).toFixed(2)}`;
  let s = `M${fmt(d[0]!)}`;
  for (let i = 1; i < d.length; i++) s += `L${fmt(d[i]!)}`;
  return s;
}

// ==========================================
// Phase1：perfect-freehand（只影響顯示；唔改 raw／評分）
// ==========================================
export type FreehandPoint = { x: number; y: number; pressure?: number };

export type FreehandRenderOptions = {
  /** 基準筆寬（px）；對應 OT lineWidth */
  size?: number;
  thinning?: number;
  smoothing?: number;
  streamline?: number;
  /** 起筆／收筆變圓 */
  simulatePressure?: boolean;
};

const DEFAULT_FREEHAND: Required<FreehandRenderOptions> = {
  size: 8,
  thinning: 0.55,
  smoothing: 0.45,
  streamline: 0.45,
  simulatePressure: true,
};

/**
 * 將筆跡轉成 freehand 外輪廓（唔改動入參）。
 * 入參可係 canvas px 或任意座標；pressure 只用於粗幼（render）。
 */
export function freehandOutline(
  pts: readonly FreehandPoint[],
  opts: FreehandRenderOptions = {},
): Array<[number, number]> {
  if (pts.length === 0) return [];
  const o = { ...DEFAULT_FREEHAND, ...opts };
  const input: Array<[number, number, number]> = pts.map((p) => [
    p.x,
    p.y,
    typeof p.pressure === 'number' && p.pressure > 0 ? Math.min(1, p.pressure) : 0.5,
  ]);
  // 單點：用極短雙點造一個小圓輪廓
  if (input.length === 1) {
    const [x, y, pr] = input[0]!;
    input.push([x + 0.01, y + 0.01, pr]);
  }
  return getStroke(input, {
    size: o.size,
    thinning: o.thinning,
    smoothing: o.smoothing,
    streamline: o.streamline,
    simulatePressure: o.simulatePressure,
    last: true,
  }) as Array<[number, number]>;
}

/** 護欄：確認 freehand 唔 mutate 入參點列 */
export function freehandDoesNotMutate(pts: readonly FreehandPoint[], opts?: FreehandRenderOptions): boolean {
  const before = pts.map((p) => ({ x: p.x, y: p.y, pressure: p.pressure }));
  void freehandOutline(pts, opts);
  if (before.length !== pts.length) return false;
  for (let i = 0; i < pts.length; i++) {
    const a = before[i]!;
    const b = pts[i]!;
    if (a.x !== b.x || a.y !== b.y || a.pressure !== b.pressure) return false;
  }
  return true;
}

/** 喺 canvas 填上 freehand 多邊形（用戶筆跡） */
export function fillFreehandStroke(
  ctx: CanvasRenderingContext2D,
  pts: readonly FreehandPoint[],
  opts: FreehandRenderOptions = {},
): void {
  if (pts.length === 0) return;
  const outline = freehandOutline(pts, opts);
  if (outline.length < 2) {
    const p = pts[0]!;
    const r = Math.max(1.5, (opts.size ?? DEFAULT_FREEHAND.size) / 2);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(outline[0]![0], outline[0]![1]);
  for (let i = 1; i < outline.length; i++) {
    ctx.lineTo(outline[i]![0], outline[i]![1]);
  }
  ctx.closePath();
  ctx.fill();
}
