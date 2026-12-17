// ==========================================
// OT 書寫檢查 (大人可開；結果只作提示 / 紀錄，唔改評級)
// ------------------------------------------
// 五項檢查 (筆順、運筆方向、筆畫數目、部件距離、寫喺格仔中間)，全部建基於
// diagnostics.ts 嘅逐筆診斷 + scoring.ts 嘅分析結果；純函數，可喺 Node 測試。
//
// 評級規則：
// - 練習模式：難度只減少輔助；OT / 難度唔改 tier（2026-10-12）。
// - 戰鬥／地下城（amendment 2026-10-22）：漏筆／加筆／部件太遠喺「普通」最多一般；
//   「困難」可以由呢三項去到差。其他 OT（方向／筆順／偏格）仍然只提示。
// 關閉咗嘅檢查照計照記錄，但唔出提示、唔改評級。
//
// 預設開 / 關：按自然寫法 (手震、長短、歪位、大細、斷筆、誤觸) 嘅「寫啱都被判唔過」比率決定：
// 任何一個實際模型 > 5% 就預設關閉 (量度結果見 game-design/ot-fp-results.md)：
//   運筆方向 ≤0.05% → 開；部件距離 0% → 開；筆順 6.9% / 8.8% → 關；
//   筆畫數目 5.2% / 5.1% → 關；寫喺中間 7.7% → 關。
// ==========================================
import type { StrokeDiagnostics } from './diagnostics';
import type { HandwritingAnalysis, StrokePoints, StructureCheck, Tier } from './scoring';

export const OT_CHECK_IDS = ['strokeCount', 'order', 'direction', 'spacing', 'offCentre'] as const;
export type OtCheckId = (typeof OT_CHECK_IDS)[number];

/** pass = 過；fail = 唔過；na = 唔適用 (例如幾何圖形冇筆順、單一部件冇部件距離) */
export type OtStatus = 'pass' | 'fail' | 'na';
export type OtCheckResults = Record<OtCheckId, OtStatus>;
export type OtCheckConfig = Record<OtCheckId, boolean>;
export type Difficulty = 'normal' | 'hard';
export const DIFFICULTIES: readonly Difficulty[] = ['normal', 'hard'];

/**
 * 每項檢查預設開 / 關 (量度結果見 game-design/ot-fp-results.md)。
 * 寫啱嘅自然變化樣本被判唔過 > 5% (任何一個模型) → 預設關閉，大人可以喺設定頁開返。
 */
export const OT_CHECK_DEFAULTS: OtCheckConfig = {
  strokeCount: false, // natvar2 moderate 5.2%、harness jitter_moderate 5.1%
  order: false, // natvar2 moderate 6.9%、harness jitter_moderate 8.8%
  direction: true, // ≤ 0.05%
  spacing: true, // 0%
  offCentre: false, // natvar3 moderate 7.7%
};

export const OT_THRESHOLDS = {
  /** 字嘅外框中心離格仔中心 (佔格仔邊長) 超過呢個 = 寫歪咗 */
  offCentreMax: 0.15,
  /** 部件距離：未平移殘差 > 門檻 × 呢個，而部件帶平移後 ≤ 門檻 (每個部件本身寫得啱) */
  spacingRel: 1,
};

/** 提示優先次序 (最重要排先)：寫齊每一筆 → 筆順 → 方向 → 部件距離 → 寫喺中間 */
export const OT_HINT_PRIORITY: readonly OtCheckId[] = ['strokeCount', 'order', 'direction', 'spacing', 'offCentre'];

/** 大人睇嘅名稱 */
export const OT_CHECK_LABELS: Record<OtCheckId, string> = {
  strokeCount: '筆畫數目（漏寫 / 多寫 / 連筆）',
  order: '筆順',
  direction: '運筆方向',
  spacing: '部件距離',
  offCentre: '寫喺格仔中間',
};

export interface OtCheckInput {
  analysis: HandwritingAnalysis;
  diagnostics: StrokeDiagnostics;
  /** 原始輸入筆畫 (畫布座標) */
  userRaw: StrokePoints[];
  /** 寫字格邊長 (px，正方形) */
  boardSize: number;
}

/** 計算五項檢查 (唔理開定關、唔理難度) */
export function runOtChecks({ analysis: a, diagnostics: d, userRaw, boardSize }: OtCheckInput): OtCheckResults {
  const structured = !a.orderFree && !!a.match;
  const strokeCount: OtStatus = !structured ? 'na' : d.missing.length || d.extra.length || d.joined.length ? 'fail' : 'pass';
  const order: OtStatus = !d.order.applicable ? 'na' : d.order.correct ? 'pass' : 'fail';
  const direction: OtStatus = !structured ? 'na' : d.reversed.length ? 'fail' : 'pass';
  let spacing: OtStatus = 'na';
  const st = a.structure;
  if (st && st.plainResidual > st.residual + 1e-9) {
    // 部件帶平移有作用 (多過一個部件)：先睇距離
    spacing = st.plainResidual > st.limit * OT_THRESHOLDS.spacingRel && st.residual <= st.limit ? 'fail' : 'pass';
  } else if (st) {
    spacing = 'pass';
  }
  let offCentre: OtStatus = 'na';
  const kept = a.keptIdx.map((i) => userRaw[i]).filter((s) => s && s.length);
  const pts = kept.flat();
  if (pts.length && boardSize > 0) {
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const off = Math.max(Math.abs(cx - boardSize / 2), Math.abs(cy - boardSize / 2)) / boardSize;
    offCentre = off > OT_THRESHOLDS.offCentreMax ? 'fail' : 'pass';
  }
  return { strokeCount, order, direction, spacing, offCentre };
}

/** 有效設定：預設 + 大人改過嘅 (未知 key 唔理) */
export function resolveCheckConfig(overrides?: Partial<Record<string, unknown>> | null): OtCheckConfig {
  const out = { ...OT_CHECK_DEFAULTS };
  if (overrides) for (const id of OT_CHECK_IDS) if (typeof overrides[id] === 'boolean') out[id] = overrides[id] as boolean;
  return out;
}

/**
 * 練習模式：冇 OT 檢查改評級（2026-10-12）。
 * 戰鬥模式另見 OT_BATTLE_GRADE_CHECKS（漏／多筆、部件距離）。
 */
export const OT_TIER_CHECKS: readonly OtCheckId[] = [];

/**
 * 戰鬥／地下城先會同難度一齊改 tier 嘅 OT（amendment 2026-10-22）：
 * 漏筆／加筆（strokeCount）、部件太遠（spacing）。
 * 普通：呢啲導致嘅差 → 封頂一般；困難：可以去到差。
 * offCentre / direction / order 永遠唔入呢度。
 */
export const OT_BATTLE_GRADE_CHECKS: readonly OtCheckId[] = ['strokeCount', 'spacing'];

/** 遊戲模式：練習唔改 tier；戰鬥先套難度封頂／降級 */
export type JudgeMode = 'practice' | 'battle';

/**
 * 會出提示 / 寫入紀錄 failed 欄嘅檢查（嚴格結果）。offCentre 永遠走 advisory 路徑
 *（見 judge.ts），唔入呢度。
 */
export const OT_RECORD_CHECKS: readonly OtCheckId[] = ['strokeCount', 'order', 'direction', 'spacing'];

export interface DifficultyApplyOpts {
  /** 預設 practice：唔改 tier。戰鬥先套 amendment 封頂／降級。 */
  mode?: JudgeMode;
  /** scoring 層 MISSING_COVERAGE 單獨拉成 poor（距離／結構本來過關） */
  missingCoverageForced?: boolean;
}

export interface DifficultyOutcome {
  /** 最終 tier（練習 = 字形；戰鬥普通可封頂；戰鬥困難可降級） */
  tier: Tier;
  /** 已開啟而嚴格檢查唔過（按提示優先次序；唔包括 offCentre）；紀錄 / 提示用 */
  failed: OtCheckId[];
  /** 最多一個提示 (最重要嗰項)；冇 = null */
  hint: OtCheckId | null;
}

/**
 * 收集已開而唔過嘅 OT 檢查 → 提示 + 紀錄；戰鬥模式先用難度改 tier。
 *
 * 戰鬥（amendment 2026-10-22）：
 * - 普通：漏筆／加筆／部件太遠 → 最多一般（含 MISSING_COVERAGE force-poor 封頂）
 * - 困難：同上已開檢查唔過 → 可以去到差；MISSING_COVERAGE 照差
 * 練習：永遠 = shapeTier（同 2026-10-12）。
 * 最終 tier = poor 時唔出 OT 提示。offCentre 唔入 failed。
 */
export function applyDifficulty(
  shapeTier: Tier,
  checks: OtCheckResults,
  enabled: OtCheckConfig,
  difficulty: Difficulty,
  opts: DifficultyApplyOpts = {},
): DifficultyOutcome {
  const mode = opts.mode ?? 'practice';
  const gradeFails = OT_BATTLE_GRADE_CHECKS.filter((id) => enabled[id] && checks[id] === 'fail');
  const missAddFar = gradeFails.length > 0 || !!opts.missingCoverageForced;

  let tier = shapeTier;
  if (mode === 'battle' && missAddFar) {
    if (difficulty === 'hard') {
      // 困難：漏／多／太遠可以去到差（已開嘅 OT 或 coverage force）
      if (gradeFails.length > 0 || opts.missingCoverageForced) tier = 'poor';
    } else {
      // 普通：呢三項單獨導致嘅差 → 封頂一般（錯字／亂畫等獨立 poor 唔封）
      if (tier === 'poor' && opts.missingCoverageForced) tier = 'okay';
      // 已開 strokeCount／spacing 唔過：唔再由 good 降到 poor（維持字形；最多提示）
    }
  }

  if (tier === 'poor') return { tier: 'poor', failed: [], hint: null };
  const failed = OT_HINT_PRIORITY.filter(
    (id) => enabled[id] && checks[id] === 'fail' && (OT_RECORD_CHECKS as readonly string[]).includes(id),
  );
  if (failed.length === 0) return { tier, failed, hint: null };
  return { tier, failed, hint: failed[0] };
}

/**
 * 難度 → 輔助 UI（描紅 / 筆順示範）。評分完全唔用呢個。
 * Hard：隱藏練習模式描紅同筆順示範；Normal：保留。
 * App 經 loadActiveAssistance → PracticeMode / HandwritingBoard 接線。
 */
export function assistanceForDifficulty(difficulty: Difficulty): { showTracingGuide: boolean; showStrokeOrderDemo: boolean } {
  if (difficulty === 'hard') return { showTracingGuide: false, showStrokeOrderDemo: false };
  return { showTracingGuide: true, showStrokeOrderDemo: true };
}

// ---------- 提示型檢查 (round 5)：只出提示 + 記錄，唔改 tier ----------
/**
 * 部件距離「提示」門檻：部件帶平移令殘差明顯細咗 = 部件本身寫得啱，只係拉得太開 / 擠得太埋。
 * 量度 (/workspace/game-design/scoring-tighten-progress.md ROUND 5)：自然手震 mild 0/2010、
 * moderate 2/2007；左右 / 上下拉開 20–30% 或擠埋 20–30% 約 25–85% 會提示。
 * 嚴格嘅 spacing 檢查結果仍會寫入 failed（紀錄），但同樣唔改評級。
 */
export const SPACING_ADVISORY = {
  /** (未平移殘差 − 部件帶殘差) ÷ 結構門檻 */
  gainRel: 0.4,
  /** (未平移殘差 − 部件帶殘差) ÷ 未平移殘差 */
  ratio: 0.5,
};

export function spacingAdvisory(st: StructureCheck | null | undefined): boolean {
  if (!st || !(st.limit > 0) || !(st.plainResidual > 0) || typeof st.bandResidual !== 'number') return false;
  const gain = st.plainResidual - st.bandResidual;
  return gain / st.limit > SPACING_ADVISORY.gainRel && gain / st.plainResidual > SPACING_ADVISORY.ratio;
}

export interface AdvisoryOutcome extends DifficultyOutcome {
  /** 已開、值得提示但唔喺 failed 嘅檢查 (例如部件距離提示門檻、offCentre) */
  advisory: OtCheckId[];
}

/**
 * 加提示型檢查：tier 永遠唔變；字形差少少唔出提示；
 * 冇其他已開檢查唔過嗰陣，提示改用第一個 advisory。
 */
export function applyAdvisory(out: DifficultyOutcome, shapeTier: Tier, candidates: OtCheckId[], enabled: OtCheckConfig): AdvisoryOutcome {
  if (shapeTier === 'poor') return { ...out, advisory: [] };
  const advisory = OT_HINT_PRIORITY.filter((id) => candidates.includes(id) && enabled[id] && !out.failed.includes(id));
  return { ...out, hint: out.hint ?? advisory[0] ?? null, advisory };
}

/** 方向提示：看第一筆反方向的標準筆是由上而下還是由左至右 */
function directionHint(a: HandwritingAnalysis, d: StrokeDiagnostics): string {
  const s = a.ref[(d.reversed[0] ?? 1) - 1];
  if (!s || s.length < 2) return '請依筆畫方向書寫';
  const dx = s[s.length - 1].x - s[0].x, dy = s[s.length - 1].y - s[0].y;
  if (Math.abs(dy) >= Math.abs(dx) && dy > 0) return '請由上向下寫';
  if (Math.abs(dx) > Math.abs(dy) && dx > 0) return '請由左向右寫';
  return '請依筆畫方向書寫';
}

/** 兒童可見一句提示（書面繁中、正面、無數字） */
export function hintText(id: OtCheckId, a: HandwritingAnalysis, d: StrokeDiagnostics): string {
  switch (id) {
    case 'strokeCount':
      if (d.missing.length) return '請寫齊每一筆';
      if (d.joined.length) return '請一筆一筆分開寫';
      return '每一筆寫一次即可';
    case 'order':
      return '請依照筆順書寫';
    case 'direction':
      return directionHint(a, d);
    case 'spacing':
      return '請將各部分寫整齊';
    case 'offCentre':
      return '請寫在格中';
  }
}

/** 全部可能出現的提示（測試用：確保無數字／分數） */
export const ALL_HINT_TEXTS = [
  '請寫齊每一筆',
  '請一筆一筆分開寫',
  '每一筆寫一次即可',
  '請依照筆順書寫',
  '請由上向下寫',
  '請由左向右寫',
  '請依筆畫方向書寫',
  '請將各部分寫整齊',
  '請寫在格中',
  '這一筆不用出頭',
  '這一筆要出頭',
  '這一筆不用穿過',
  '留意筆畫的長短',
  '留意筆畫是橫還是直',
  '各部分不要太開或太擠',
  '寫得不錯，請再寫工整一點',
];
