// ==========================================
// 一次書寫嘅完整判斷：字形 (scoring.ts) + 逐筆診斷 + OT 檢查
// 練習：OT / 難度唔改 tier。戰鬥：普通漏／多／太遠最多一般；困難可以去到差。
// 純函數。
// ==========================================
import { battleVerdict, type BattleVerdict } from './battleStrict';
import { diagnoseFromAnalysis, type StrokeDiagnostics } from './diagnostics';
import {
  applyAdvisory,
  applyDifficulty,
  spacingAdvisory,
  hintText,
  runOtChecks,
  type Difficulty,
  type JudgeMode,
  type OtCheckConfig,
  type OtCheckId,
  type OtCheckResults,
} from './otChecks';
import { analyzeHandwriting, type StrokePoints, type Tier } from './scoring';

export interface JudgeOptions {
  orderFree?: boolean;
  leniency?: number;
  boardSize: number;
  difficulty: Difficulty;
  enabled: OtCheckConfig;
  /** 預設 practice（唔改 tier）。戰鬥先套難度封頂／降級。 */
  mode?: JudgeMode;
}

export interface Judgement {
  /** 字形判斷（未套戰鬥難度封頂／降級） */
  shapeTier: Tier;
  /** 最終 tier（練習 = shapeTier；戰鬥可因難度調整） */
  tier: Tier;
  distance: number;
  diagnostics: StrokeDiagnostics;
  /** 五項檢查原始結果 (唔理開關) */
  checks: OtCheckResults;
  /** 已開啟而嚴格檢查唔過（紀錄用；唔包括 offCentre） */
  failed: OtCheckId[];
  hint: OtCheckId | null;
  /** 提示型：已開、出提示 / 記錄；offCentre 永遠 hint-only */
  advisory: OtCheckId[];
  /** 小朋友睇嘅提示 (最多一句) */
  hintText: string | null;
  /** 戰鬥嚴格判定（只有 mode === 'battle' 先計算） */
  battle: BattleVerdict | null;
}

export function judgeHandwriting(userRaw: StrokePoints[], refRaw: StrokePoints[], opts: JudgeOptions): Judgement {
  const mode = opts.mode ?? 'practice';
  const analysis = analyzeHandwriting(userRaw, refRaw, {
    orderFree: opts.orderFree,
    leniency: opts.leniency,
    strict: mode === 'battle',
  });
  const userStrokeCount = userRaw.filter((s) => s.length > 0).length;
  const diagnostics = diagnoseFromAnalysis(analysis, userStrokeCount, refRaw.length);
  const checks = runOtChecks({ analysis, diagnostics, userRaw, boardSize: opts.boardSize });
  const base = applyDifficulty(analysis.tier, checks, opts.enabled, opts.difficulty, {
    mode,
    missingCoverageForced: analysis.missingCoverageForced,
  });
  // 提示型：部件距離明顯拉開/擠埋；寫偏格 (offCentre 永遠 hint-only)
  // applyAdvisory 用最終 tier 決定出唔出提示（戰鬥普通封頂後仍可提示）
  const advisoryIds: OtCheckId[] = [];
  if (spacingAdvisory(analysis.structure)) advisoryIds.push('spacing');
  if (checks.offCentre === 'fail') advisoryIds.push('offCentre');
  const out = applyAdvisory(base, base.tier, advisoryIds, opts.enabled);
  return {
    shapeTier: analysis.tier,
    tier: out.tier,
    distance: analysis.distance,
    diagnostics,
    checks,
    failed: out.failed,
    hint: out.hint,
    advisory: out.advisory,
    hintText: out.hint ? hintText(out.hint, analysis, diagnostics) : null,
    battle: mode === 'battle' ? battleVerdict(analysis, diagnostics, checks) : null,
  };
}