// ==========================================
// 戰鬥模式嚴格判定（OT 標準）：
// - 筆畫數錯（漏筆、多筆、連筆）、形態錯（出頭／穿過／長短／橫直）、部件位置錯、或者 tier = okay → 唔過，要求重寫並給具體提示
// - 練習模式唔用呢個判定
// ==========================================
import type { StrokeDiagnostics } from './diagnostics';
import { spacingAdvisory, type OtCheckResults } from './otChecks';
import type { HandwritingAnalysis } from './scoring';

/** okay 在 0.065–0.11 且結構無錯 → 戰鬥當「一般」命中（半傷）；超過 0.11 先要求寫工整一點重寫 */
export const NEAT_REWRITE_DISTANCE = 0.11;

export type BattleFault =
  | 'missing'
  | 'extra'
  | 'joined'
  | 'protrude'
  | 'needProtrude'
  | 'cross'
  | 'length'
  | 'orientation'
  | 'spacing'
  | 'neat'
  | 'shape';

export interface BattleVerdict {
  pass: boolean;
  fault: BattleFault | null;
  hint: string | null;
}

export function battleVerdict(a: HandwritingAnalysis, d: StrokeDiagnostics, checks: OtCheckResults): BattleVerdict {
  let fault: BattleFault | null = null;
  let hint: string | null = null;

  if (d.missing.length > 0) {
    fault = 'missing';
    hint = '請寫齊每一筆';
  } else if (d.extra.length > 0) {
    fault = 'extra';
    hint = '每一筆寫一次即可';
  } else if (d.joined.length > 0) {
    fault = 'joined';
    hint = '請一筆一筆分開寫';
  } else if (a.structure?.protrusion.some((p) => p.endsWith('+'))) {
    fault = 'protrude';
    hint = '這一筆不用出頭';
  } else if (a.structure?.protrusion.some((p) => p.endsWith('-'))) {
    fault = 'needProtrude';
    hint = '這一筆要出頭';
  } else if (a.structure?.protrusion.some((p) => p.endsWith('x'))) {
    fault = 'cross';
    hint = '這一筆不用穿過';
  } else if ((a.structure?.lengthFlip.length ?? 0) > 0) {
    fault = 'length';
    hint = '留意筆畫的長短';
  } else if ((a.structure?.orientation.length ?? 0) > 0) {
    fault = 'orientation';
    hint = '留意筆畫是橫還是直';
  } else if (checks.spacing === 'fail' || spacingAdvisory(a.structure)) {
    fault = 'spacing';
    hint = '各部分不要太開或太擠';
  } else if (a.tier === 'okay' && a.distance > NEAT_REWRITE_DISTANCE) {
    fault = 'neat';
    hint = '寫得不錯，請再寫工整一點';
  } else if (a.tier === 'poor') {
    fault = 'shape';
    hint = null;
  }

  return { pass: fault === null && (a.tier === 'good' || a.tier === 'okay'), fault, hint };
}
