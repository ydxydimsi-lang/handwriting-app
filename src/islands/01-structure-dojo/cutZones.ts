import bank from '../../data/characterBank.json';
import otGradingConfig from '../../data/otGradingConfig.json';

export type CutAxis = 'horizontal' | 'vertical';

export type BankCutZone = {
  id: string;
  axis: CutAxis;
  position: number;
  start: number;
  end: number;
  tolerance: number;
};

export type BankCharacter = {
  char: string;
  structureType: string;
  cutCount: number;
  parts: string[];
  levelIds: number[];
  seamSource: 'audited' | 'catalog';
  requiresAllZones: boolean;
  cutZones: BankCutZone[];
};

const characters = bank.characters as BankCharacter[];

export const otConfig = otGradingConfig;

export function bankCharacter(char: string): BankCharacter | undefined {
  return characters.find((item) => item.char === char);
}

/** 已核對過部件縫的字，判定線跟字庫，不用自動像素谷。 */
export function auditedZone(char: string, taskIndex: number): BankCutZone | null {
  const entry = bankCharacter(char);
  if (!entry || entry.seamSource !== 'audited') return null;
  return entry.cutZones[taskIndex] ?? null;
}

/** 每一刀獨立記住，切中一條不會清走另一條。 */
export function zoneProgress(accepted: string[], zoneIds: string[]): boolean[] {
  return zoneIds.map((id) => accepted.includes(id));
}
