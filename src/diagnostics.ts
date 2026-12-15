// ==========================================
// 逐筆診斷 (per-stroke diagnostics) — 只作記錄，唔影響 tier
// ------------------------------------------
// 重用 scoring.ts 嘅配對結果 (analyzeHandwriting)，輸出：
// - 筆順：按書寫次序列出配對到嘅標準筆號、inversion 數、MAE、邊幾筆次序唔啱
// - 運筆方向：邊幾筆反方向寫 (只評長度夠嘅筆，短「點」唔報)
// - 少筆 / 多筆：未寫嘅標準筆、對唔到任何標準筆嘅學生筆
// - 斷筆 / 連筆：一筆分幾段寫、一筆寫晒幾筆
// - 誤觸雜點：被忽略嘅學生筆
// 所有筆號都係 1-based (第 1 筆 = 1)；標準筆號跟香港筆順 (getReference 已套用 override)。
// 小朋友畫面唔會顯示；只寫入 diagnosticsLog 畀將來家長 / 老師頁用。
// ==========================================
import { analyzeHandwriting, strokeLength, type HandwritingAnalysis, type ScoreOptions, type StrokePoints, type Tier } from './scoring';

/** 配對到嘅一對要幾貼先當「有寫到嗰筆」(未加權、正規化距離) */
export const DIAG_MATCH_MAX = 0.2;
/** 判斷方向：標準筆長度 (正規化，字最長邊 = 1) 要夠長 */
export const DIAG_DIRECTION_MIN_LEN = 0.15;
/** 判斷方向：反向要明顯好過順向 */
const DIAG_DIRECTION_MARGIN = 0.02;

export interface StrokeOrderDiagnostics {
  /** false = 幾何圖形 (orderFree)，唔評筆順 */
  applicable: boolean;
  /** 按學生書寫次序，寫咗邊幾筆標準筆 (1-based) */
  sequence: number[];
  /** 逆序對數目 (0 = 次序完全正確) */
  inversions: number;
  /** 平均位置偏差 (mean absolute error，0 = 正確) */
  mae: number;
  correct: boolean;
  /** 寫嘅位置同應有位置唔同嘅標準筆 (1-based) */
  outOfOrder: number[];
}

export interface PerStrokeDiagnostics {
  /** 標準筆 (1-based；連筆時多過一個) */
  ref: number[];
  /** 學生筆 (1-based，原始輸入次序；斷筆時多過一個) */
  user: number[];
  /** 未加權距離 (正規化) */
  cost: number;
  reversed: boolean;
}

export interface StrokeDiagnostics {
  version: 1;
  refStrokeCount: number;
  /** 學生寫咗幾多筆 (未扣誤觸) */
  userStrokeCount: number;
  /** 當作誤觸而忽略嘅學生筆 (1-based) */
  strayTaps: number[];
  order: StrokeOrderDiagnostics;
  /** 反方向寫嘅標準筆 (1-based) */
  reversed: number[];
  /** 漏寫 (或者寫得太離譜) 嘅標準筆 (1-based) */
  missing: number[];
  /** 多出 / 對唔到嘅學生筆 (1-based) */
  extra: number[];
  /** 斷筆：一筆標準筆分幾段寫 */
  split: { ref: number; user: number[] }[];
  /** 連筆：一筆學生筆寫晒幾筆標準筆 */
  joined: { user: number; ref: number[] }[];
  perStroke: PerStrokeDiagnostics[];
}

export interface Assessment {
  tier: Tier;
  distance: number;
  diagnostics: StrokeDiagnostics;
}

function orderStats(sequence: number[]): Omit<StrokeOrderDiagnostics, 'applicable'> {
  let inversions = 0;
  for (let i = 0; i < sequence.length; i++) {
    for (let j = i + 1; j < sequence.length; j++) if (sequence[i] > sequence[j]) inversions++;
  }
  const sorted = [...sequence].sort((a, b) => a - b);
  let err = 0;
  const outOfOrder: number[] = [];
  sequence.forEach((r, i) => {
    const expected = sorted.indexOf(r);
    err += Math.abs(expected - i);
    if (expected !== i) outOfOrder.push(r);
  });
  const mae = sequence.length ? Math.round((err / sequence.length) * 100) / 100 : 0;
  return { sequence, inversions, mae, correct: inversions === 0, outOfOrder: outOfOrder.sort((a, b) => a - b) };
}

/** 由評分分析結果整理診斷 (純函數) */
export function diagnoseFromAnalysis(a: HandwritingAnalysis, userStrokeCount: number, refStrokeCount: number): StrokeDiagnostics {
  const strayTaps = a.strayIdx.map((i) => i + 1);
  const base: StrokeDiagnostics = {
    version: 1,
    refStrokeCount,
    userStrokeCount,
    strayTaps,
    order: { applicable: false, sequence: [], inversions: 0, mae: 0, correct: true, outOfOrder: [] },
    reversed: [],
    missing: [],
    extra: [],
    split: [],
    joined: [],
    perStroke: [],
  };
  if (a.orderFree || !a.match) return base;

  const toRaw = (i: number) => a.keptIdx[i] + 1;
  const confident = a.match.matches.filter((m) => Math.min(m.fwd, m.rev) <= DIAG_MATCH_MAX);
  const weak = a.match.matches.filter((m) => Math.min(m.fwd, m.rev) > DIAG_MATCH_MAX);

  const perStroke: PerStrokeDiagnostics[] = confident.map((m) => {
    const refLen = strokeLength(m.ref.flatMap((j) => a.ref[j]));
    const reversed = refLen >= DIAG_DIRECTION_MIN_LEN && m.rev + DIAG_DIRECTION_MARGIN < m.fwd;
    return {
      ref: m.ref.map((j) => j + 1),
      user: m.user.map(toRaw),
      cost: Math.round(Math.min(m.fwd, m.rev) * 1000) / 1000,
      reversed,
    };
  });

  // 筆順：按學生第一筆嘅書寫次序排，展開連筆
  const sequence = [...perStroke].sort((x, y) => x.user[0] - y.user[0]).flatMap((p) => p.ref);
  const missing = [...a.match.unmatchedRef.flat(), ...weak.flatMap((m) => m.ref)].map((j) => j + 1).sort((x, y) => x - y);
  const extra = [...a.match.unmatchedUser.flat(), ...weak.flatMap((m) => m.user)].map(toRaw).sort((x, y) => x - y);

  return {
    ...base,
    order: { applicable: true, ...orderStats(sequence) },
    reversed: perStroke.filter((p) => p.reversed).flatMap((p) => p.ref).sort((x, y) => x - y),
    missing,
    extra,
    split: perStroke.filter((p) => p.user.length > 1 && p.ref.length === 1).map((p) => ({ ref: p.ref[0], user: p.user })),
    joined: perStroke.filter((p) => p.ref.length > 1 && p.user.length === 1).map((p) => ({ user: p.user[0], ref: p.ref })),
    perStroke: perStroke.sort((x, y) => x.ref[0] - y.ref[0]),
  };
}

/**
 * 評分 + 診斷。tier / distance 同 scoreHandwriting 完全一樣 (同一個 analyzeHandwriting)；
 * 診斷只係附加資料，唔會改 tier。
 */
export function assessHandwriting(userRaw: StrokePoints[], refRaw: StrokePoints[], opts: ScoreOptions = {}): Assessment {
  const a = analyzeHandwriting(userRaw, refRaw, opts);
  const userStrokeCount = userRaw.filter((s) => s.length > 0).length;
  return { tier: a.tier, distance: a.distance, diagnostics: diagnoseFromAnalysis(a, userStrokeCount, refRaw.length) };
}
