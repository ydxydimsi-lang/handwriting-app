/**
 * 結構島：以「筆畫歸屬」自動計算切縫（DOM-free，可喺 Node / 瀏覽器用）。
 *
 * 原理（唔再靠人手打 0.48、亦唔靠盲估像素白縫）：
 *   1. 字形 = 香港筆順資料（hanzi-writer-data + hkStrokeOrder 覆寫 / AnimCJK 繁體字形），每一筆獨立。
 *   2. 部件 = 字庫 parts + 每個部件筆畫數，按「書寫次序」將第 n 筆歸入對應部件
 *      （包圍結構按外框類型：辶廴凵 後寫、囗匚 最後一筆封口、其餘外框先寫）。
 *   3. 切縫 = 兩組部件之間嘅「等距線」（Voronoi 分界）：線上每一點離兩邊筆畫一樣遠，
 *      即係最闊、最安全嗰條白縫；遇到部件交錯（英、智）會自動變彎。
 *   4. 驗證：筆畫總數、部件上下左右次序、縫隙有冇被筆畫黏住、部件交錯程度……
 *      任何一項唔過 → status = 'review'，唔可以直接入遊戲。
 */

export type Structure = 'LR' | 'TB' | 'LMR' | 'TMB' | 'SEMI' | 'FULL' | 'PIN';
export type CharGlyph = { strokes: string[]; medians: number[][][] };
export type Issue = { level: 'error' | 'warn'; msg: string };

export const GRID = 256;
const UNIT = 1024 / GRID;
const INF = 1e12;

// ───────────────────────── 部件筆畫數 ─────────────────────────

/** 偏旁變體（唔係獨立成字或筆數同獨立字唔同）。'var' = 港台／大陸字形筆數可能唔同，用餘數補。 */
export const RADICAL_STROKES: Record<string, number | 'var'> = {
  亻: 2, 氵: 3, 扌: 3, 忄: 3, 艹: 'var', '⺮': 6, 宀: 3, 辶: 'var', 廴: 2, 阝: 2, 刂: 2, 彳: 3,
  '⺈': 2, 爫: 4, 冖: 2, 彐: 3, 卩: 2, 攵: 4, 亠: 2, 丷: 2, 冂: 2, 勹: 2, 广: 3, 尸: 3,
  户: 4, 戶: 4, 囗: 3, 匚: 2, '⺊': 2, 卜: 2, 丶: 1, 丿: 1, '𠃌': 1, 廾: 3, 亍: 3, 冋: 5,
  '𠂉': 2, 儿: 2, 几: 2, 一: 1, 八: 2, 乃: 2, 力: 2, 又: 2, 人: 2, 乞: 3, 也: 3, 巳: 3, 夕: 3,
  小: 3, 大: 3, 子: 3, 女: 3, 口: 3, 土: 3, 寸: 3, 工: 3, 心: 4, 木: 4, 日: 4, 月: 4, 王: 4,
  火: 4, 方: 4, 斤: 4, 毛: 4, 化: 4, 田: 5, 目: 5, 古: 5, 生: 5, 占: 5, 立: 5, 禾: 5, 主: 5,
  可: 5, 央: 5, 天: 4, 圭: 6, 至: 6, 先: 6, 自: 6, 聿: 6, 言: 7, 兌: 7, 兑: 7, 采: 8, 知: 8,
  或: 8, 門: 8, 韋: 9, 袁: 10, 馬: 10,
};

/** 常見混入嘅簡體／簡化部件碼位（喺香港繁體字庫標籤出現即警告）。 */
export const SIMPLIFIED_SUSPECTS = new Set('关开电刍门马鸟见贝车页讠饣纟钅东乐业头齐边这说');

export type PartSpec = { label: string; strokes?: number };

export function resolveCounts(
  total: number,
  parts: PartSpec[],
  standalone: (label: string) => number | null,
): { counts: number[]; issues: Issue[] } {
  const issues: Issue[] = [];
  const raw: (number | 'var' | null)[] = parts.map((p) => {
    if (p.strokes != null) return p.strokes;
    let sum = 0;
    for (const ch of p.label) {
      const r = RADICAL_STROKES[ch];
      if (r === 'var') return [...p.label].length === 1 ? 'var' : null;
      const n = r ?? standalone(ch);
      if (n == null) return null;
      sum += n;
    }
    return sum;
  });
  const unknown = raw.map((v, i) => (typeof v === 'number' ? -1 : i)).filter((i) => i >= 0);
  const known = raw.reduce<number>((s, v) => s + (typeof v === 'number' ? v : 0), 0);
  if (unknown.length === 1) {
    const rest = total - known;
    if (rest < 1) issues.push({ level: 'error', msg: `部件筆畫數加埋（${known}）已超過全字 ${total} 畫` });
    raw[unknown[0]!] = Math.max(1, rest);
    if (raw[unknown[0]!] !== RADICAL_STROKES[parts[unknown[0]!]!.label] && typeof RADICAL_STROKES[parts[unknown[0]!]!.label] !== 'number') {
      // var 偏旁（艹／辶）：記錄實際用咗幾畫，方便核對係咪香港字形
      issues.push({ level: 'warn', msg: `「${parts[unknown[0]!]!.label}」按字形計 ${raw[unknown[0]!]} 畫（請確認係香港字形）` });
    }
  } else if (unknown.length > 1) {
    issues.push({ level: 'error', msg: `有 ${unknown.length} 個部件唔知筆畫數：${unknown.map((i) => parts[i]!.label).join('、')}（請喺 strokes 註明）` });
    unknown.forEach((i) => (raw[i] = 1));
  }
  const counts = raw as number[];
  const sum = counts.reduce((a, b) => a + b, 0);
  if (sum !== total) {
    issues.push({
      level: 'error',
      msg: `部件筆畫 ${parts.map((p, i) => `${p.label}${counts[i]}`).join('＋')} = ${sum}，但全字 ${total} 畫 → 部件拆錯或混入異體／簡體`,
    });
  }
  return { counts, issues };
}

export type EnclosureMode = 'outer-first' | 'inner-first' | 'frame-close';
export function enclosureMode(outerLabel: string): EnclosureMode {
  if (/[辶廴凵]/u.test(outerLabel)) return 'inner-first';
  if (/[囗匚]/u.test(outerLabel)) return 'frame-close';
  return 'outer-first';
}

/** 按書寫次序將筆畫 index 分入部件。 */
export function assignStrokes(n: number, counts: number[], structure: Structure, outerLabel = ''): number[][] {
  const seq = (from: number, len: number) => Array.from({ length: Math.max(0, len) }, (_, i) => from + i);
  if (structure === 'SEMI' || structure === 'FULL') {
    const k = counts[0]!;
    const mode = enclosureMode(outerLabel);
    if (mode === 'inner-first') return [seq(n - k, k), seq(0, n - k)];
    if (mode === 'frame-close') return [[...seq(0, k - 1), n - 1], seq(k - 1, n - k)];
    return [seq(0, k), seq(k, n - k)];
  }
  const out: number[][] = [];
  let at = 0;
  for (const c of counts) {
    out.push(seq(at, Math.min(c, n - at)));
    at += c;
  }
  return out;
}

// ───────────────────────── 幾何：路徑 → 點陣 → 距離場 ─────────────────────────

type Ring = [number, number][];

/** MMAH / AnimCJK 筆畫路徑（M L Q C Z，絕對座標，y 向上，基線 900）→ 螢幕座標多邊形。 */
export function flattenPath(d: string): Ring[] {
  const toks = d.match(/[MLQCZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? [];
  const rings: Ring[] = [];
  let cur: Ring = [];
  let i = 0;
  let cmd = '';
  let x = 0;
  let y = 0;
  const num = () => parseFloat(toks[i++]!);
  const push = (px: number, py: number) => cur.push([px, 900 - py]);
  while (i < toks.length) {
    const t = toks[i]!;
    if (/^[MLQCZ]$/i.test(t)) {
      cmd = t.toUpperCase();
      i++;
      if (cmd === 'Z') {
        if (cur.length) rings.push(cur);
        cur = [];
        continue;
      }
    }
    if (cmd === 'M') {
      if (cur.length) rings.push(cur);
      cur = [];
      x = num();
      y = num();
      push(x, y);
      cmd = 'L';
    } else if (cmd === 'L') {
      x = num();
      y = num();
      push(x, y);
    } else if (cmd === 'Q') {
      const x1 = num(), y1 = num(), x2 = num(), y2 = num();
      for (let k = 1; k <= 8; k++) {
        const s = k / 8, a = (1 - s) ** 2, b = 2 * (1 - s) * s, c = s * s;
        push(a * x + b * x1 + c * x2, a * y + b * y1 + c * y2);
      }
      x = x2;
      y = y2;
    } else if (cmd === 'C') {
      const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x3 = num(), y3 = num();
      for (let k = 1; k <= 10; k++) {
        const s = k / 10, a = (1 - s) ** 3, b = 3 * (1 - s) ** 2 * s, c = 3 * (1 - s) * s * s, e = s ** 3;
        push(a * x + b * x1 + c * x2 + e * x3, a * y + b * y1 + c * y2 + e * y3);
      }
      x = x3;
      y = y3;
    } else {
      i++;
    }
  }
  if (cur.length) rings.push(cur);
  return rings;
}

export function rasterize(rings: Ring[], out = new Uint8Array(GRID * GRID)): Uint8Array {
  const edges: [number, number, number, number][] = [];
  for (const r of rings) {
    for (let k = 0; k < r.length; k++) {
      const a = r[k]!;
      const b = r[(k + 1) % r.length]!;
      edges.push([a[0] / UNIT, a[1] / UNIT, b[0] / UNIT, b[1] / UNIT]);
    }
  }
  for (let row = 0; row < GRID; row++) {
    const yc = row + 0.5;
    const xs: number[] = [];
    for (const [x1, y1, x2, y2] of edges) {
      if ((y1 <= yc && y2 > yc) || (y2 <= yc && y1 > yc)) xs.push(x1 + ((yc - y1) / (y2 - y1)) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k]! - 0.5));
      const to = Math.min(GRID - 1, Math.floor(xs[k + 1]! - 0.5));
      for (let c = from; c <= to; c++) out[row * GRID + c] = 1;
    }
  }
  return out;
}

function edt1d(f: Float64Array, n: number): Float64Array {
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    while (s <= z[k]!) {
      k--;
      s = (f[q]! + q * q - (f[v[k]!]! + v[k]! * v[k]!)) / (2 * q - 2 * v[k]!);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1]! < q) k++;
    d[q] = (q - v[k]!) ** 2 + f[v[k]!]!;
  }
  return d;
}

/** 精確歐氏距離場（Felzenszwalb），單位 = 格。 */
export function distanceField(mask: Uint8Array): Float64Array {
  const g = new Float64Array(GRID * GRID);
  const col = new Float64Array(GRID);
  for (let x = 0; x < GRID; x++) {
    for (let y = 0; y < GRID; y++) col[y] = mask[y * GRID + x] ? 0 : INF;
    const d = edt1d(col, GRID);
    for (let y = 0; y < GRID; y++) g[y * GRID + x] = d[y]!;
  }
  const row = new Float64Array(GRID);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) row[x] = g[y * GRID + x]!;
    const d = edt1d(row, GRID);
    for (let x = 0; x < GRID; x++) g[y * GRID + x] = Math.sqrt(d[x]!);
  }
  return g;
}

type BBox = { x0: number; y0: number; x1: number; y1: number; cx: number; cy: number; n: number };
export function bbox(mask: Uint8Array): BBox {
  let x0 = GRID, y0 = GRID, x1 = -1, y1 = -1, sx = 0, sy = 0, n = 0;
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (!mask[y * GRID + x]) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      sx += x; sy += y; n++;
    }
  }
  return { x0, y0, x1, y1, cx: n ? sx / n : 0, cy: n ? sy / n : 0, n };
}

const union = (...ms: Uint8Array[]) => {
  const o = new Uint8Array(GRID * GRID);
  for (const m of ms) for (let i = 0; i < o.length; i++) o[i] = o[i]! | m[i]!;
  return o;
};

// ───────────────────────── 切縫計算 ─────────────────────────

export type Seam = {
  id: string;
  orient: 'h' | 'v';
  /** 0–1 歸一化座標（螢幕方向，y 向下）。刀光引導線同判定都用呢條。 */
  path: [number, number][];
  /** 兼容舊 schema（axis/position/start/end）：直線近似。 */
  position: number;
  start: number;
  end: number;
  /** 最窄處半縫寬（0–1）。≈0 代表部件相黏。 */
  minClearance: number;
  /** 中位半縫寬（0–1）。 */
  medianClearance: number;
  /** 縫線穿過筆畫嘅長度比例（相黏位）。 */
  inkRatio: number;
  /** 縫線彎曲幅度（0–1）。 */
  bend: number;
  /** 包圍結構：呢條邊太窄（例如「四」頂），唔應該接受。 */
  disabled?: boolean;
};

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((p, q) => p - q);
  return s[Math.floor(s.length / 2)]!;
}

function simplify(pts: [number, number][], eps: number): [number, number][] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0]!, pts[pts.length - 1]!];
  let best = -1, at = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i]!;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const d = Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / len;
    if (d > best) { best = d; at = i; }
  }
  if (best <= eps) return [a, b];
  return [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)];
}

function finishSeam(
  id: string,
  orient: 'h' | 'v',
  raw: { s: number; t: number; clr: number }[],
  ink: Uint8Array,
  extend?: [number, number],
): Seam | null {
  if (raw.length < 3) return null;
  // s = 沿縫方向（h：x；v：y）；t = 縫嘅位置（h：y；v：x）
  const t = raw.map((p) => p.t);
  const smooth = raw.map((p, i) => {
    const w = t.slice(Math.max(0, i - 3), i + 4);
    return { s: p.s, t: median(w) };
  });
  const pts: [number, number][] = smooth.map((p) => (orient === 'h' ? [p.s, p.t] : [p.t, p.s]));
  // 只喺兩組部件重疊嘅範圍計等距線；兩端水平／垂直延長到成個字嘅邊（避免空白位亂彎）
  if (extend && pts.length) {
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    if (orient === 'h') {
      if (extend[0] < first[0]) pts.unshift([extend[0], first[1]]);
      if (extend[1] > last[0]) pts.push([extend[1], last[1]]);
    } else {
      if (extend[0] < first[1]) pts.unshift([first[0], extend[0]]);
      if (extend[1] > last[1]) pts.push([last[0], extend[1]]);
    }
  }
  const simp = simplify(pts, 1.0);
  let inkHit = 0, samples = 0;
  for (let k = 1; k < simp.length; k++) {
    const [ax, ay] = simp[k - 1]!;
    const [bx, by] = simp[k]!;
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 2));
    for (let j = 0; j < n; j++) {
      const x = Math.floor(ax + ((bx - ax) * j) / n);
      const y = Math.floor(ay + ((by - ay) * j) / n);
      samples++;
      if (x >= 0 && y >= 0 && x < GRID && y < GRID && ink[y * GRID + x]) inkHit++;
    }
  }
  const clr = raw.map((p) => p.clr);
  const ts = smooth.map((p) => p.t);
  const ss = [...smooth.map((p) => p.s), ...(extend ?? [])];
  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  return {
    id,
    orient,
    path: simp.map(([x, y]) => [r4(x / GRID), r4(y / GRID)]),
    position: r4(median(ts) / GRID),
    start: r4(Math.min(...ss) / GRID),
    end: r4((Math.max(...ss) + 1) / GRID),
    minClearance: r4(Math.min(...clr) / GRID),
    medianClearance: r4(median(clr) / GRID),
    inkRatio: r4(samples ? inkHit / samples : 0),
    bend: r4((Math.max(...ts) - Math.min(...ts)) / GRID),
  };
}

/** A 喺上（h）／左（v），B 喺下／右。沿每一列／行搵 dA = dB 嘅分界點。 */
export function separatingSeam(id: string, A: Uint8Array, B: Uint8Array, orient: 'h' | 'v'): Seam | null {
  const dA = distanceField(A);
  const dB = distanceField(B);
  const ink = union(A, B);
  const bb = bbox(ink);
  const ba = bbox(A);
  const bB = bbox(B);
  const raw: { s: number; t: number; clr: number }[] = [];
  const [u0, u1, t0, t1] = orient === 'h' ? [bb.x0, bb.x1, bb.y0, bb.y1] : [bb.y0, bb.y1, bb.x0, bb.x1];
  const [a0, a1, c0, c1] = orient === 'h' ? [ba.x0, ba.x1, bB.x0, bB.x1] : [ba.y0, ba.y1, bB.y0, bB.y1];
  let s0 = Math.max(a0, c0) - 4;
  let s1 = Math.min(a1, c1) + 4;
  if (s1 - s0 < 12) [s0, s1] = [u0, u1];
  s0 = Math.max(u0, s0);
  s1 = Math.min(u1, s1);
  for (let s = s0; s <= s1; s++) {
    let prev = NaN;
    for (let t = t0; t <= t1; t++) {
      const idx = orient === 'h' ? t * GRID + s : s * GRID + t;
      const f = dA[idx]! - dB[idx]!;
      if (prev < 0 && f >= 0) {
        const frac = prev / (prev - f);
        const tt = t - 1 + frac + 0.5;
        raw.push({ s: s + 0.5, t: tt, clr: Math.min(dA[idx]!, dB[idx]!) });
        break;
      }
      prev = f;
    }
  }
  return finishSeam(id, orient, raw, ink, [u0, u1 + 1]);
}

/** 包圍結構：外框 O、內部 I。逐邊（上／下／左／右）由內部向外掃，搵等距線。 */
export function enclosureSeams(O: Uint8Array, I: Uint8Array): Seam[] {
  const dO = distanceField(O);
  const dI = distanceField(I);
  const ink = union(O, I);
  const ib = bbox(I);
  const ub = bbox(ink);
  const out: Seam[] = [];
  const sides = [
    { id: 'encl-top', orient: 'h' as const, dir: -1 },
    { id: 'encl-bottom', orient: 'h' as const, dir: 1 },
    { id: 'encl-left', orient: 'v' as const, dir: -1 },
    { id: 'encl-right', orient: 'v' as const, dir: 1 },
  ];
  for (const side of sides) {
    const raw: { s: number; t: number; clr: number }[] = [];
    let cols = 0;
    const [s0, s1] = side.orient === 'h' ? [ib.x0, ib.x1] : [ib.y0, ib.y1];
    for (let s = s0; s <= s1; s++) {
      const at = (t: number) => (side.orient === 'h' ? t * GRID + s : s * GRID + t);
      // 由內部最外嗰點開始
      let t = -1;
      const tStart = side.orient === 'h' ? (side.dir < 0 ? ib.y0 : ib.y1) : side.dir < 0 ? ib.x0 : ib.x1;
      const tEnd = side.orient === 'h' ? (side.dir < 0 ? ib.y1 : ib.y0) : side.dir < 0 ? ib.x1 : ib.x0;
      for (let k = tStart; side.dir < 0 ? k <= tEnd : k >= tEnd; k -= side.dir) {
        if (I[at(k)]) { t = k; break; }
      }
      if (t < 0) continue;
      cols++;
      const limit = side.orient === 'h' ? (side.dir < 0 ? ub.y0 : ub.y1) : side.dir < 0 ? ub.x0 : ub.x1;
      let prev = dO[at(t)]! - dI[at(t)]!;
      for (let k = t + side.dir; side.dir < 0 ? k >= limit : k <= limit; k += side.dir) {
        const f = dO[at(k)]! - dI[at(k)]!;
        if (prev > 0 && f <= 0) {
          // 外面要真係有外框筆畫，先算係一條邊
          let outer = false;
          for (let q = k; side.dir < 0 ? q >= limit : q <= limit; q += side.dir) if (O[at(q)]) { outer = true; break; }
          if (outer) {
            const frac = prev / (prev - f);
            raw.push({ s: s + 0.5, t: k - side.dir + side.dir * frac + 0.5, clr: Math.min(dO[at(k)]!, dI[at(k)]!) });
          }
          break;
        }
        prev = f;
      }
    }
    if (!cols || raw.length < 0.6 * cols) continue;
    const seam = finishSeam(side.id, side.orient, raw, ink);
    if (!seam) continue;
    // 半縫寬 < 1.2 格（≈ 0.5% 字寬）= 內外黏埋，呢條邊唔接受
    if (seam.medianClearance * GRID < 1.2) seam.disabled = true;
    out.push(seam);
  }
  return out;
}

// ───────────────────────── 整字分析 ─────────────────────────

export type AnalyzeInput = {
  char: string;
  structure: Structure;
  parts: PartSpec[];
  glyph: CharGlyph;
  standalone: (label: string) => number | null;
};

export type AnalyzeResult = {
  char: string;
  structure: Structure;
  strokeCount: number;
  parts: { label: string; strokes: number[] }[];
  seams: Seam[];
  issues: Issue[];
  status: 'ok' | 'review';
};

const EXPECTED_PARTS: Record<Structure, number> = { LR: 2, TB: 2, LMR: 3, TMB: 3, SEMI: 2, FULL: 2, PIN: 3 };

export function analyze(input: AnalyzeInput): AnalyzeResult {
  const { char, structure, parts, glyph } = input;
  const n = glyph.strokes.length;
  const issues: Issue[] = [];
  if (parts.length !== EXPECTED_PARTS[structure]) {
    issues.push({ level: 'error', msg: `${structure} 應有 ${EXPECTED_PARTS[structure]} 個部件，而家有 ${parts.length} 個` });
  }
  for (const p of parts) {
    for (const ch of p.label) if (SIMPLIFIED_SUSPECTS.has(ch)) issues.push({ level: 'error', msg: `部件「${p.label}」含簡體碼位「${ch}」` });
  }
  const { counts, issues: ci } = resolveCounts(n, parts, input.standalone);
  issues.push(...ci);
  const groups = assignStrokes(n, counts, structure, parts[0]?.label ?? '');
  const masks = groups.map((g) => {
    const m = new Uint8Array(GRID * GRID);
    for (const i of g) if (glyph.strokes[i]) rasterize(flattenPath(glyph.strokes[i]!), m);
    return m;
  });
  const boxes = masks.map(bbox);
  if (boxes.some((b) => b.n === 0)) issues.push({ level: 'error', msg: '有部件冇筆畫（筆畫數分配錯）' });

  const seams: Seam[] = [];
  const add = (s: Seam | null, what: string) => (s ? seams.push(s) : issues.push({ level: 'error', msg: `${what}：搵唔到分界` }));
  const [m0, m1, m2] = masks as [Uint8Array, Uint8Array, Uint8Array | undefined];
  const [b0, b1, b2] = boxes as [BBox, BBox, BBox | undefined];
  const order = (ok: boolean, msg: string) => ok || issues.push({ level: 'error', msg });

  switch (structure) {
    case 'LR':
      order(b0.cx < b1.cx, '左部件重心唔喺右部件左邊 → 筆順／部件次序有誤');
      add(separatingSeam('lr', m0, m1, 'v'), '左右縫');
      break;
    case 'TB':
      order(b0.cy < b1.cy, '上部件重心唔喺下部件上面 → 筆順／部件次序有誤');
      add(separatingSeam('tb', m0, m1, 'h'), '上下縫');
      break;
    case 'LMR':
      order(b0.cx < b1.cx && b1.cx < b2!.cx, '左中右重心次序唔啱');
      add(separatingSeam('lm', m0, union(m1, m2!), 'v'), '左中縫');
      add(separatingSeam('mr', union(m0, m1), m2!, 'v'), '中右縫');
      break;
    case 'TMB':
      order(b0.cy < b1.cy && b1.cy < b2!.cy, '上中下重心次序唔啱');
      add(separatingSeam('tm', m0, union(m1, m2!), 'h'), '上中縫');
      add(separatingSeam('mb', union(m0, m1), m2!, 'h'), '中下縫');
      break;
    case 'PIN':
      order(b0.cy < Math.min(b1.cy, b2!.cy) && b1.cx < b2!.cx, '品字三部件位置唔啱');
      add(separatingSeam('top-bottom', m0, union(m1, m2!), 'h'), '品字上下縫');
      add(separatingSeam('bottom-left-right', m1, m2!, 'v'), '品字下左右縫');
      break;
    case 'SEMI':
    case 'FULL': {
      order(
        b1.cx > b0.x0 - 24 && b1.cx < b0.x1 + 24 && b1.cy > b0.y0 - 24 && b1.cy < b0.y1 + 24,
        '內部部件唔喺外框範圍入面 → 外框／內部筆畫分配錯',
      );
      const edges = enclosureSeams(m0, m1);
      seams.push(...edges);
      const live = edges.filter((e) => !e.disabled);
      if (!live.length) issues.push({ level: 'error', msg: '包圍結構搵唔到任何可切嘅內外框縫' });
      if (structure === 'FULL' && edges.length < 3) issues.push({ level: 'warn', msg: `全包圍只搵到 ${edges.length} 條邊` });
      break;
    }
  }

  for (const s of seams) {
    if (s.disabled) {
      issues.push({ level: 'warn', msg: `${s.id} 內外黏埋，已停用（唔會判定呢條邊）` });
      continue;
    }
    if (s.inkRatio > 0.2) issues.push({ level: 'error', msg: `${s.id} 縫線有 ${(s.inkRatio * 100).toFixed(0)}% 壓住筆畫 → 部件黏連，唔適合切` });
    else if (s.inkRatio > 0.06) issues.push({ level: 'warn', msg: `${s.id} 有少量相連筆畫（${(s.inkRatio * 100).toFixed(0)}%），刀線會穿過連接位` });
    if (s.minClearance * 1024 < 6 && s.inkRatio <= 0.06) issues.push({ level: 'warn', msg: `${s.id} 最窄位只有 ${(s.minClearance * 2048).toFixed(0)}/1024 闊` });
    if (s.bend > 0.12) issues.push({ level: 'warn', msg: `${s.id} 部件交錯（彎度 ${(s.bend * 100).toFixed(0)}%），唔可以用一條直線，要用彎線判定` });
  }
  return {
    char,
    structure,
    strokeCount: n,
    parts: parts.map((p, i) => ({ label: p.label, strokes: groups[i] ?? [] })),
    seams,
    issues,
    status: issues.some((i) => i.level === 'error') ? 'review' : 'ok',
  };
}

/** 遊戲判定用：劃線中點到彎縫嘅距離（0–1）。配合 HITBOX_MULTIPLIER 用。 */
export function distanceToSeam(pt: [number, number], seam: Pick<Seam, 'path'>): number {
  let best = Infinity;
  const p = seam.path;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1]!;
    const [bx, by] = p[i]!;
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((pt[0] - ax) * dx + (pt[1] - ay) * dy) / l2));
    best = Math.min(best, Math.hypot(pt[0] - ax - t * dx, pt[1] - ay - t * dy));
  }
  return best;
}
