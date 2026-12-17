import bank from '../../data/characterBank.json';
import otGradingConfig from '../../data/otGradingConfig.json';
import type { JudgeZone } from './slashJudge';

export type CutAxis = 'horizontal' | 'vertical';

/** 字庫 v2：切縫由 scripts/seams（按筆畫歸屬）自動產生，唔好手改。 */
export type BankCutZone = JudgeZone & {
  axis: CutAxis;
  position: number;
  /** 中位半縫寬（0–1） */
  clearance: number;
};

export type BankPart = { label: string; strokes: number[] };

export type BankCharacter = {
  char: string;
  structureType:
    | 'left-right'
    | 'top-bottom'
    | 'left-center-right'
    | 'top-center-bottom'
    | 'semi-enclosing'
    | 'full-enclosing'
    | 'pinzi';
  matchMode: 'all' | 'any-one';
  cutCount: number;
  strokeCount: number;
  parts: BankPart[];
  levelIds: number[];
  seamSource: 'auto-stroke';
  requiresAllZones: boolean;
  cutZones: BankCutZone[];
};

const bankFile = bank as unknown as { version: string; characters: BankCharacter[] };
export const BANK_VERSION = bankFile.version;
export const BANK_CHARACTERS = bankFile.characters;

export const otConfig = otGradingConfig;

const byChar = new Map(BANK_CHARACTERS.map((c) => [c.char, c]));

export function bankCharacter(char: string): BankCharacter | undefined {
  return byChar.get(char);
}

/** 可以判定嘅縫（排除內外黏埋而停用嘅邊）。 */
export function liveZones(char: string): BankCutZone[] {
  return (bankCharacter(char)?.cutZones ?? []).filter((z) => !z.disabled);
}

/** 過關要切幾多刀：all = 全部可用縫（包圍字亦要切齊全部可用縫）。 */
export function requiredCuts(char: string): number {
  const entry = bankCharacter(char);
  if (!entry) return 1;
  return entry.matchMode === 'any-one' ? 1 : liveZones(char).length;
}

/** 每一刀獨立記住，切中一條不會清走另一條。 */
export function zoneProgress(accepted: string[], zoneIds: string[]): boolean[] {
  return zoneIds.map((id) => accepted.includes(id));
}
