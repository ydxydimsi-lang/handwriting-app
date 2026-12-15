// ==========================================
// 診斷記錄 (localStorage) — 畀將來家長 / 老師頁用
// 小朋友畫面唔會讀呢度；寫入失敗 (私隱模式 / 空間滿) 都唔影響遊戲。
// 獨立 key，唔郁 saveData.ts 嘅存檔。
// ==========================================
import type { StrokeDiagnostics } from './diagnostics';
import type { OtCheckId, OtCheckResults } from './otChecks';
import type { Tier } from './scoring';

export const DIAGNOSTICS_LOG_KEY = 'hw-diagnostics-log-v1';
/** 最多保留幾多條 (舊嘅自動刪走) */
export const DIAGNOSTICS_LOG_MAX = 300;

export interface DiagnosticsLogEntry {
  /** ISO 時間 */
  at: string;
  mode: 'practice' | 'battle';
  levelId: number;
  target: string;
  /** 最終 tier (套用 OT 檢查 + 難度之後) */
  tier: Tier;
  diagnostics: StrokeDiagnostics;
  /** 字形 tier (未套用 OT 檢查)；舊記錄冇 */
  shapeTier?: Tier;
  /** OT 檢查原始結果 + 已開啟而唔過嘅項目；舊記錄冇 */
  ot?: { checks: OtCheckResults; failed: OtCheckId[] };
}

/** 最少需要嘅 Storage 介面 (方便測試) */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readDiagnosticsLog(storage: StorageLike | null = defaultStorage()): DiagnosticsLogEntry[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(DIAGNOSTICS_LOG_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as DiagnosticsLogEntry[]) : [];
  } catch {
    return [];
  }
}

/** 加一條記錄；回傳 true = 寫入成功 */
export function appendDiagnosticsLog(entry: DiagnosticsLogEntry, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  const log = [...readDiagnosticsLog(storage), entry].slice(-DIAGNOSTICS_LOG_MAX);
  for (let keep = log.length; keep > 0; keep = Math.floor(keep / 2)) {
    try {
      storage.setItem(DIAGNOSTICS_LOG_KEY, JSON.stringify(log.slice(-keep)));
      return true;
    } catch {
      // 空間唔夠：減半再試
    }
  }
  return false;
}

export function clearDiagnosticsLog(storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.removeItem(DIAGNOSTICS_LOG_KEY);
  } catch {
    // ignore
  }
}
