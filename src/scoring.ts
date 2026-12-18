// ==========================================
// 手寫評分引擎 (純 TypeScript，無 DOM，可喺 Node 測試)
// ------------------------------------------
// 做法：
// 1. 學生筆跡同標準筆畫(Make Me a Hanzi medians)各自獨立「置中 + 縮放」
//    → 寫細咗、寫大咗、寫偏咗都唔影響判斷。
// 2. 整體形狀：點雲距離 (point-cloud distance)。
// 3. 逐筆比對：每筆重新取樣，用匈牙利演算法 (Hungarian) 將學生筆畫
//    配對到標準筆畫，比較位置 + 運筆方向。
//    → 「二」寫成「十」(一橫一直 ≠ 兩橫) 會被判為唔啱。
// 4. 唔會用筆畫數目評分；多咗/少咗筆主要按該筆長度扣。另：未配對標準筆總弧長佔比
//    超過 MISSING_COVERAGE.maxUnmatchedFrac → poor（漏寫改變字形必須 fail；短點 ~3% 仍可過）。
// 5. 穩健性 (2026-10 經用戶批准，會影響 tier)：
//    a. 誤觸雜點過濾：極短而且離開其他筆畫嘅一筆，如果移除後總距離更低 → 唔計
//       (唔再拉闊 bounding box)。字入面真正需要嘅短點唔會被刪。
//    b. 斷筆：連續 2–4 段首尾相接 (一筆分幾段寫) → 合併當一筆比對，唔扣分。
//    c. 連筆：一筆寫晒連續 2–4 筆 → 同標準筆畫串連後比對，只輕微扣分。
//    合併只會喺「合併後嗰對配得好貼 (MERGE_MAX_COST) 而且總成本下降」時先接受；
//    亂畫 / 錯字照樣 poor (見 tests/scoring.test.ts 第 8 組)。
// 6. 結構檢查 (2026-10，測試報告 r1 第 5 項：L5–L6 錯字收貨率 36–43%、上/土 互判 good)：
//    距離過關之後再睇「結構」有冇明顯唔同 → 有就降為 poor (distance 數值不變)：
//    a. 結構殘差：用純幾何嘅一對一配對 (唔計筆順 / 反筆罰分；多 / 少筆唔計)，
//       整個字做一次相似變換 (限 ±15° 旋轉、0.8–1.25 縮放) 對齊後嘅平均偏差。
//       門檻隨筆數收緊 (筆數多，正確字嘅隨機手震會互相抵消，錯字就唔會)。
//       部件距離中立：左右 / 上下部件帶可以各自整體平移；如果每個部件本身都寫得啱
//       (每帶殘差 ≤ 門檻 × bandWorstRel)，就用平移後嘅殘差 → 部件拉闊 / 擠埋唔會判錯。
//    b. 出頭 / 唔出頭 (≤ 3 筆，只睇差唔多垂直相交嘅 T / 十 字位)：比較接觸點前後佔該筆幾多，
//       例如「上」嘅短橫喺直筆右邊，「土」嘅短橫穿過直筆。斜點 (「下」嘅點) 唔睇。
//       r3：另加首尾點「越過比例」(chordCross)，手震令弧長失準時都捉到 土 寫成 上。
//    c. 長短倒轉 (≤ 5 筆)：兩筆平行、置中疊埋，標準明顯一長一短，學生明顯倒轉 (土 / 士)。
//       正 / 石 嘅偏一邊短筆唔睇；門檻放寬 (測試報告 r2：自然長短變化唔可以誤拒 正 / 天 / 石)。
//       v3：長短比用首尾弦長 (chord)，唔用弧長 → 手震令弧長膨脹唔會單憑曲率誤判 poor。
//    d. 框字 (口 / 田，isBoxGlyph) 殘差門檻 + fewStroke (r2：自然變化下封閉字殘差偏大)。
//       r3：唔再係所有 3–5 劃字都放寬 (會令 三↔土、日→月、木→中、目↔田 收貨)。
//       v3：fewStroke 略增，口框輕微歪／毛邊／斷筆傾向 okay；手震誤判主要靠 lengthFlip 弦長修復。
//    e. 筆畫方向 (r3，≤ 5 筆)：配對咗嘅一對，標準係橫、學生係直 (或者相反)，相差 > 50° → 錯字
//       (三↔土、木→中、目↔田 嘅主要分別)。點 / 極短筆唔睇。
//    政策中立：筆順、反筆、多 / 少筆、部件距離、寫歪位都唔會令結構檢查更嚴
//    (b、c、e 只喺筆數對得上時先做)。見 tests/scoring.test.ts 第 9 組。
// 筆順、方向、多/少筆等「診斷」喺 diagnostics.ts，唔會影響 tier。
// 結果只分三級：good / okay / poor（UI 只顯示正面短句，唔顯示分數）。
// ==========================================

export interface XY {
  x: number;
  y: number;
}

export type StrokePoints = XY[];

export type Tier = 'good' | 'okay' | 'poor';

export interface ScoreOptions {
  /** true = 唔理起筆位/方向 (Level 1 幾何圖形，例如圓形可以由任何位置開始) */
  orderFree?: boolean;
  /** 寬鬆度倍率：1 = 標準，>1 更寬鬆 */
  leniency?: number;
  /** 戰鬥模式嚴格形態檢查（放寬筆數上限至 6 / 8 / 8） */
  strict?: boolean;
}

export interface ScoreResult {
  tier: Tier;
  /** 內部距離值 (只供除錯/測試，切勿顯示畀小朋友) */
  distance: number;
}

const STROKE_SAMPLES = 24;
const CLOUD_SAMPLES = 96;
const REVERSE_PENALTY = 0.2;
const UNMATCHED_COST = 0.4;
/** 誤觸候選：長度 < 其餘筆畫 bbox 對角線 × 此比例 */
const STRAY_MAX_LEN = 0.06;
/** 誤觸候選：同其他筆畫最近距離 > 其餘筆畫 bbox 對角線 × 此比例 */
const STRAY_MIN_GAP = 0.08;
/** 斷筆：前一段終點同下一段起點距離 (正規化，字最長邊 = 1) */
const SPLIT_MAX_GAP = 0.1;
/** 連筆：每多連一筆嘅輕微成本 (乘該組權重) */
const JOIN_PENALTY = 0.05;
/** 合併 (斷筆 / 連筆) 後嗰一對嘅未加權距離上限：要配得好貼先當係斷筆 / 連筆 */
export const MERGE_MAX_COST = 0.07;
/** 斷筆 / 連筆：一次最多試串連幾多段 */
const MAX_JOIN_RUN = 4;

/** 標準：好 / 一般 嘅距離門檻 */
export const THRESHOLDS = { good: 0.065, okay: 0.15 };

/**
 * 漏寫覆蓋閘（唔靠筆數）：未配對標準筆總弧長 / 標準總弧長。
 * 短點（例如「學」漏一點 ~3%）可過；漏寫改變字形嘅筆（例如「送」走之底 ~25%）→ poor。
 * 連筆（match 合併標準筆）唔計漏寫。THRESHOLDS / DAMAGE 唔改。
 */
export const MISSING_COVERAGE = { maxUnmatchedFrac: 0.12 } as const;


/** 評分引擎修訂號：改任何會影響 tier 嘅嘢 (門檻 / 結構檢查 / 合併規則) 就 +1。
 *  寫入每條 WritingRecord，前後比較要同一版本先公平。
 *  v3 (2026-10-26)：手震／框類放寬——長短倒轉改用弦長（唔用弧長）；框字 fewStroke +0.01；
 *  可辨識手震至少 okay；上↔土 等形近仍 poor。detremor／arcChord 工具已 export 備用。
 *  v4 (2026-12-18)：orderFree 幾何圖形加形狀閘（覆蓋 + 直／彎比例），圓形唔再當正方形。 */
export const SCORING_VERSION = 4;

/**
 * 結構檢查門檻 (乘 leniency)：結構殘差上限 = base + perStroke / √筆數。
 * 1 筆 0.16、4 筆 0.125、9 筆 0.113、16 筆 0.108。
 */
export const STRUCTURE = {
  base: 0.09,
  perStroke: 0.07,
  /**
   * 框字 (口 / 田) 自然變化下殘差偏大：門檻額外 + fewStroke (測試報告 r2 第 3 項)。
   * r3：只限 isBoxGlyph (外框封閉、框內冇筆或者只有一個十字)，唔再係所有 3–5 劃字。
   * v3：0.02→0.03，口框輕微歪／毛邊／斷筆傾向 okay（錯字仍靠方向／殘差拒收）。
   */
  fewStroke: 0.03,
  fewStrokeMax: 5,
  /** 框字判斷：貼邊容差 (佔框大小) 同每邊最少覆蓋比例 */
  boxEdgeTol: 0.2,
  boxSideFrac: 0.25,
  boxTouch: 0.08,
  /** 結構殘差：相似變換最多轉幾多度 / 縮放範圍 */
  maxRotateDeg: 15,
  minScale: 0.8,
  maxScale: 1.25,
  /** 部件帶：投影重疊少過此值當分開；每帶最多可整體平移幾多 (部件距離唔影響結構檢查) */
  bandOverlap: 0.03,
  bandMaxShift: 0.25,
  /** 只當「部件距離唔同」：每個部件帶各自殘差都 ≤ 門檻 × 此值 */
  bandWorstRel: 0.87,
  /** 出頭檢查只用喺 ≤ 呢個筆數嘅字 (筆數多嘅字 T 字位太多，手震易誤判) */
  protrusionMaxStrokes: 3,
  /** 標準兩筆 (首尾連線) 夾角 ≥ 此角度先做出頭檢查 (排除斜點，例如「下」) */
  protrusionMinAngleDeg: 70,
  /** 標準兩筆相距 ≤ 此值先當有接觸 */
  protrusionRefTouch: 0.06,
  /** 學生兩筆相距 ≤ 此值先比較 (T 字位寫得唔貼都照計) */
  protrusionUserTouch: 0.15,
  /** 「一邊極短」：接觸點到筆端 ≤ max(abs, rel × 筆長) */
  /** j 筆接觸點離兩端都 ≥ max(abs, rel × j 筆長) 先當 T / 十 字位 */
  protrusionInteriorAbs: 0.08,
  protrusionInteriorRel: 0.2,
  protrusionShortAbs: 0.03,
  protrusionShortRel: 0.15,
  /** 「明顯穿過」：接觸點到筆端 ≥ max(abs, rel × 筆長) */
  protrusionLongAbs: 0.1,
  protrusionLongRel: 0.4,
  /** 首尾點越過 (chordCross)：標準越過比例 ≤ 呢個先算「唔出頭」 */
  crossRefMaxFrac: 0.02,
  /** 只睇短筆掛喺長筆上面 (上 嘅短橫)：標準 i 筆長度 ≤ j 筆 × 呢個 */
  crossRefMaxLenRatio: 0.6,
  /** 學生越過比例 ≥ 呢個、而且越過距離 ≥ crossUserMinAbs 先算「出頭」 */
  crossUserMinFrac: 0.2,
  crossUserMinAbs: 0.14,
  /** 筆畫方向矛盾：標準筆長 ≥ orientMinLen，方向相差 > orientMaxDeg 度 */
  orientMinLen: 0.25,
  orientMaxDeg: 50,
  /** 只睇少筆字 (三 / 土 / 中 / 目 / 田)：多筆字嘅短筆幾何配對易錯配，寫長寫短會誤判 */
  orientMaxStrokes: 5,
  /** 長短倒轉只用喺 ≤ 呢個筆數嘅字 */
  lengthFlipMaxStrokes: 5,
  /** 標準短 / 長 ≤ refRatio，學生短 / 長 ≥ userRatio 先算倒轉 */
  lengthFlipRefRatio: 0.75,
  lengthFlipUserRatio: 1.45,
  /** 兩筆中點沿長筆方向相差 ≤ 此值先當「置中疊埋」(土 / 士、未 / 末) */
  lengthFlipMaxCentreOffset: 0.1,
  /** 兩筆方向相差 ≤ 此角度先當平行；長嗰筆要 ≥ minLen */
  lengthFlipMaxAngleDeg: 20,
  lengthFlipMinLen: 0.25,
  /**
   * 手震／曲率 (v3)：弧長÷首尾弦長。超過 tremorArcChord 先做 detremor。
   * 只殺高頻抖動，唔改筆順／出頭／形近字判斷。
   */
  tremorArcChord: 1.18,
  /** detremor 移動平均半徑（點數）；端點保持原位 */
  detremorRadius: 2,
} as const;

export const STRICT_STRUCTURE = {
  protrusionMaxStrokes: 6,
  lengthFlipMaxStrokes: 8,
  orientMaxStrokes: 8,
} as const;

// ---------- 基本幾何 ----------

const dist = (a: XY, b: XY): number => Math.hypot(a.x - b.x, a.y - b.y);

export function strokeLength(s: StrokePoints): number {
  let len = 0;
  for (let i = 1; i < s.length; i++) len += dist(s[i - 1], s[i]);
  return len;
}

/** 首尾弦長（唔計中途抖動）。長短倒轉用呢個，避免手震弧長膨脹誤判。 */
export function chordLength(s: StrokePoints): number {
  if (s.length === 0) return 0;
  if (s.length === 1) return 0;
  return dist(s[0], s[s.length - 1]);
}

/** 弧長 / 弦長；接近 1 = 近乎直，大 = 彎或者手震。 */
export function arcChordRatio(s: StrokePoints): number {
  const c = chordLength(s);
  if (c < 1e-6) return 1;
  return strokeLength(s) / c;
}

/**
 * 輕微 detremor：移動平均壓高頻抖動，端點不變。
 * 只喺弧／弦比超標時用，折筆轉角大致保留。
 */
export function detremorStroke(s: StrokePoints, radius = STRUCTURE.detremorRadius): StrokePoints {
  if (s.length <= 2) return s.map((p) => ({ ...p }));
  const r = Math.max(1, Math.floor(radius));
  const out: StrokePoints = [];
  for (let i = 0; i < s.length; i++) {
    let x = 0, y = 0, n = 0;
    for (let k = Math.max(0, i - r); k <= Math.min(s.length - 1, i + r); k++) {
      x += s[k].x;
      y += s[k].y;
      n++;
    }
    out.push({ x: x / n, y: y / n });
  }
  out[0] = { ...s[0] };
  out[out.length - 1] = { ...s[s.length - 1] };
  return out;
}

/** 有手震嘅筆畫先 detremor；其餘原樣。 */
export function stabilizeStrokes(strokes: StrokePoints[]): StrokePoints[] {
  return strokes.map((s) => (arcChordRatio(s) >= STRUCTURE.tremorArcChord ? detremorStroke(s) : s));
}

/**
 * Make Me a Hanzi / hanzi-writer-data 嘅 median 座標係 1024 方格、y 軸向上
 * (baseline 約 900)。轉成畫布式 y 向下座標。
 */
export function mmahToCanvas(medians: number[][][]): StrokePoints[] {
  return medians.map((stroke) => stroke.map(([x, y]) => ({ x, y: 900 - y })));
}

/** 將成個字一齊置中 (bounding box 中心) 並按最長邊縮放到 1 */
export function normalizeStrokes(strokes: StrokePoints[]): StrokePoints[] {
  const pts = strokes.flat();
  if (pts.length === 0) return [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const scale = Math.max(maxX - minX, maxY - minY, 1e-6);
  return strokes.map((s) => s.map((p) => ({ x: (p.x - cx) / scale, y: (p.y - cy) / scale })));
}

/** 按弧長平均重新取樣 n 點 */
export function resample(s: StrokePoints, n: number): StrokePoints {
  if (s.length === 0) return [];
  if (s.length === 1 || n <= 1) return Array.from({ length: Math.max(n, 1) }, () => ({ ...s[0] }));
  const total = strokeLength(s);
  if (total < 1e-9) return Array.from({ length: n }, () => ({ ...s[0] }));
  const step = total / (n - 1);
  const out: StrokePoints = [{ ...s[0] }];
  let acc = 0;
  let target = step;
  for (let i = 1; i < s.length && out.length < n; i++) {
    const a = s[i - 1];
    const b = s[i];
    const seg = dist(a, b);
    while (seg > 0 && acc + seg >= target - 1e-12 && out.length < n) {
      const t = (target - acc) / seg;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      target += step;
    }
    acc += seg;
  }
  while (out.length < n) out.push({ ...s[s.length - 1] });
  return out;
}

// ---------- 整體形狀：點雲距離 ----------

function cloud(strokes: StrokePoints[], n: number): XY[] {
  const lens = strokes.map(strokeLength);
  const total = lens.reduce((a, b) => a + b, 0) || 1;
  const pts: XY[] = [];
  strokes.forEach((s, i) => {
    const k = Math.max(2, Math.round((n * lens[i]) / total));
    pts.push(...resample(s, k));
  });
  return pts;
}

function meanNearest(a: XY[], b: XY[]): number {
  if (a.length === 0 || b.length === 0) return 1;
  let sum = 0;
  for (const p of a) {
    let best = Infinity;
    for (const q of b) {
      const d = dist(p, q);
      if (d < best) best = d;
    }
    sum += best;
  }
  return sum / a.length;
}

export function cloudDistance(user: StrokePoints[], ref: StrokePoints[]): number {
  const a = cloud(user, CLOUD_SAMPLES);
  const b = cloud(ref, CLOUD_SAMPLES);
  // 用較大嗰邊：漏寫 (ref 有 user 冇) 或者亂畫 (user 有 ref 冇) 都會被發現
  return Math.max(meanNearest(a, b), meanNearest(b, a)) * 0.6 + 0.4 * ((meanNearest(a, b) + meanNearest(b, a)) / 2);
}

// ---------- 幾何圖形形狀閘 (orderFree)：防止圓形當正方形、漏畫／多畫部分 ----------

export const SHAPE_GATE = {
  tau: 0.1,
  maxMissFrac: 0.15,
  maxExtraFrac: 0.15,
  rotateMaxDeg: 10,
  rotateStepDeg: 2.5,
  minAxisScale: 0.8,
  maxAxisScale: 1.25,
  minAxisExtent: 0.15,
  resampleStep: 0.01,
  minStrokeLen: 0.08,
  straightMinChord: 0.25,
  straightMaxDevRel: 0.06,
  splitMinLen: 0.3,
  maxStraightFracDiff: 0.5,
} as const;

export interface ShapeCheck {
  missFrac: number;
  extraFrac: number;
  refStraightFrac: number;
  userStraightFrac: number;
  mismatch: boolean;
}

function farFrac(a: XY[], b: XY[], tau: number): number {
  if (a.length === 0) return 0;
  let c = 0;
  for (const p of a) {
    let m = Infinity;
    for (const q of b) {
      const d = dist(p, q);
      if (d < m) m = d;
    }
    if (m > tau) c++;
  }
  return c / a.length;
}

function bbox(pts: XY[]) {
  let a = Infinity;
  let b = Infinity;
  let c = -Infinity;
  let d = -Infinity;
  for (const p of pts) {
    a = Math.min(a, p.x);
    b = Math.min(b, p.y);
    c = Math.max(c, p.x);
    d = Math.max(d, p.y);
  }
  return { cx: (a + c) / 2, cy: (b + d) / 2, w: c - a, h: d - b };
}

/** 細角度旋轉 + 每軸 bbox 對齊（限幅），揀最貼嗰個 */
function alignCloud(user: XY[], ref: XY[]): XY[] {
  const G = SHAPE_GATE;
  const r = bbox(ref);
  let best: XY[] = user;
  let bestCost = Infinity;
  for (let deg = -G.rotateMaxDeg; deg <= G.rotateMaxDeg + 1e-9; deg += G.rotateStepDeg) {
    const t = (deg * Math.PI) / 180;
    const cs = Math.cos(t);
    const sn = Math.sin(t);
    const rot = user.map((p) => ({ x: p.x * cs - p.y * sn, y: p.x * sn + p.y * cs }));
    const u = bbox(rot);
    const k = (rw: number, uw: number) =>
      rw < G.minAxisExtent || uw < 1e-6 ? 1 : Math.min(G.maxAxisScale, Math.max(G.minAxisScale, rw / uw));
    const kx = k(r.w, u.w);
    const ky = k(r.h, u.h);
    const fitted = rot.map((p) => ({ x: (p.x - u.cx) * kx + r.cx, y: (p.y - u.cy) * ky + r.cy }));
    const cost = meanNearest(fitted, ref) + meanNearest(ref, fitted);
    if (cost < bestCost) {
      bestCost = cost;
      best = fitted;
    }
  }
  return best;
}

/** 直線墨水比例：遞歸喺最大偏離點切開；夠長又夠直 = 直段，其餘當彎 */
export function straightInkFraction(strokes: StrokePoints[]): number {
  const G = SHAPE_GATE;
  let straight = 0;
  let total = 0;
  for (const s of strokes) {
    const L = strokeLength(s);
    if (L < G.minStrokeLen) continue;
    const P = resample(s, Math.max(4, Math.round(L / G.resampleStep)));
    const step = L / (P.length - 1);
    const rec = (i: number, j: number) => {
      const len = (j - i) * step;
      const a = P[i];
      const b = P[j];
      const c = dist(a, b);
      let dev = 0;
      let k = i;
      for (let t = i + 1; t < j; t++) {
        const p = P[t];
        const v = c < 1e-6 ? dist(p, a) : Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / c;
        if (v > dev) {
          dev = v;
          k = t;
        }
      }
      if (c >= G.straightMinChord && dev <= G.straightMaxDevRel * c) {
        total += len;
        straight += len;
        return;
      }
      if (len < G.splitMinLen || j - i < 3) {
        total += len;
        return;
      }
      rec(i, k);
      rec(k, j);
    };
    rec(0, P.length - 1);
  }
  return total > 0 ? straight / total : 0;
}

/** user / ref 都要係 normalizeStrokes 之後嘅座標 */
export function checkShapeGate(user: StrokePoints[], ref: StrokePoints[]): ShapeCheck {
  const G = SHAPE_GATE;
  const R = cloud(ref, CLOUD_SAMPLES);
  const U = alignCloud(cloud(user, CLOUD_SAMPLES), R);
  const missFrac = farFrac(R, U, G.tau);
  const extraFrac = farFrac(U, R, G.tau);
  const refStraightFrac = straightInkFraction(ref);
  const userStraightFrac = straightInkFraction(user);
  const mismatch =
    missFrac > G.maxMissFrac ||
    extraFrac > G.maxExtraFrac ||
    Math.abs(userStraightFrac - refStraightFrac) > G.maxStraightFracDiff;
  return { missFrac, extraFrac, refStraightFrac, userStraightFrac, mismatch };
}

// ---------- 逐筆比對 ----------

/** 兩筆之間嘅差距：位置 + 方向 (反方向寫會加罰) */
export function strokePairCost(u: StrokePoints, r: StrokePoints): number {
  const ru = resample(u, STROKE_SAMPLES);
  const rr = resample(r, STROKE_SAMPLES);
  let fwd = 0;
  let rev = 0;
  for (let i = 0; i < STROKE_SAMPLES; i++) {
    fwd += dist(ru[i], rr[i]);
    rev += dist(ru[STROKE_SAMPLES - 1 - i], rr[i]);
  }
  fwd /= STROKE_SAMPLES;
  rev = rev / STROKE_SAMPLES + REVERSE_PENALTY;
  return Math.min(fwd, rev);
}

/** 匈牙利演算法 (最小成本配對)，cost 為 n×n 方陣，回傳 row→col */
export function hungarian(cost: number[][]): number[] {
  const n = cost.length;
  const INF = Number.POSITIVE_INFINITY;
  const u = Array.from<unknown, number>({ length: n + 1 }, () => 0);
  const v = Array.from<unknown, number>({ length: n + 1 }, () => 0);
  const p = Array.from<unknown, number>({ length: n + 1 }, () => 0);
  const way = Array.from<unknown, number>({ length: n + 1 }, () => 0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = Array.from<unknown, number>({ length: n + 1 }, () => INF);
    const used = Array.from<unknown, boolean>({ length: n + 1 }, () => false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const rowToCol = Array.from<unknown, number>({ length: n }, () => -1);
  for (let j = 1; j <= n; j++) if (p[j] > 0) rowToCol[p[j] - 1] = j - 1;
  return rowToCol;
}

/** 逐筆配對距離 (已正規化嘅筆畫；一對一，唔處理斷筆 / 連筆 — 舊版行為) */
export function strokeMatchDistance(user: StrokePoints[], ref: StrokePoints[]): number {
  return matchStrokes(user, ref, false).distance;
}

// ---------- 誤觸雜點過濾 ----------

export interface StrayFilterResult {
  kept: StrokePoints[];
  /** kept[i] 對應輸入第幾筆 */
  keptIdx: number[];
  /** 被當作誤觸而移除嘅輸入筆號 (0-based) */
  removedIdx: number[];
}

function bboxDiag(pts: XY[]): number {
  if (pts.length === 0) return 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return Math.hypot(maxX - minX, maxY - minY);
}

/**
 * 搵誤觸雜點候選：一筆「極短」(< 其餘筆畫 bbox 對角線 6%) 而且「離開其他筆畫」(> 8%)。
 * 短但貼近其他筆畫 (例如「太」嘅一點) 唔會係候選。
 * 注意：scoreHandwriting 只會喺「移除後配對更好」時先真係移除 (見 analyzeHandwriting)，
 * 所以字入面真正需要嘅短點 (例如「心」嘅點) 唔會因為呢度被刪走。
 */
export function removeStrayTaps(strokes: StrokePoints[]): StrayFilterResult {
  const keptIdx: number[] = [];
  const removedIdx: number[] = [];
  if (strokes.length < 2) {
    return { kept: strokes, keptIdx: strokes.map((_, i) => i), removedIdx };
  }
  const lens = strokes.map(strokeLength);
  strokes.forEach((s, i) => {
    const others = strokes.filter((_, j) => j !== i && !removedIdx.includes(j)).flat();
    const diag = bboxDiag(others);
    let stray = false;
    if (others.length > 0 && diag > 0 && lens[i] < STRAY_MAX_LEN * diag) {
      let near = Infinity;
      for (const p of s) for (const q of others) near = Math.min(near, dist(p, q));
      stray = near > STRAY_MIN_GAP * diag;
    }
    if (stray) removedIdx.push(i);
    else keptIdx.push(i);
  });
  if (keptIdx.length === 0) return { kept: strokes, keptIdx: strokes.map((_, i) => i), removedIdx: [] };
  return { kept: keptIdx.map((i) => strokes[i]), keptIdx, removedIdx };
}

// ---------- 斷筆 / 連筆：分組配對 ----------

export interface StrokeMatch {
  /** 學生筆畫 (清理後 index，按書寫次序)；多過一個 = 斷筆 */
  user: number[];
  /** 標準筆畫 index；多過一個 = 連筆 */
  ref: number[];
  /** 未加權成本：順向 / 反向 (反向未加罰) */
  fwd: number;
  rev: number;
}

export interface MatchResult {
  /** 加權總成本 (同舊版 strokeMatchDistance 同一尺度) */
  distance: number;
  matches: StrokeMatch[];
  unmatchedUser: number[][];
  unmatchedRef: number[][];
}

const rawMin = (c: { fwd: number; rev: number }): number => Math.min(c.fwd, c.rev);
const concat = (strokes: StrokePoints[], idx: number[]): StrokePoints => idx.flatMap((i) => strokes[i]);

function rawPair(u: StrokePoints, r: StrokePoints): { fwd: number; rev: number } {
  const ru = resample(u, STROKE_SAMPLES);
  const rr = resample(r, STROKE_SAMPLES);
  let fwd = 0;
  let rev = 0;
  for (let i = 0; i < STROKE_SAMPLES; i++) {
    fwd += dist(ru[i], rr[i]);
    rev += dist(ru[STROKE_SAMPLES - 1 - i], rr[i]);
  }
  return { fwd: fwd / STROKE_SAMPLES, rev: rev / STROKE_SAMPLES };
}

/**
 * 分組配對 (已正規化嘅筆畫)。allowMerge = false 時同舊版 strokeMatchDistance 完全一樣。
 * allowMerge = true：貪婪嘗試 (1) 合併相鄰、首尾相接嘅學生筆 (斷筆)；
 * (2) 合併相鄰標準筆 (連筆，輕微加成本)；只接受令總成本下降嘅合併。
 */
export function matchStrokes(user: StrokePoints[], ref: StrokePoints[], allowMerge = true): MatchResult {
  const nu0 = user.length;
  const nr0 = ref.length;
  if (nr0 === 0) return { distance: 1, matches: [], unmatchedUser: user.map((_, i) => [i]), unmatchedRef: [] };
  if (nu0 === 0) return { distance: UNMATCHED_COST, matches: [], unmatchedUser: [], unmatchedRef: ref.map((_, j) => [j]) };
  const refLens = ref.map(strokeLength);
  const refTotal = refLens.reduce((a, b) => a + b, 0) || 1;
  // 每筆標準筆畫嘅權重：一半平均、一半按長度 (短嘅「點」都有份量)
  const refW = refLens.map((l) => 0.5 / nr0 + 0.5 * (l / refTotal));
  const refMean = refTotal / nr0;
  const userLens = user.map(strokeLength);
  const pairCache = new Map<string, { fwd: number; rev: number }>();
  const pair = (ug: number[], rg: number[]) => {
    const key = `${ug.join('+')}|${rg.join('+')}`;
    let v = pairCache.get(key);
    if (!v) {
      v = rawPair(concat(user, ug), concat(ref, rg));
      pairCache.set(key, v);
    }
    return v;
  };

  const evaluate = (gu: number[][], gr: number[][]) => {
    const nu = gu.length;
    const nr = gr.length;
    const n = Math.max(nu, nr);
    const wr = gr.map((g) => g.reduce((a, j) => a + refW[j], 0));
    const cost: number[][] = [];
    for (let i = 0; i < n; i++) {
      const row: number[] = [];
      for (let j = 0; j < n; j++) {
        if (i < nu && j < nr) {
          const { fwd, rev } = pair(gu[i], gr[j]);
          row.push((Math.min(fwd, rev + REVERSE_PENALTY) + JOIN_PENALTY * (gr[j].length - 1)) * wr[j]);
        } else if (i < nu) {
          // 多寫咗嘅筆 (按長度，誤觸短點影響好細)
          const len = gu[i].reduce((a, k) => a + userLens[k], 0);
          row.push(UNMATCHED_COST * 0.6 * Math.min(1, len / refMean));
        } else if (j < nr) {
          row.push(UNMATCHED_COST * wr[j]); // 漏寫嘅筆
        } else row.push(0);
      }
      cost.push(row);
    }
    const assign = hungarian(cost);
    let total = 0;
    for (let i = 0; i < n; i++) total += cost[i][assign[i]];
    return { total, assign, nu, nr };
  };

  let gu = user.map((_, i) => [i]);
  let gr = ref.map((_, j) => [j]);
  let best = evaluate(gu, gr);
  if (allowMerge) {
    for (let iter = 0; iter < nu0 + nr0; iter++) {
      let cand: { gu: number[][]; gr: number[][]; ev: ReturnType<typeof evaluate> } | null = null;
      // (1) 斷筆：連續 2–4 段學生筆，每段終點貼近下一段起點
      for (let run = 2; run <= Math.min(MAX_JOIN_RUN, gu.length); run++) {
        for (let k = 0; k + run <= gu.length; k++) {
          let chained = true;
          for (let t = k; t + 1 < k + run && chained; t++) {
            const a = user[gu[t][gu[t].length - 1]];
            const b = user[gu[t + 1][0]];
            chained = a.length > 0 && b.length > 0 && dist(a[a.length - 1], b[0]) <= SPLIT_MAX_GAP;
          }
          if (!chained) continue;
          const merged = gu.slice(k, k + run).flat();
          if (!gr.some((g) => rawMin(pair(merged, g)) <= MERGE_MAX_COST)) continue;
          const ngu = [...gu.slice(0, k), merged, ...gu.slice(k + run)];
          const ev = evaluate(ngu, gr);
          if (!cand || ev.total < cand.ev.total) cand = { gu: ngu, gr, ev };
        }
      }
      // (2) 連筆：連續 2–4 筆標準筆串連 (只當學生筆數少過標準筆數先試)
      if (gu.length < gr.length) {
        for (let run = 2; run <= Math.min(MAX_JOIN_RUN, gr.length); run++) {
          for (let k = 0; k + run <= gr.length; k++) {
            const joined = gr.slice(k, k + run).flat();
            if (!gu.some((g) => rawMin(pair(g, joined)) <= MERGE_MAX_COST)) continue;
            const ngr = [...gr.slice(0, k), joined, ...gr.slice(k + run)];
            const ev = evaluate(gu, ngr);
            if (!cand || ev.total < cand.ev.total) cand = { gu, gr: ngr, ev };
          }
        }
      }
      if (!cand || cand.ev.total >= best.total - 1e-4) break;
      gu = cand.gu;
      gr = cand.gr;
      best = cand.ev;
    }
  }

  const matches: StrokeMatch[] = [];
  const unmatchedUser: number[][] = [];
  const matchedRef = new Set<number>();
  for (let i = 0; i < best.nu; i++) {
    const j = best.assign[i];
    if (j < best.nr) {
      const { fwd, rev } = pair(gu[i], gr[j]);
      matches.push({ user: gu[i], ref: gr[j], fwd, rev });
      matchedRef.add(j);
    } else unmatchedUser.push(gu[i]);
  }
  const unmatchedRef = gr.filter((_, j) => !matchedRef.has(j));
  return { distance: best.total, matches, unmatchedUser, unmatchedRef };
}

// ---------- 總評 ----------

// ---------- 結構檢查 ----------

export interface StructureCheck {
  /** 結構殘差 (加權平均，正規化單位) */
  residual: number;
  /** 呢次用嘅殘差門檻 (已乘 leniency) */
  limit: number;
  /** 出頭矛盾，例如 "0>1:start+" = 標準第 0 組喺第 1 組前面唔出頭，學生明顯出頭 (組號 = match 入面嘅次序) */
  protrusion: string[];
  /** 長短倒轉，例如 "0<2" */
  lengthFlip: string[];
  /** 筆畫方向唔同 (例如標準係橫、學生係直)，例如 "1:88" = 第 1 對差 88° */
  orientation: string[];
  /** true = 結構明顯唔同 (tier 會降為 poor) */
  mismatch: boolean;
  /**
   * 未做部件帶平移嘅殘差 (只作 OT「部件距離」檢查 / 記錄用，唔影響 tier)。
   * plainResidual 大過 limit 而 residual (部件帶) 唔大過 = 每個部件寫得啱，但部件之間距離唔同。
   */
  plainResidual: number;
  /**
   * 部件帶平移後嘅殘差 (永遠計，唔理有冇超過 limit)；只作 OT「部件距離」提示用，唔影響 tier。
   * 冇部件帶 (單一部件) = plainResidual。
   */
  bandResidual?: number;
}

interface OrientedPair {
  u: StrokePoints;
  r: StrokePoints;
  w: number;
}

/** 點到線段最近距離 + 線段參數 */
function pointSegment(p: XY, a: XY, b: XY): { d: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
  return { d: Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y), t };
}

/** 兩條線段最近距離，t / u = 兩條線段上嘅參數 */
function segmentSegment(p: XY, q: XY, r: XY, s: XY): { d: number; t: number; u: number } {
  const d1x = q.x - p.x;
  const d1y = q.y - p.y;
  const d2x = s.x - r.x;
  const d2y = s.y - r.y;
  const den = d1x * d2y - d1y * d2x;
  if (Math.abs(den) > 1e-12) {
    const t = ((r.x - p.x) * d2y - (r.y - p.y) * d2x) / den;
    const u = ((r.x - p.x) * d1y - (r.y - p.y) * d1x) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { d: 0, t, u };
  }
  const c0 = pointSegment(p, r, s);
  const c1 = pointSegment(q, r, s);
  const c2 = pointSegment(r, p, q);
  const c3 = pointSegment(s, p, q);
  let best = { d: c0.d, t: 0, u: c0.t };
  if (c1.d < best.d) best = { d: c1.d, t: 1, u: c1.t };
  if (c2.d < best.d) best = { d: c2.d, t: c2.t, u: 0 };
  if (c3.d < best.d) best = { d: c3.d, t: c3.t, u: 1 };
  return best;
}

/** 兩條折線最接近嘅位置：距離 g，及喺 a 上面由起點計嘅弧長 sa */
function closestApproach(a: StrokePoints, b: StrokePoints): { g: number; sa: number } {
  let best = { g: Infinity, sa: 0 };
  let accA = 0;
  for (let i = 1; i < a.length; i++) {
    const la = dist(a[i - 1], a[i]);
    for (let j = 1; j < b.length; j++) {
      const c = segmentSegment(a[i - 1], a[i], b[j - 1], b[j]);
      if (c.d < best.g) best = { g: c.d, sa: accA + c.t * la };
    }
    accA += la;
  }
  return best;
}

/** 相似變換 (旋轉 + 縮放有上限) 擬合：u 對齊去 target，回傳每對 (加權) 平均偏差 (偏差向量 = T(u) − target) */
function fitSimilarity(pairs: OrientedPair[], target: StrokePoints[]): (k: number, i: number) => XY {
  let sw = 0, mux = 0, muy = 0, mrx = 0, mry = 0;
  pairs.forEach((p, i) => {
    for (let k = 0; k < p.u.length; k++) {
      sw += p.w;
      mux += p.w * p.u[k].x;
      muy += p.w * p.u[k].y;
      mrx += p.w * target[i][k].x;
      mry += p.w * target[i][k].y;
    }
  });
  if (sw <= 0) return () => ({ x: 0, y: 0 });
  mux /= sw; muy /= sw; mrx /= sw; mry /= sw;
  let re = 0, im = 0, aa = 0;
  pairs.forEach((p, i) => {
    for (let k = 0; k < p.u.length; k++) {
      const ax = p.u[k].x - mux, ay = p.u[k].y - muy;
      const bx = target[i][k].x - mrx, by = target[i][k].y - mry;
      re += p.w * (ax * bx + ay * by);
      im += p.w * (ax * by - ay * bx);
      aa += p.w * (ax * ax + ay * ay);
    }
  });
  const maxRot = (STRUCTURE.maxRotateDeg * Math.PI) / 180;
  const mag = Math.min(STRUCTURE.maxScale, Math.max(STRUCTURE.minScale, Math.hypot(re, im) / Math.max(aa, 1e-9)));
  const th = Math.min(maxRot, Math.max(-maxRot, Math.atan2(im, re)));
  const c = mag * Math.cos(th);
  const s = mag * Math.sin(th);
  return (i, k) => {
    const ax = pairs[i].u[k].x - mux, ay = pairs[i].u[k].y - muy;
    return { x: c * ax - s * ay + mrx - target[i][k].x, y: s * ax + c * ay + mry - target[i][k].y };
  };
}

/**
 * 標準字按某軸分「部件帶」(左右 / 上下排、投影唔重疊嘅筆畫組)。
 * 回傳每對所屬帶號；只得一帶 = null。
 */
function componentBands(pairs: OrientedPair[], axis: 'x' | 'y'): number[] | null {
  const iv = pairs.map((p, i) => {
    let lo = Infinity, hi = -Infinity;
    for (const q of p.r) { lo = Math.min(lo, q[axis]); hi = Math.max(hi, q[axis]); }
    return { i, lo, hi };
  });
  iv.sort((a, b) => a.lo - b.lo);
  const band = Array.from<unknown, number>({ length: pairs.length }, () => 0);
  let b = 0;
  let curHi = -Infinity;
  for (const v of iv) {
    if (curHi > -Infinity && v.lo > curHi - STRUCTURE.bandOverlap) b++;
    band[v.i] = b;
    curHi = Math.max(curHi, v.hi);
  }
  return b > 0 ? band : null;
}

interface ResidualResult {
  /** 整個字一次相似變換對齊後嘅加權平均偏差 */
  plain: number;
  /** 容許部件帶整體平移後嘅殘差 (冇分帶 = plain) */
  band: number;
  /** 容許部件帶平移後，最差嗰個部件帶嘅殘差 */
  bandWorst: number;
}

/**
 * 結構殘差：整個字一次相似變換 (旋轉 + 縮放 + 平移，有上限) 對齊後嘅加權平均偏差。
 * 另外計「每個部件帶 (左右 / 上下排) 可以沿該軸整體平移」嘅版本，畀 checkStructure
 * 分辨「只係部件距離唔同」(部件距離等待用戶決定，唔可以令判定更嚴)。
 */
function similarityResidual(pairs: OrientedPair[]): ResidualResult {
  const measure = (offsetsOf: ((i: number) => XY) | null, band: number[] | null) => {
    const target = pairs.map((p, i) => {
      const o = offsetsOf ? offsetsOf(i) : { x: 0, y: 0 };
      return p.r.map((q) => ({ x: q.x + o.x, y: q.y + o.y }));
    });
    const err = fitSimilarity(pairs, target);
    let total = 0, wsum = 0;
    const bt: number[] = [];
    const bw: number[] = [];
    pairs.forEach((p, i) => {
      let e = 0;
      for (let k = 0; k < p.u.length; k++) {
        const d = err(i, k);
        e += Math.hypot(d.x, d.y);
      }
      const v = p.w * (e / p.u.length);
      total += v;
      wsum += p.w;
      const b = band ? band[i] : 0;
      bt[b] = (bt[b] ?? 0) + v;
      bw[b] = (bw[b] ?? 0) + p.w;
    });
    const worst = Math.max(0, ...bt.map((t, b) => (bw[b] > 0 ? t / bw[b] : 0)));
    return { r: wsum > 0 ? total / wsum : 0, worst };
  };
  const plain = measure(null, null).r;
  const out: ResidualResult = { plain, band: plain, bandWorst: plain };
  for (const axis of ['x', 'y'] as const) {
    const band = componentBands(pairs, axis);
    if (!band) continue;
    const nb = Math.max(...band) + 1;
    let off = Array.from<unknown, number>({ length: nb }, () => 0);
    for (let it = 0; it < 4; it++) {
      const target = pairs.map((p, i) => p.r.map((q) => (axis === 'x' ? { x: q.x + off[band[i]], y: q.y } : { x: q.x, y: q.y + off[band[i]] })));
      const err = fitSimilarity(pairs, target);
      const sum = Array.from<unknown, number>({ length: nb }, () => 0);
      const wt = Array.from<unknown, number>({ length: nb }, () => 0);
      pairs.forEach((p, i) => {
        for (let k = 0; k < p.u.length; k++) {
          sum[band[i]] += p.w * err(i, k)[axis];
          wt[band[i]] += p.w;
        }
      });
      // 平均偏移歸零 (整體平移已由相似變換處理)，每帶限 ±bandMaxShift
      const next = off.map((o, b) => o + (wt[b] > 0 ? sum[b] / wt[b] : 0));
      const mean = next.reduce((a, v, b) => a + v * wt[b], 0) / Math.max(1e-9, wt.reduce((a, v) => a + v, 0));
      off = next.map((v) => Math.max(-STRUCTURE.bandMaxShift, Math.min(STRUCTURE.bandMaxShift, v - mean)));
    }
    const m = measure((i) => (axis === 'x' ? { x: off[band[i]], y: 0 } : { x: 0, y: off[band[i]] }), band);
    if (m.r < out.band) {
      out.band = m.r;
      out.bandWorst = m.worst;
    }
  }
  return out;
}

/** 兩筆首尾連線嘅夾角 (0–90°，弧度) */
function crossAngle(a: StrokePoints, b: StrokePoints): number {
  const ax = a[a.length - 1].x - a[0].x, ay = a[a.length - 1].y - a[0].y;
  const bx = b[b.length - 1].x - b[0].x, by = b[b.length - 1].y - b[0].y;
  const c = Math.abs(ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
  return Math.acos(Math.min(1, c));
}

/**
 * a 筆首尾點越過 b 筆 (首尾連線) 幾多：ext = 越過嘅垂直距離，frac = 佔 a 筆橫跨 b 線兩邊總距離嘅比例。
 * [起點, 終點]。冇越過 = 0。
 */
function chordCross(a: StrokePoints, b: StrokePoints): { ext: [number, number]; frac: [number, number] } {
  const b0 = b[0], b1 = b[b.length - 1];
  const nx = -(b1.y - b0.y), ny = b1.x - b0.x;
  const nl = Math.hypot(nx, ny) || 1;
  const sd = (p: XY) => ((p.x - b0.x) * nx + (p.y - b0.y) * ny) / nl;
  const d0 = sd(a[0]), d1 = sd(a[a.length - 1]);
  // 以離 b 線較遠嗰端做「本身嗰邊」，只計另一端越過幾多 (避免筆端啱啱掂線時正負號亂跳)
  const anchorEnd = Math.abs(d0) >= Math.abs(d1) ? 0 : 1;
  const da = anchorEnd === 0 ? d0 : d1, dn = anchorEnd === 0 ? d1 : d0;
  const ext = Math.max(0, -dn * Math.sign(da));
  const frac = ext / (ext + Math.abs(da) || 1);
  return anchorEnd === 0 ? { ext: [0, ext], frac: [0, frac] } : { ext: [ext, 0], frac: [frac, 0] };
}

/**
 * 出頭 / 唔出頭矛盾 (例如「上」嘅短橫喺直筆一邊，「土」嘅短橫穿過直筆)。
 * 用「接觸點前面佔該筆幾多」(side fraction) 比較：標準一邊極短、學生明顯穿過，或者相反。
 */
function protrusionConflicts(pairs: OrientedPair[]): string[] {
  const out: string[] = [];
  const S = STRUCTURE;
  const lens = pairs.map((p) => ({ r: strokeLength(p.r), u: strokeLength(p.u) }));
  for (let i = 0; i < pairs.length; i++) {
    for (let j = 0; j < pairs.length; j++) {
      if (i === j) continue;
      // 只睇差唔多垂直相交嘅兩筆 (上 / 土 嘅短橫 vs 直筆)。斜嘅點 (例如「下」嘅點) 掂到或者
      // 穿過直筆係小朋友常見寫法，唔睇 (測試報告 r2 第 1 項)
      if (crossAngle(pairs[i].r, pairs[j].r) < (S.protrusionMinAngleDeg * Math.PI) / 180) continue;
      const cr = closestApproach(pairs[i].r, pairs[j].r);
      if (cr.g > S.protrusionRefTouch) continue;
      // 只睇 T / 十 字位 (接觸點喺 j 筆中段)；轉角 (兩筆都係筆端相接) 手震易誤判，唔睇
      const crj = closestApproach(pairs[j].r, pairs[i].r);
      const lj = strokeLength(pairs[j].r);
      const inner = Math.max(S.protrusionInteriorAbs, S.protrusionInteriorRel * lj);
      if (crj.sa < inner || lj - crj.sa < inner) continue;
      const cu = closestApproach(pairs[i].u, pairs[j].u);
      if (cu.g > S.protrusionUserTouch) continue;
      const lr = lens[i].r, lu = lens[i].u;
      const rSides = [cr.sa, lr - cr.sa];
      const uSides = [cu.sa, lu - cu.sa];
      // 弧長量法遇到手震 (筆畫彎彎曲曲) 會失準；再用首尾點相對 j 筆直線嘅「越過比例」睇：
      // 標準完全唔越過 (上 嘅短橫喺直筆右邊)，學生明顯越過 (土 嘅橫穿過直筆) (測試報告 r3 第 3 項)
      const cR = chordCross(pairs[i].r, pairs[j].r);
      const cU = chordCross(pairs[i].u, pairs[j].u);
      for (let k = 0; k < 2; k++) {
        const side = k === 0 ? 'start' : 'end';
        const short = (v: number, l: number) => v <= Math.max(S.protrusionShortAbs, S.protrusionShortRel * l);
        const long = (v: number, l: number) => v >= Math.max(S.protrusionLongAbs, S.protrusionLongRel * l);
        if (short(rSides[k], lr) && long(uSides[k], lu)) out.push(`${i}>${j}:${side}+`);
        else if (lr <= S.crossRefMaxLenRatio * lj && Math.max(...cR.frac) <= S.crossRefMaxFrac && cU.frac[k] >= S.crossUserMinFrac && cU.ext[k] >= S.crossUserMinAbs) out.push(`${i}>${j}:${side}x`);
        else if (long(rSides[k], lr) && short(uSides[k], lu)) out.push(`${i}>${j}:${side}-`);
      }
    }
  }
  return out;
}

/**
 * 筆畫方向矛盾：配對咗嘅一對，標準同學生嘅首尾連線方向 (唔理順逆) 相差太大，
 * 例如「三」嘅橫寫成「土」嘅直、「田」嘅中豎寫成「目」嘅中橫。點 / 極短筆唔睇。
 */
function orientationConflicts(pairs: OrientedPair[]): string[] {
  const S = STRUCTURE;
  const out: string[] = [];
  pairs.forEach((p, i) => {
    if (strokeLength(p.r) < S.orientMinLen || strokeLength(p.u) < S.orientMinLen * 0.5) return;
    const deg = (crossAngle(p.r, p.u) * 180) / Math.PI;
    if (deg > S.orientMaxDeg) out.push(`${i}:${Math.round(deg)}`);
  });
  return out;
}

/**
 * 「口 / 田」型框字：外框四邊都有筆覆蓋，框內冇筆，或者框內只有一對互相穿過嘅十字 (田)。
 * 呢類字自然寫法嘅轉角位置 (𠃍 橫直比例) 變化大，殘差偏大，先畀 fewStroke 額外門檻。
 * 日 / 目 / 月 (框內有橫，唔交叉) 唔畀：額外門檻會令「日」寫成「月」都過 (測試報告 r3 第 1 項)。
 */
export function isBoxGlyph(ref: StrokePoints[]): boolean {
  const pts = ref.flat();
  if (pts.length === 0) return false;
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x));
  const y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return false;
  // 每點離四邊嘅相對距離 [上, 右, 下, 左]
  const edgeDist = (p: XY) => [(p.y - y0) / h, (x1 - p.x) / w, (y1 - p.y) / h, (p.x - x0) / w];
  const midPoint = (st: StrokePoints) => {
    const total = strokeLength(st);
    let acc = 0;
    for (let i = 1; i < st.length; i++) {
      acc += dist(st[i - 1], st[i]);
      if (acc >= total / 2) return st[i];
    }
    return st[st.length - 1];
  };
  const interior: StrokePoints[] = [];
  const edge: StrokePoints[] = [];
  const sides = [false, false, false, false];
  for (const st of ref) {
    if (Math.min(...edgeDist(midPoint(st))) > STRUCTURE.boxEdgeTol) {
      interior.push(st);
      continue;
    }
    edge.push(st);
    // 外框筆：貼住邊嘅點夠多先算覆蓋嗰邊 (𠃍 一筆覆蓋上 + 右)
    for (let side = 0; side < 4; side++) {
      const n = st.filter((p) => edgeDist(p)[side] <= STRUCTURE.boxEdgeTol).length;
      if (n >= st.length * STRUCTURE.boxSideFrac) sides[side] = true;
    }
  }
  if (!sides.every(Boolean)) return false;
  // 封閉：每筆外框筆都同另一筆外框筆相接 (小 / 心 嘅筆分開，唔算框)
  if (!edge.every((st, i) => edge.some((o, j) => i !== j && closestApproach(st, o).g <= STRUCTURE.boxTouch))) return false;
  if (interior.length === 0) return true;
  if (interior.length !== 2) return false;
  const [a2, b2] = interior;
  const c = closestApproach(a2, b2);
  const la = strokeLength(a2);
  return c.g <= STRUCTURE.protrusionRefTouch && c.sa > 0.25 * la && c.sa < 0.75 * la;
}

/** 兩筆中點沿 b 筆方向嘅相差 (正規化單位) */
function centreOffset(a: StrokePoints, b: StrokePoints): number {
  const mid = (st: StrokePoints) => ({ x: (st[0].x + st[st.length - 1].x) / 2, y: (st[0].y + st[st.length - 1].y) / 2 });
  const ma = mid(a), mb = mid(b);
  const dx = b[b.length - 1].x - b[0].x, dy = b[b.length - 1].y - b[0].y;
  const l = Math.hypot(dx, dy) || 1;
  return ((ma.x - mb.x) * dx + (ma.y - mb.y) * dy) / l;
}

/** 長短倒轉：兩筆差唔多平行、置中疊埋，標準明顯一短一長，學生倒轉。
 *  v3：用首尾弦長（chord）而唔係弧長——手震令弧長膨脹唔會單憑曲率誤判；
 *  士↔土 等真正長短倒轉（端點跨度倒轉）仍然捉到。 */
function lengthFlips(pairs: OrientedPair[]): string[] {
  const S = STRUCTURE;
  const out: string[] = [];
  const axial = (st: StrokePoints) => {
    const a = Math.atan2(st[st.length - 1].y - st[0].y, st[st.length - 1].x - st[0].x);
    return a < 0 ? a + Math.PI : a;
  };
  const maxAng = (S.lengthFlipMaxAngleDeg * Math.PI) / 180;
  // 標準／學生都用弦長：平行短筆嘅「幾長」睇端點跨度，唔睇中途抖動
  const lens = pairs.map((p) => ({ r: chordLength(p.r), u: chordLength(p.u) }));
  for (let i = 0; i < pairs.length; i++) {
    for (let j = 0; j < pairs.length; j++) {
      if (i === j || lens[j].r < S.lengthFlipMinLen) continue;
      let da = Math.abs(axial(pairs[i].r) - axial(pairs[j].r));
      da = Math.min(da, Math.PI - da);
      if (da > maxAng) continue;
      if (lens[i].r / lens[j].r > S.lengthFlipRefRatio) continue;
      // 只睇「疊埋、置中對齊」嘅兩筆 (土 / 士、未 / 末 嘅兩橫)：沿長筆方向，兩筆中點相差要細。
      // 正 / 石 嘅短橫、短豎本身偏一邊，自然寫法長短變化大，唔睇 (測試報告 r2 第 2 項)
      if (Math.abs(centreOffset(pairs[i].r, pairs[j].r)) > S.lengthFlipMaxCentreOffset) continue;
      if (lens[i].u / Math.max(lens[j].u, 1e-6) >= S.lengthFlipUserRatio) out.push(`${i}<${j}`);
    }
  }
  return out;
}

/**
 * 結構檢查 (已正規化、已配對)。用自己一套純幾何一對一配對：
 * 成本 = 未加權點距 (順 / 逆取較細，唔罰反筆) × 標準筆權重；多 / 少嘅筆免費留空。
 */
export function checkStructure(
  user: StrokePoints[],
  ref: StrokePoints[],
  match: MatchResult,
  leniency = 1,
  strict = false,
): StructureCheck {
  const gu = [...match.matches.map((m) => m.user), ...match.unmatchedUser];
  const gr = [...match.matches.map((m) => m.ref), ...match.unmatchedRef];
  const nr0 = ref.length;
  const fewBoost = nr0 >= 3 && nr0 <= STRUCTURE.fewStrokeMax && isBoxGlyph(ref) ? STRUCTURE.fewStroke : 0;
  const limit = (STRUCTURE.base + STRUCTURE.perStroke / Math.sqrt(Math.max(1, nr0)) + fewBoost) * leniency;
  const none: StructureCheck = { residual: 0, limit, protrusion: [], lengthFlip: [], orientation: [], mismatch: false, plainResidual: 0, bandResidual: 0 };
  if (gu.length === 0 || gr.length === 0) return none;
  const refLens = ref.map(strokeLength);
  const refTotal = refLens.reduce((a, b) => a + b, 0) || 1;
  const wOf = (g: number[]) => g.reduce((a, j) => a + 0.5 / nr0 + 0.5 * (refLens[j] / refTotal), 0);
  const U = gu.map((g) => resample(concat(user, g), STROKE_SAMPLES));
  const R = gr.map((g) => resample(concat(ref, g), STROKE_SAMPLES));
  const n = Math.max(gu.length, gr.length);
  const cost: number[][] = [];
  const flip: boolean[][] = [];
  for (let i = 0; i < n; i++) {
    const row: number[] = [];
    const frow: boolean[] = [];
    for (let j = 0; j < n; j++) {
      if (i < gu.length && j < gr.length) {
        let f = 0, b = 0;
        for (let k = 0; k < STROKE_SAMPLES; k++) {
          f += dist(U[i][k], R[j][k]);
          b += dist(U[i][STROKE_SAMPLES - 1 - k], R[j][k]);
        }
        row.push((Math.min(f, b) / STROKE_SAMPLES) * wOf(gr[j]));
        frow.push(b < f);
      } else {
        row.push(0);
        frow.push(false);
      }
    }
    cost.push(row);
    flip.push(frow);
  }
  const assign = hungarian(cost);
  const pairs: OrientedPair[] = [];
  for (let i = 0; i < gu.length; i++) {
    const j = assign[i];
    if (j < gr.length) pairs.push({ u: flip[i][j] ? [...U[i]].reverse() : U[i], r: R[j], w: wOf(gr[j]) });
  }
  if (pairs.length === 0) return none;
  const res = similarityResidual(pairs);
  // 部件距離唔同 (每個部件本身都寫得啱，只係左右 / 上下拉闊或擠埋)：用部件帶殘差，唔會因此判錯
  const spacingOnly = res.band <= limit && res.bandWorst <= limit * STRUCTURE.bandWorstRel;
  const residual = res.plain > limit && spacingOnly ? res.band : res.plain;
  // 出頭 / 長短：只喺筆數對得上時做 (多 / 少筆唔會令檢查更嚴)
  const countsMatch = gu.length === gr.length;
  const lim = strict ? STRICT_STRUCTURE : STRUCTURE;
  const protrusion = countsMatch && nr0 <= lim.protrusionMaxStrokes ? protrusionConflicts(pairs) : [];
  const lengthFlip = countsMatch && nr0 <= lim.lengthFlipMaxStrokes ? lengthFlips(pairs) : [];
  const orientation = countsMatch && nr0 <= lim.orientMaxStrokes ? orientationConflicts(pairs) : [];
  const mismatch = residual > limit || protrusion.length > 0 || lengthFlip.length > 0 || orientation.length > 0;
  return { residual, limit, protrusion, lengthFlip, orientation, mismatch, plainResidual: res.plain, bandResidual: res.band };
}

export interface HandwritingAnalysis extends ScoreResult {
  /** 清理後 (去空筆 + 誤觸) 每筆對應輸入第幾筆 (0-based) */
  keptIdx: number[];
  /** 當作誤觸移除嘅輸入筆號 (0-based) */
  strayIdx: number[];
  /** 正規化後嘅學生 / 標準筆畫 (診斷用) */
  user: StrokePoints[];
  ref: StrokePoints[];
  /** 結構檢查 (orderFree 幾何圖形、或者距離已經 poor = null) */
  structure: StructureCheck | null;
  /** 逐筆配對結果 (orderFree 幾何圖形 = null) */
  match: MatchResult | null;
  orderFree: boolean;
  /**
   * true = tier 被 MISSING_COVERAGE 拉成 poor，而距離／結構本來唔係 poor。
   * 畀戰鬥普通難度封頂用（amendment 2026-10-22）；練習唔用。
   */
  missingCoverageForced: boolean;
  /** orderFree 幾何圖形形狀閘 (非 orderFree / 已 poor = null) */
  shapeCheck?: ShapeCheck | null;
}

/** 評分 + 保留配對細節 (畀 diagnostics.ts 用)；tier 同 scoreHandwriting 完全一樣 */

/** 未配對標準筆總弧長佔比（match.unmatchedRef 內嘅原始筆 index） */
export function unmatchedRefFrac(ref: StrokePoints[], match: MatchResult): number {
  const lens = ref.map(strokeLength);
  const total = lens.reduce((a, b) => a + b, 0);
  if (total <= 1e-9) return 0;
  let miss = 0;
  for (const g of match.unmatchedRef) for (const j of g) miss += lens[j] ?? 0;
  return miss / total;
}

export function analyzeHandwriting(
  userRaw: StrokePoints[],
  refRaw: StrokePoints[],
  opts: ScoreOptions = {},
): HandwritingAnalysis {
  const leniency = opts.leniency ?? 1;
  const orderFree = !!opts.orderFree;
  const nonEmptyIdx = userRaw.map((s, i) => (s.length > 0 ? i : -1)).filter((i) => i >= 0);
  const userClean = nonEmptyIdx.map((i) => userRaw[i]);
  const totalLen = userClean.reduce((a, s) => a + strokeLength(s), 0);
  const empty = { keptIdx: nonEmptyIdx, strayIdx: [], user: [], ref: [], match: null, structure: null, orderFree, missingCoverageForced: false, shapeCheck: null };
  if (userClean.length === 0 || totalLen < 1e-6) return { tier: 'poor', distance: Infinity, ...empty };

  const ref = normalizeStrokes(refRaw);
  const measure = (idx: number[]) => {
    // v3：手震放寬主要靠 lengthFlip 用弦長（唔喺呢度 detremor——折筆／ㄱ／corner
    // 合法弧弦比 >1.18，移動平均會削轉角，令 L1／L2 自訂路徑 exact copy 誤判）。
    const user = normalizeStrokes(idx.map((i) => userClean[i]));
    const dCloud = cloudDistance(user, ref);
    if (orderFree) return { user, distance: dCloud, match: null };
    const match = matchStrokes(user, ref, true);
    return { user, distance: 0.4 * dCloud + 0.6 * match.distance, match };
  };
  // 誤觸過濾：候選逐粒試，移除後總距離有改善先接受
  const candidates = removeStrayTaps(userClean).removedIdx;
  let kept = userClean.map((_, i) => i);
  let best = measure(kept);
  for (const c of candidates) {
    const trial = kept.filter((i) => i !== c);
    if (trial.length === 0) continue;
    const m = measure(trial);
    if (m.distance < best.distance - 1e-4) {
      kept = trial;
      best = m;
    }
  }
  const keptIdx = kept.map((i) => nonEmptyIdx[i]);
  const strayIdx = nonEmptyIdx.filter((_, i) => !kept.includes(i));
  const { user, distance, match } = best;
  // 幾何圖形只比整體形狀，所以門檻收緊少少
  const shapeFactor = orderFree ? 0.75 : 1;
  const good = THRESHOLDS.good * leniency * shapeFactor;
  const okay = THRESHOLDS.okay * leniency * shapeFactor;
  let tier: Tier = distance <= good ? 'good' : distance <= okay ? 'okay' : 'poor';
  // 幾何圖形：點雲距離分唔到圓／方、漏畫／多畫 → 形狀閘唔過 = poor（distance 不變）
  const shapeCheck = orderFree && tier !== 'poor' ? checkShapeGate(user, ref) : null;
  if (shapeCheck?.mismatch) tier = 'poor';
  // 結構檢查：距離過關但結構明顯係另一個字 → poor (distance 數值不變)
  const structure = !orderFree && match && tier !== 'poor' ? checkStructure(user, ref, match, leniency, !!opts.strict) : null;
  if (structure?.mismatch) tier = 'poor';
  // 漏寫覆蓋：距離 / 結構過關但少咗明顯比例嘅標準筆 → poor（唔改 distance）
  let missingCoverageForced = false;
  if (match && tier !== 'poor' && unmatchedRefFrac(ref, match) > MISSING_COVERAGE.maxUnmatchedFrac) {
    tier = 'poor';
    missingCoverageForced = true;
  }
  return { tier, distance, keptIdx, strayIdx, user, ref, match, structure, orderFree, missingCoverageForced, shapeCheck };
}

export function scoreHandwriting(
  userRaw: StrokePoints[],
  refRaw: StrokePoints[],
  opts: ScoreOptions = {},
): ScoreResult {
  const { tier, distance } = analyzeHandwriting(userRaw, refRaw, opts);
  return { tier, distance };
}
