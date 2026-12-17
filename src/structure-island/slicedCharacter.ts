import type { GlyphDef, StructureKind } from './catalog';

export const SLICE_SIZE = 420;
export const SLICE_FONT = '500 300px "DFKai-SB", "BiauKai", "Noto Serif TC", "Noto Serif CJK TC", serif';

export interface InnerRect { x: number; y: number; w: number; h: number }

export interface SlicedCharacterImages {
  fullImg: string;
  partAImg: string;
  partBImg: string;
  /** 品字：底部右邊嗰塊 */
  partCImg?: string;
  /** 實際切片軸：vertical = 左右半，horizontal = 上下半 */
  axis: 'vertical' | 'horizontal';
  /** 刀縫位置（420 座標）。左右／左中右用 x；上下／上中下／品字第一刀用 y */
  cuts: number[];
  /** 品字第二刀（底部左右）嘅 x */
  pinCutX?: number;
  innerRect?: InnerRect;
  /** 墨水外框（420 座標）。畫面把這塊拉滿紙面，滑鼠也用同一塊對位。 */
  ink: { x0: number; y0: number; x1: number; y1: number };
  /** 包圍字：外框同裡面字之間白縫（420 座標）。全包圍四邊；上包下唔包底。 */
  gutterEdges?: { x: number; y: number }[][];
}

type Box = { x0: number; y0: number; x1: number; y1: number };

const cache = new Map<string, SlicedCharacterImages>();

function newCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = SLICE_SIZE;
  c.height = SLICE_SIZE;
  return c;
}

function inkBox(data: Uint8ClampedArray): Box {
  let x0 = SLICE_SIZE, y0 = SLICE_SIZE, x1 = -1, y1 = -1;
  for (let y = 0; y < SLICE_SIZE; y++) {
    for (let x = 0; x < SLICE_SIZE; x++) {
      if (data[(y * SLICE_SIZE + x) * 4 + 3]! > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return { x0: 40, y0: 40, x1: 380, y1: 380 };
  return { x0, y0, x1, y1 };
}

function drawFull(glyph: Pick<GlyphDef, 'char' | 'path'>): { canvas: HTMLCanvasElement; data: ImageData } {
  const canvas = newCanvas();
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, SLICE_SIZE, SLICE_SIZE);
  ctx.fillStyle = '#1a120c';
  if (glyph.path) {
    const outline = new Path2D(glyph.path);
    ctx.save();
    ctx.scale(SLICE_SIZE / 1000, SLICE_SIZE / 1000);
    ctx.fill(outline);
    ctx.restore();
  } else {
    ctx.font = SLICE_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph.char, SLICE_SIZE / 2, SLICE_SIZE / 2 + 4);
  }
  const img = ctx.getImageData(0, 0, SLICE_SIZE, SLICE_SIZE);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = d[i + 3]! > 110 ? 255 : 0;
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, data: img };
}

const inkAt = (d: Uint8ClampedArray, x: number, y: number) =>
  x >= 0 && y >= 0 && x < SLICE_SIZE && y < SLICE_SIZE && d[(y * SLICE_SIZE + x) * 4 + 3]! > 0;

/** 逐行／逐列墨水數 */
function profile(d: Uint8ClampedArray, axis: 'vertical' | 'horizontal', ink: Box): number[] {
  const out = new Array<number>(SLICE_SIZE).fill(0);
  if (axis === 'vertical') {
    // 逐列
    for (let x = 0; x < SLICE_SIZE; x++) {
      let n = 0;
      for (let y = ink.y0; y <= ink.y1; y++) if (inkAt(d, x, y)) n++;
      out[x] = n;
    }
  } else {
    for (let y = 0; y < SLICE_SIZE; y++) {
      let n = 0;
      for (let x = ink.x0; x <= ink.x1; x++) if (inkAt(d, x, y)) n++;
      out[y] = n;
    }
  }
  return out;
}

/** 喺 [lo, hi] 搵墨水最少嘅位置；平手取中間 */
/** 每列／每行有幾多「部件之間空白」票：該列／行落喺兩段墨跡中間就 +1 */
function gapVotes(d: Uint8ClampedArray, axis: 'vertical' | 'horizontal', ink: Box): number[] {
  const votes = new Array<number>(SLICE_SIZE).fill(0);
  if (axis === 'vertical') {
    for (let y = ink.y0; y <= ink.y1; y++) {
      const runs: [number, number][] = [];
      let s = -1;
      for (let x = ink.x0; x <= ink.x1 + 1; x++) {
        const on = x <= ink.x1 && inkAt(d, x, y);
        if (on && s < 0) s = x;
        if (!on && s >= 0) {
          runs.push([s, x - 1]);
          s = -1;
        }
      }
      for (let i = 0; i < runs.length - 1; i++) {
        const a = runs[i]![1] + 1;
        const b = runs[i + 1]![0] - 1;
        if (b - a + 1 < 2) continue;
        for (let x = a; x <= b; x++) votes[x]!++;
      }
    }
  } else {
    for (let x = ink.x0; x <= ink.x1; x++) {
      const runs: [number, number][] = [];
      let s = -1;
      for (let y = ink.y0; y <= ink.y1 + 1; y++) {
        const on = y <= ink.y1 && inkAt(d, x, y);
        if (on && s < 0) s = y;
        if (!on && s >= 0) {
          runs.push([s, y - 1]);
          s = -1;
        }
      }
      for (let i = 0; i < runs.length - 1; i++) {
        const a = runs[i]![1] + 1;
        const b = runs[i + 1]![0] - 1;
        if (b - a + 1 < 2) continue;
        for (let y = a; y <= b; y++) votes[y]!++;
      }
    }
  }
  return votes;
}

/**
 * 用空隙票 − 墨水量搵真實縫。
 * 部件中間嘅空心（例如「舟」）票數可以高過真正嘅分件縫。
 * 同分附近取最左／最上嗰段，先切到第一條部件縫，再喺嗰段墨水最少處落刀。
 */
function bestGapSeam(
  prof: number[],
  votes: number[],
  lo: number,
  hi: number,
): number {
  lo = Math.max(1, Math.round(lo));
  hi = Math.min(SLICE_SIZE - 2, Math.round(hi));
  const score = new Array<number>(SLICE_SIZE).fill(-Infinity);
  let bestScore = -Infinity;
  for (let p = lo; p <= hi; p++) {
    score[p] = votes[p]! - prof[p]! * 0.2;
    if (score[p]! > bestScore) bestScore = score[p]!;
  }
  const thresh = bestScore - Math.max(8, Math.abs(bestScore) * 0.08);
  let runStart = -1;
  let runEnd = -1;
  let gap = 0;
  for (let p = lo; p <= hi; p++) {
    if (score[p]! >= thresh) {
      if (runStart < 0) runStart = p;
      runEnd = p;
      gap = 0;
    } else if (runStart >= 0) {
      gap++;
      if (gap > 2) break;
    }
  }
  if (runStart < 0) return bestMin(prof, lo, hi);
  return bestMin(prof, runStart, runEnd);
}

/**
 * 上下縫：唔好落喺部件中間一條幼白縫（例如「念」的今字中空）。
 * 用一小段平均墨水搵最闊嘅低谷，再取谷底中間。
 */
function bestSmoothSeam(prof: number[], lo: number, hi: number): number {
  lo = Math.max(1, Math.round(lo));
  hi = Math.min(SLICE_SIZE - 2, Math.round(hi));
  const win = Math.max(4, Math.round((hi - lo) * 0.12));
  const smooth = (y: number) => {
    let s = 0;
    let n = 0;
    for (let k = y - win; k <= y + win; k++) {
      if (k < 0 || k >= prof.length) continue;
      s += prof[k]!;
      n++;
    }
    return n ? s / n : Infinity;
  };
  let bestY = lo;
  let best = Infinity;
  for (let y = lo; y <= hi; y++) {
    const v = smooth(y);
    if (v < best) {
      best = v;
      bestY = y;
    }
  }
  const floor = best * 1.08 + 1;
  let a = bestY;
  let b = bestY;
  while (a > lo && smooth(a - 1) <= floor) a--;
  while (b < hi && smooth(b + 1) <= floor) b++;
  return Math.round((a + b) / 2);
}

function bestMin(prof: number[], lo: number, hi: number): number {
  lo = Math.max(1, Math.round(lo));
  hi = Math.min(SLICE_SIZE - 2, Math.round(hi));
  let best = Infinity;
  for (let p = lo; p <= hi; p++) best = Math.min(best, prof[p]!);
  const idx: number[] = [];
  for (let p = lo; p <= hi; p++) if (prof[p]! <= best + 1) idx.push(p);
  if (!idx.length) return Math.round((lo + hi) / 2);
  // 取最長平手段嘅中間
  let bs = idx[0]!, be = idx[0]!, cs = idx[0]!, ce = idx[0]!;
  for (let i = 1; i < idx.length; i++) {
    if (idx[i]! === ce + 1) ce = idx[i]!;
    else {
      if (ce - cs > be - bs) { bs = cs; be = ce; }
      cs = idx[i]!;
      ce = idx[i]!;
    }
  }
  if (ce - cs > be - bs) { bs = cs; be = ce; }
  return Math.round((bs + be) / 2);
}

/** 兩個真實空白縫：先搵最深谷，再喺距離至少 18% 之外搵第二個谷 */
export function sliceAxisFor(structure: StructureKind): 'vertical' | 'horizontal' {
  if (structure === 'TB' || structure === 'TMB' || structure === 'PIN') return 'horizontal';
  return 'vertical';
}

function exportMasked(src: ImageData, keep: (x: number, y: number) => boolean): string {
  const c = newCanvas();
  const ctx = c.getContext('2d')!;
  const out = ctx.createImageData(SLICE_SIZE, SLICE_SIZE);
  for (let y = 0; y < SLICE_SIZE; y++) {
    for (let x = 0; x < SLICE_SIZE; x++) {
      const i = (y * SLICE_SIZE + x) * 4;
      if (src.data[i + 3]! === 0) continue;
      if (!keep(x, y)) continue;
      out.data[i] = src.data[i]!;
      out.data[i + 1] = src.data[i + 1]!;
      out.data[i + 2] = src.data[i + 2]!;
      out.data[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  return c.toDataURL('image/png');
}

/* ---------------- 包圍：由背景連通區搵內框 ---------------- */

function backgroundLabels(d: Uint8ClampedArray): Int32Array {
  const n = SLICE_SIZE * SLICE_SIZE;
  const lab = new Int32Array(n).fill(-1);
  const stack: number[] = [];
  let id = 0;
  for (let i = 0; i < n; i++) {
    if (d[i * 4 + 3]! > 0 || lab[i] !== -1) continue;
    lab[i] = id;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % SLICE_SIZE;
      const y = (p - x) / SLICE_SIZE;
      const nb = [x > 0 ? p - 1 : -1, x < SLICE_SIZE - 1 ? p + 1 : -1, y > 0 ? p - SLICE_SIZE : -1, y < SLICE_SIZE - 1 ? p + SLICE_SIZE : -1];
      for (const q of nb) {
        if (q >= 0 && d[q * 4 + 3]! === 0 && lab[q] === -1) {
          lab[q] = id;
          stack.push(q);
        }
      }
    }
    id++;
  }
  return lab;
}

/**
 * 全包圍：內框＝外框四邊之間嘅範圍。
 * 半包圍：開口嗰邊延伸到字外框。
 * 同/風/問 下開口；這 左下 L；區 右開口。
 */
function longestRun(d: Uint8ClampedArray, y: number): number {
  let best = 0, cur = 0, gap = 0;
  for (let x = 0; x < SLICE_SIZE; x++) {
    if (inkAt(d, x, y)) { cur += 1 + gap; gap = 0; if (cur > best) best = cur; }
    else if (cur > 0) { gap++; if (gap > 3) { cur = 0; gap = 0; } }
  }
  return best;
}

function findInnerRect(d: Uint8ClampedArray, ink: Box, structure: StructureKind, ch: string): InnerRect {
  const bg = backgroundLabels(d);
  const outside = bg[0]!;
  const enclosed = (x: number, y: number) => {
    if (!inkAt(d, x, y)) {
      const l = bg[y * SLICE_SIZE + x]!;
      return l !== outside;
    }
    return false;
  };
  const isL = ch === '這' || ch === '近' || ch === '道';
  const openRight = ch === '區';

  // 內框左右：喺字高中段，搵外框左豎之後第一段被包圍背景
  const yMid0 = Math.round(ink.y0 + (ink.y1 - ink.y0) * 0.35);
  const yMid1 = Math.round(ink.y0 + (ink.y1 - ink.y0) * 0.65);
  const lefts: number[] = [];
  const rights: number[] = [];
  for (let y = yMid0; y <= yMid1; y++) {
    // 左豎：由左邊界開始第一段墨
    let x = ink.x0;
    while (x <= ink.x1 && !inkAt(d, x, y)) x++;
    if (x > ink.x1) continue;
    while (x <= ink.x1 && inkAt(d, x, y)) x++;
    const afterLeft = x;
    let xr = ink.x1;
    while (xr >= ink.x0 && !inkAt(d, xr, y)) xr--;
    while (xr >= ink.x0 && inkAt(d, xr, y)) xr--;
    const beforeRight = xr;
    if (structure === 'ENCLOSED' || !openRight) {
      if (afterLeft < beforeRight) lefts.push(afterLeft);
    } else {
      lefts.push(afterLeft);
    }
    if (!openRight) rights.push(beforeRight + 1);
  }
  const median = (a: number[], fb: number) => {
    if (!a.length) return fb;
    const s = [...a].sort((p, q) => p - q);
    return s[Math.floor(s.length / 2)]!;
  };
  void enclosed;
  let ix0 = median(lefts, ink.x0 + 30);
  let ix1 = openRight ? ink.x1 + 2 : median(rights, ink.x1 - 30);

  // 上下：外框頂／底橫係橫跨字寬大部分嘅長橫畫；內部橫畫唔會由左豎連到右豎
  const xm = Math.round((ix0 + Math.min(ix1, ink.x1)) / 2);
  const spanNeed = (ink.x1 - ink.x0) * 0.78;
  const bands: [number, number][] = [];
  let bs = -1;
  for (let yy = ink.y0; yy <= ink.y1 + 1; yy++) {
    const wide = yy <= ink.y1 && longestRun(d, yy) >= spanNeed;
    if (wide && bs < 0) bs = yy;
    if (!wide && bs >= 0) { bands.push([bs, yy - 1]); bs = -1; }
  }
  let topInner: number;
  if (bands.length) topInner = bands[0]![1] + 1;
  else {
    let yy = ink.y0;
    while (yy <= ink.y1 && !inkAt(d, xm, yy)) yy++;
    while (yy <= ink.y1 && inkAt(d, xm, yy)) yy++;
    topInner = yy;
  }
  let bottomInner = ink.y1 + 2;
  if (structure === 'ENCLOSED' || openRight) {
    if (bands.length >= 2) bottomInner = bands[bands.length - 1]![0];
    else {
      let yy = ink.y1;
      while (yy >= ink.y0 && !inkAt(d, xm, yy)) yy--;
      while (yy >= ink.y0 && inkAt(d, xm, yy)) yy--;
      bottomInner = yy + 1;
    }
  }
  if (isL) {
    // 左下 L：內部喺 辶 之上，底邊係 辶 底橫之上；左邊係 辶 點／折之後
    ix0 = Math.max(ix0, ink.x0 + Math.round((ink.x1 - ink.x0) * 0.3));
    ix1 = ink.x1 + 2;
    let yy = ink.y1;
    while (yy >= ink.y0 && !inkAt(d, xm, yy)) yy--;
    while (yy >= ink.y0 && inkAt(d, xm, yy)) yy--;
    bottomInner = yy + 1;
    topInner = ink.y0 - 1;
  }
  if (structure === 'SEMI' && !isL && !openRight) {
    bottomInner = ink.y1 + 2;
  }
  // 內框再收 1px，避免食到外框內緣
  ix0 += 1;
  if (!openRight && !isL) ix1 -= 1;
  topInner += 1;
  if (bottomInner <= ink.y1) bottomInner -= 1;
  return { x: ix0, y: topInner, w: Math.max(4, ix1 - ix0), h: Math.max(4, bottomInner - topInner) };
}

const GUTTER_OPEN_RIGHT = new Set(['區', '醫', '匹']);

function inkRuns(d: Uint8ClampedArray, fixed: number, axis: 'row' | 'col'): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= SLICE_SIZE; i++) {
    const on = i < SLICE_SIZE && (axis === 'row' ? inkAt(d, i, fixed) : inkAt(d, fixed, i));
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      runs.push([start, i - 1]);
      start = -1;
    }
  }
  return runs;
}

function medianOf(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

function percentileOf(values: number[], p: number): number {
  const s = [...values].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)));
  return s[i]!;
}

type GutterLine = [{ x: number; y: number }, { x: number; y: number }];

/** 外框同裡面字之間、夠窄先算白縫。太闊係字肚空白，唔係切線。 */
function narrowGutter(
  d: Uint8ClampedArray,
  rect: InnerRect,
  side: 'left' | 'right' | 'top' | 'bottom',
): GutterLine | null {
  const horizontal = side === 'top' || side === 'bottom';
  const a0 = horizontal ? rect.x + 2 : rect.y + 2;
  const a1 = horizontal ? rect.x + rect.w - 3 : rect.y + rect.h - 3;
  const centers: number[] = [];
  const along: number[] = [];
  for (let i = a0; i <= a1; i++) {
    const runs = inkRuns(d, i, horizontal ? 'col' : 'row');
    if (runs.length < 2) continue;
    const gap = side === 'left' || side === 'top'
      ? [runs[0]![1] + 1, runs[1]![0] - 1]
      : [runs[runs.length - 2]![1] + 1, runs[runs.length - 1]![0] - 1];
    const w = gap[1]! - gap[0]! + 1;
    if (w < 4 || w > 78) continue;
    centers.push((gap[0]! + gap[1]!) / 2);
    along.push(i);
  }
  if (along.length < 10) return null;
  const mid = medianOf(centers);
  const from = percentileOf(along, 0.12);
  const to = percentileOf(along, 0.88);
  if (to - from < 24) return null;
  if (horizontal) return [{ x: from, y: mid }, { x: to, y: mid }];
  return [{ x: mid, y: from }, { x: mid, y: to }];
}

function innerInkBox(d: Uint8ClampedArray, rect: InnerRect): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = SLICE_SIZE;
  let y0 = SLICE_SIZE;
  let x1 = -1;
  let y1 = -1;
  for (let y = rect.y + 2; y < rect.y + rect.h - 2; y++) {
    for (let x = rect.x + 2; x < rect.x + rect.w - 2; x++) {
      if (!inkAt(d, x, y)) continue;
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return null;
  return { x0, y0, x1, y1 };
}

/**
 * 虛線放喺外框同裡面字中間嘅白縫。
 * 全包圍四邊。上包下：左右跟窄縫，上面貼住裡面字（問、開中間空白好闊）。
 * 右開口唔切右邊。
 */
function findGutterEdges(d: Uint8ClampedArray, rect: InnerRect, structure: StructureKind, ch: string): GutterLine[] {
  const openRight = structure === 'SEMI' && GUTTER_OPEN_RIGHT.has(ch);
  const openBottom = structure === 'SEMI' && !openRight;
  const left = narrowGutter(d, rect, 'left');
  const right = openRight ? null : narrowGutter(d, rect, 'right');
  const bottom = openBottom ? null : narrowGutter(d, rect, 'bottom');
  let top = narrowGutter(d, rect, 'top');
  if (openBottom) {
    const box = innerInkBox(d, rect);
    if (box) {
      const gap = box.y0 - rect.y;
      const y = gap > 70 ? box.y0 - 12 : (rect.y + box.y0) / 2;
      const yy = Math.min(box.y0 - 4, Math.max(rect.y + 4, y));
      const x0 = left ? left[0].x + 4 : rect.x + 8;
      const x1 = right ? right[0].x - 4 : rect.x + rect.w - 8;
      if (x1 - x0 >= 20) top = [{ x: x0, y: yy }, { x: x1, y: yy }];
    }
  }
  return [top, left, right, bottom].filter((edge): edge is GutterLine => edge != null);
}

/** 外框像素：由內框向外擴張，屬外框嘅墨（同外框相連） */
function outerMask(d: Uint8ClampedArray, rect: InnerRect, structure: StructureKind, ch: string): Uint8Array {
  const n = SLICE_SIZE * SLICE_SIZE;
  const inside = (x: number, y: number) => x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
  const outer = new Uint8Array(n);
  const stack: number[] = [];
  for (let y = 0; y < SLICE_SIZE; y++) {
    for (let x = 0; x < SLICE_SIZE; x++) {
      if (inside(x, y) || !inkAt(d, x, y)) continue;
      outer[y * SLICE_SIZE + x] = 1;
      stack.push(y * SLICE_SIZE + x);
    }
  }
  // 外框筆畫可能伸入內框（例如橫畫接駁），沿墨跡擴張，但只限貼住內框邊 0px 以外已在外面嘅連通墨？
  // 內部部件若碰到外框，會一齊被當外框。用距離限制：只容許內框邊內 0px。
  void stack;
  void structure;
  void ch;
  return outer;
}

/**
 * t422u：離屏 420×420 厚墨字，按結構自動搵縫切 partA／partB（品字另有 partC）。
 */
/**
 * 筆畫跨縫時唔用直線切：由縫左右兩邊多種籽，沿墨跡測地線，近邊歸邊。
 * 咁「木」嘅捺／橫即使伸過空白縫，仍然跟左邊籽歸 partA。
 */
/**
 * 部件歸屬：先由第一區（左／上）沿墨跡擴張，可跨過第一縫但唔好超過中點——
 * 咁「木」嘅橫／捺即使伸過空白縫，仍然歸左。其餘再分中／右（或上中下）。
 * owner: 1=A, 2=B, 3=C
 */
/**
 * 用空隙欄做屏障拆連通塊，再按重心歸左／中／右（或上中下）。
 * 跨縫嘅「木」捺／橫：屏障內像素同細碎跨縫塊會撥返最近部件，唔好直線切走。
 */
function assignPartsBySeeds(
  d: Uint8ClampedArray,
  axis: 'vertical' | 'horizontal',
  cuts: number[],
  ink: Box,
  votes: number[],
  ch = '',
): Uint8Array {
  const owner = new Uint8Array(SLICE_SIZE * SLICE_SIZE);
  const cut1 = cuts[0]!;
  const cut2 = cuts.length > 1 ? cuts[1]! : null;
  const posOf = (x: number, y: number) => (axis === 'vertical' ? x : y);

  const barrier = new Uint8Array(SLICE_SIZE);
  const markBarrier = (cut: number) => {
    const lo = Math.max(0, cut - 10);
    const hi = Math.min(SLICE_SIZE - 1, cut + 10);
    let peak = 1;
    for (let p = lo; p <= hi; p++) peak = Math.max(peak, votes[p]!);
    const thr = peak * 0.45;
    for (let p = lo; p <= hi; p++) {
      if (votes[p]! >= thr) barrier[p] = 1;
    }
    // 至少標中心附近幾欄，確保斷開橋
    for (let p = cut - 1; p <= cut + 1; p++) {
      if (p >= 0 && p < SLICE_SIZE) barrier[p] = 1;
    }
  };
  markBarrier(cut1);
  if (cut2 != null) markBarrier(cut2);

  const blocked = (x: number, y: number) => barrier[posOf(x, y)] === 1;

  // 連通標號（避開屏障）
  const labels = new Int32Array(SLICE_SIZE * SLICE_SIZE).fill(-1);
  type Comp = { id: number; area: number; sumPos: number; minP: number; maxP: number };
  const comps: Comp[] = [];
  const stack: number[] = [];
  for (let y = ink.y0; y <= ink.y1; y++) {
    for (let x = ink.x0; x <= ink.x1; x++) {
      if (!inkAt(d, x, y) || blocked(x, y)) continue;
      const startI = y * SLICE_SIZE + x;
      if (labels[startI] !== -1) continue;
      const id = comps.length;
      const comp: Comp = { id, area: 0, sumPos: 0, minP: 1e9, maxP: -1e9 };
      labels[startI] = id;
      stack.push(startI);
      while (stack.length) {
        const i = stack.pop()!;
        const cx = i % SLICE_SIZE;
        const cy = (i - cx) / SLICE_SIZE;
        const pp = posOf(cx, cy);
        comp.area++;
        comp.sumPos += pp;
        if (pp < comp.minP) comp.minP = pp;
        if (pp > comp.maxP) comp.maxP = pp;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= SLICE_SIZE || ny >= SLICE_SIZE) continue;
            if (!inkAt(d, nx, ny) || blocked(nx, ny)) continue;
            const j = ny * SLICE_SIZE + nx;
            if (labels[j] !== -1) continue;
            labels[j] = id;
            stack.push(j);
          }
        }
      }
      comps.push(comp);
    }
  }

  const groupOf = new Int8Array(comps.length);
  for (const c of comps) {
    const cen = c.sumPos / Math.max(1, c.area);
    if (cut2 == null) {
      groupOf[c.id] = cen < cut1 ? 1 : 2;
    } else if (cen < cut1) groupOf[c.id] = 1;
    else if (cen >= cut2) groupOf[c.id] = 3;
    else groupOf[c.id] = 2;
  }

  // 細碎跨縫塊：貼近第一縫、面積細，撥去同側主部件
  if (comps.length) {
    const mainA = comps.filter((c) => groupOf[c.id] === 1).sort((a, b) => b.area - a.area)[0];
    const mainC = cut2 != null ? comps.filter((c) => groupOf[c.id] === 3).sort((a, b) => b.area - a.area)[0] : null;
    const mainB = comps.filter((c) => groupOf[c.id] === 2).sort((a, b) => b.area - a.area)[0];
    for (const c of comps) {
      if (!mainA) break;
      if (groupOf[c.id] === 1) continue;
      if (c.area >= mainA.area * 0.18) continue;
      // 靠近左／上主體
      if (c.minP <= cut1 + 36 && c.maxP >= cut1 - 8) {
        groupOf[c.id] = 1;
        continue;
      }
      if (cut2 != null && mainC && c.minP <= cut2 + 8 && c.maxP >= cut2 - 36 && c.area < mainC.area * 0.18) {
        groupOf[c.id] = 3;
      }
    }
    void mainB;
  }

  for (let y = ink.y0; y <= ink.y1; y++) {
    for (let x = ink.x0; x <= ink.x1; x++) {
      if (!inkAt(d, x, y) || blocked(x, y)) continue;
      const id = labels[y * SLICE_SIZE + x]!;
      if (id >= 0) owner[y * SLICE_SIZE + x] = groupOf[id]!;
    }
  }

  // 屏障上嘅墨：撥去最近已歸屬像素
  const reclaim = (x: number, y: number): number => {
    let best = 0;
    let bestD = Infinity;
    for (let r = 1; r <= 24; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= SLICE_SIZE || ny >= SLICE_SIZE) continue;
          const g = owner[ny * SLICE_SIZE + nx]!;
          if (!g) continue;
          const dd = dx * dx + dy * dy;
          if (dd < bestD) {
            bestD = dd;
            best = g;
          }
        }
      }
      if (best) return best;
    }
    const pp = posOf(x, y);
    if (cut2 == null) return pp < cut1 ? 1 : 2;
    if (pp < cut1) return 1;
    if (pp >= cut2) return 3;
    return 2;
  };

  for (let y = ink.y0; y <= ink.y1; y++) {
    for (let x = ink.x0; x <= ink.x1; x++) {
      if (!inkAt(d, x, y)) continue;
      const i = y * SLICE_SIZE + x;
      if (owner[i]) continue;
      owner[i] = reclaim(x, y);
    }
  }

  // 跨縫幼筆（木嘅捺／橫）：只喺左中右（vertical）做有限擴張，保住左部件完整；
  // 上中下唔好用同樣力度，否則會食咗中間塊。
  if (axis === 'vertical') {
    const prof = new Array<number>(SLICE_SIZE).fill(0);
    for (let x = 0; x < SLICE_SIZE; x++) {
      let n = 0;
      for (let y = ink.y0; y <= ink.y1; y++) if (inkAt(d, x, y)) n++;
      prof[x] = n;
    }
    const extend = ch === '樹' ? 30 : 52;
    const thick = 200;
    const q: number[] = [];
    for (let y = ink.y0; y <= ink.y1; y++) {
      for (let x = ink.x0; x <= ink.x1; x++) {
        const i = y * SLICE_SIZE + x;
        if (owner[i] === 1) q.push(i);
      }
    }
    const limit = cut1 + extend;
    while (q.length) {
      const i = q.pop()!;
      const x = i % SLICE_SIZE;
      const y = (i - x) / SLICE_SIZE;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= SLICE_SIZE || ny >= SLICE_SIZE) continue;
          if (!inkAt(d, nx, ny)) continue;
          const pp = posOf(nx, ny);
          if (pp >= limit) continue;
          if (pp > cut1 + 3 && prof[pp]! >= thick) continue;
          const j = ny * SLICE_SIZE + nx;
          if (owner[j] === 1) continue;
          owner[j] = 1;
          q.push(j);
        }
      }
    }
  }

  return owner;
}

export function createSlicedCharacterImages(glyph: GlyphDef, splitRatio?: number): SlicedCharacterImages {
  if (glyph.strokes?.length && glyph.zones?.length) return createFromStrokes(glyph);
  const key = glyph.char + '|' + glyph.structure + '|' + (splitRatio ?? '') + '|t438-tb-seam';
  const hit = cache.get(key);
  if (hit) return hit;

  const { canvas, data } = drawFull(glyph);
  const fullImg = canvas.toDataURL('image/png');
  const d = data.data;
  const ink = inkBox(d);
  const structure = glyph.structure;
  const axis = sliceAxisFor(structure);
  const W = ink.x1 - ink.x0;
  const H = ink.y1 - ink.y0;

  let partAImg = fullImg;
  let partBImg = fullImg;
  let partCImg: string | undefined;
  const cuts: number[] = [];
  let pinCutX: number | undefined;
  let innerRect: InnerRect | undefined;
  let gutterEdges: { x: number; y: number }[][] | undefined;

  if (structure === 'ENCLOSED' || structure === 'SEMI') {
    innerRect = findInnerRect(d, ink, structure, glyph.char);
    gutterEdges = findGutterEdges(d, innerRect, structure, glyph.char);
    const rect = innerRect;
    const outer = outerMask(d, rect, structure, glyph.char);
    const inRect = (x: number, y: number) => x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
    // 內部筆畫碰到外框時：內框內、但同外面外框相連嘅墨仍然屬外框
    const connected = new Uint8Array(SLICE_SIZE * SLICE_SIZE);
    const stack: number[] = [];
    for (let i = 0; i < connected.length; i++) {
      if (outer[i]) { connected[i] = 1; stack.push(i); }
    }
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % SLICE_SIZE;
      const y = (p - x) / SLICE_SIZE;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= SLICE_SIZE || ny >= SLICE_SIZE) continue;
        const q = ny * SLICE_SIZE + nx;
        if (connected[q] || !inkAt(d, nx, ny)) continue;
        // 只沿「外框」延伸：內框入面只有當該墨屬於邊框延伸先跟。簡化：唔向內延伸。
        if (inRect(nx, ny)) continue;
        connected[q] = 1;
        stack.push(q);
      }
    }
    const outerA = new Uint8Array(SLICE_SIZE * SLICE_SIZE);
    const innerB = new Uint8Array(SLICE_SIZE * SLICE_SIZE);
    for (let y = 0; y < SLICE_SIZE; y++) {
      for (let x = 0; x < SLICE_SIZE; x++) {
        const i = y * SLICE_SIZE + x;
        if (!inkAt(d, x, y)) continue;
        if (!inRect(x, y) || connected[i] === 1) outerA[i] = 1;
        else innerB[i] = 1;
      }
    }
    // t430u：半包圍「同」內部只留「口」；入面上面一橫同外框右豎下面個鈎撥返外框
    if (glyph.char === '同') {
      const lab = new Int32Array(SLICE_SIZE * SLICE_SIZE).fill(-1);
      const areas: number[] = [];
      const st: number[] = [];
      for (let s0 = 0; s0 < lab.length; s0++) {
        if (!innerB[s0] || lab[s0] !== -1) continue;
        const id = areas.length;
        let area = 0;
        lab[s0] = id;
        st.push(s0);
        while (st.length) {
          const p0 = st.pop()!;
          area++;
          const x = p0 % SLICE_SIZE;
          const y = (p0 - x) / SLICE_SIZE;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= SLICE_SIZE || ny >= SLICE_SIZE) continue;
            const q = ny * SLICE_SIZE + nx;
            if (!innerB[q] || lab[q] !== -1) continue;
            lab[q] = id;
            st.push(q);
          }
        }
        areas.push(area);
      }
      let keep = -1;
      for (let id = 0; id < areas.length; id++) if (keep < 0 || areas[id]! > areas[keep]!) keep = id;
      for (let i = 0; i < lab.length; i++) {
        if (innerB[i] && lab[i] !== keep) { innerB[i] = 0; outerA[i] = 1; }
      }
    }
    partAImg = exportMasked(data, (x, y) => outerA[y * SLICE_SIZE + x] === 1);
    partBImg = exportMasked(data, (x, y) => innerB[y * SLICE_SIZE + x] === 1);
    cuts.push(Math.round(rect.x + rect.w / 2));
  } else if (structure === 'TB') {
    const prof = profile(d, 'horizontal', ink);
    const cut = bestSmoothSeam(prof, ink.y0 + H * 0.32, ink.y0 + H * 0.68);
    cuts.push(cut);
    const votes = gapVotes(d, 'horizontal', ink);
    const owner = assignPartsBySeeds(d, 'horizontal', [cut], ink, votes, glyph.char);
    partAImg = exportMasked(data, (x, y) => owner[y * SLICE_SIZE + x] === 1);
    partBImg = exportMasked(data, (x, y) => owner[y * SLICE_SIZE + x] === 2);
  } else if (structure === 'LR') {
    const prof = profile(d, 'vertical', ink);
    const cut = bestMin(prof, ink.x0 + W * 0.28, ink.x0 + W * 0.68);
    cuts.push(cut);
    partAImg = exportMasked(data, (x) => x < cut);
    partBImg = exportMasked(data, (x) => x >= cut);
  } else if (structure === 'LMR') {
    // 左中右：兩條真實豎縫；左優先擴張保住跨縫筆畫；第二刀拆成左／中／右三塊
    const prof = profile(d, 'vertical', ink);
    const votes = gapVotes(d, 'vertical', ink);
    const c1 = bestGapSeam(prof, votes, ink.x0 + W * 0.18, ink.x0 + W * 0.42);
    const c2 = bestGapSeam(prof, votes, ink.x0 + W * 0.55, ink.x0 + W * 0.82);
    cuts.push(c1, c2);
    const owner = assignPartsBySeeds(d, 'vertical', [c1, c2], ink, votes, glyph.char);
    partAImg = exportMasked(data, (x, y) => owner[y * SLICE_SIZE + x] === 1);
    partBImg = exportMasked(data, (x, y) => owner[y * SLICE_SIZE + x] === 2);
    partCImg = exportMasked(data, (x, y) => owner[y * SLICE_SIZE + x] === 3);
  } else if (structure === 'TMB') {
    // 上中下：兩條真實橫縫；上優先；第二刀拆成上／中／下三塊
    const prof = profile(d, 'horizontal', ink);
    const votes = gapVotes(d, 'horizontal', ink);
    const c1 = bestGapSeam(prof, votes, ink.y0 + H * 0.18, ink.y0 + H * 0.45);
    const c2 = bestGapSeam(prof, votes, ink.y0 + H * 0.52, ink.y0 + H * 0.82);
    cuts.push(c1, c2);
    const owner = assignPartsBySeeds(d, 'horizontal', [c1, c2], ink, votes);
    partAImg = exportMasked(data, (x, y) => owner[y * SLICE_SIZE + x] === 1);
    partBImg = exportMasked(data, (x, y) => owner[y * SLICE_SIZE + x] === 2);
    partCImg = exportMasked(data, (x, y) => owner[y * SLICE_SIZE + x] === 3);
  } else if (structure === 'PIN') {
    const rows = profile(d, 'horizontal', ink);
    const cy = bestMin(rows, ink.y0 + H * 0.3, ink.y0 + H * 0.62);
    // 底部左右：只統計 bestSplitY 以下
    const cols = new Array<number>(SLICE_SIZE).fill(0);
    for (let x = 0; x < SLICE_SIZE; x++) {
      let n = 0;
      for (let y = cy; y <= ink.y1; y++) if (inkAt(d, x, y)) n++;
      cols[x] = n;
    }
    const cx = bestMin(cols, ink.x0 + W * 0.3, ink.x0 + W * 0.7);
    cuts.push(cy);
    pinCutX = cx;
    partAImg = exportMasked(data, (_x, y) => y < cy);
    partBImg = exportMasked(data, (x, y) => y >= cy && x < cx);
    partCImg = exportMasked(data, (x, y) => y >= cy && x >= cx);
  } else {
    const prof = profile(d, axis, ink);
    const cut = axis === 'vertical'
      ? bestMin(prof, ink.x0 + W * 0.28, ink.x0 + W * 0.68)
      : bestMin(prof, ink.y0 + H * 0.32, ink.y0 + H * 0.68);
    cuts.push(cut);
    if (axis === 'vertical') {
      partAImg = exportMasked(data, (x) => x < cut);
      partBImg = exportMasked(data, (x) => x >= cut);
    } else {
      partAImg = exportMasked(data, (_x, y) => y < cut);
      partBImg = exportMasked(data, (_x, y) => y >= cut);
    }
  }

  const result: SlicedCharacterImages = {
    fullImg, partAImg, partBImg, partCImg, axis, cuts, pinCutX, innerRect, gutterEdges,
    ink: { x0: ink.x0, y0: ink.y0, x1: ink.x1, y1: ink.y1 },
  };
  cache.set(key, result);
  return result;
}

/* ---------------- 香港筆畫字形：按部件筆畫切開（唔再靠系統字型同像素估縫） ---------------- */

const STROKE_INK = '#1a120c';

function drawStrokeGroup(strokes: string[], ids: number[] | null): { canvas: HTMLCanvasElement; data: ImageData } {
  const canvas = newCanvas();
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.clearRect(0, 0, SLICE_SIZE, SLICE_SIZE);
  ctx.fillStyle = STROKE_INK;
  const k = SLICE_SIZE / 1024;
  // MMAH：1024 em，y 向上，基線 900 → 畫面 (x, 900 - y)
  ctx.setTransform(k, 0, 0, -k, 0, 900 * k);
  for (const i of ids ?? strokes.map((_, n) => n)) {
    const d = strokes[i];
    if (d) ctx.fill(new Path2D(d));
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(0, 0, SLICE_SIZE, SLICE_SIZE);
  // 同舊版一樣硬邊（像素風）
  for (let i = 0; i < img.data.length; i += 4) img.data[i + 3] = img.data[i + 3]! > 110 ? 255 : 0;
  ctx.putImageData(img, 0, 0);
  return { canvas, data: img };
}

function createFromStrokes(glyph: GlyphDef): SlicedCharacterImages {
  const key = glyph.char + '|hk-strokes';
  const hit = cache.get(key);
  if (hit) return hit;
  const strokes = glyph.strokes!;
  const zones = (glyph.zones ?? []).filter((z) => !z.disabled);
  const full = drawStrokeGroup(strokes, null);
  const ink = inkBox(full.data.data);
  const parts = glyph.parts.map((p) => drawStrokeGroup(strokes, p.strokeIds ?? []));
  const url = (i: number) => parts[i]?.canvas.toDataURL('image/png');
  const S = SLICE_SIZE;
  const structure = glyph.structure;
  const pos = (id: string) => {
    const z = zones.find((q) => q.id === id);
    return z ? Math.round(z.position * S) : undefined;
  };
  let cuts: number[] = [];
  let pinCutX: number | undefined;
  let innerRect: InnerRect | undefined;
  let gutterEdges: { x: number; y: number }[][] | undefined;
  if (structure === 'SEMI' || structure === 'ENCLOSED') {
    const b = inkBox(parts[1]!.data.data);
    innerRect = { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 };
    gutterEdges = zones.map((z) => z.path.map(([x, y]) => ({ x: x * S, y: y * S })));
    cuts = [Math.round(innerRect.x + innerRect.w / 2)];
  } else if (structure === 'PIN') {
    cuts = [pos('top-bottom') ?? S / 2];
    pinCutX = pos('bottom-left-right');
  } else {
    cuts = zones.map((z) => Math.round(z.position * S)).sort((a, b) => a - b);
  }
  const result: SlicedCharacterImages = {
    fullImg: full.canvas.toDataURL('image/png'),
    partAImg: url(0)!,
    partBImg: url(1)!,
    partCImg: parts.length > 2 ? url(2) : undefined,
    axis: sliceAxisFor(structure),
    cuts,
    pinCutX,
    innerRect,
    gutterEdges,
    ink: { x0: ink.x0, y0: ink.y0, x1: ink.x1, y1: ink.y1 },
  };
  cache.set(key, result);
  return result;
}
