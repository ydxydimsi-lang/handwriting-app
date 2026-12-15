// ==========================================
// 大人表現摘要：本機 RecordStore 聚合（純函數，可測）
// 見 p1-adult-wire.md §5.2
// ==========================================
import type { StoredRecord, RecordMode } from '../records/types';
import type { Tier } from '../scoring';
import type { AdultRole } from '../shell/localSession';
import { canSeeTier } from '../shell/localSession';

export interface PerformanceSummary {
  totalWrites: number;
  practiceCount: number;
  battleCount: number;
  /** 好／一般／再練習（家長視野唔應顯示數字用途外的標籤） */
  tierCounts: Record<Tier, number>;
  topChars: Array<{ char: string; count: number }>;
  /** 再練習較多嘅字（最多 5） */
  needsAttention: Array<{ char: string; count: number }>;
}

export function emptySummary(): PerformanceSummary {
  return {
    totalWrites: 0,
    practiceCount: 0,
    battleCount: 0,
    tierCounts: { good: 0, okay: 0, poor: 0 },
    topChars: [],
    needsAttention: [],
  };
}

function displayChar(c: string): string {
  return c.startsWith('shape:') ? c.slice(6) : c;
}

/** 由已載入紀錄聚合（呼叫端負責日期篩選） */
export function summarizeRecords(rows: StoredRecord[]): PerformanceSummary {
  const out = emptySummary();
  const charAll = new Map<string, number>();
  const charPoor = new Map<string, number>();
  for (const s of rows) {
    const r = s.record;
    out.totalWrites += 1;
    if (r.mode === 'practice') out.practiceCount += 1;
    else out.battleCount += 1;
    out.tierCounts[r.judgement.tier] += 1;
    const ch = displayChar(r.char);
    charAll.set(ch, (charAll.get(ch) ?? 0) + 1);
    if (r.judgement.tier === 'poor') charPoor.set(ch, (charPoor.get(ch) ?? 0) + 1);
  }
  const rank = (m: Map<string, number>) =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant'))
      .slice(0, 5)
      .map(([char, count]) => ({ char, count }));
  out.topChars = rank(charAll);
  out.needsAttention = rank(charPoor);
  return out;
}

export const TIER_LABEL: Record<Tier, string> = {
  good: '好',
  okay: '一般',
  poor: '再練習',
};

export const MODE_LABEL: Record<RecordMode, string> = {
  practice: '書寫練習',
  battle: '怪獸大戰',
};

/** 家長：中性摘要句；OT／老師：可提評級 */
export function summaryBlurb(role: AdultRole, s: PerformanceSummary): string {
  if (s.totalWrites === 0) return '尚無書寫紀錄。';
  if (!canSeeTier(role)) {
    return `期間已完成書寫 ${s.totalWrites} 次。可與治療師討論進度。`;
  }
  return `期間書寫 ${s.totalWrites} 次（練習 ${s.practiceCount}・冒險 ${s.battleCount}）。`;
}
