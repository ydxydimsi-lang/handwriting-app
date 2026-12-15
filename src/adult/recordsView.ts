// ==========================================
// 大人紀錄頁嘅純邏輯 (round 5)：香港時間顯示 / 篩選日子、分頁 (載入更多)、
// 記憶體暫存提示。冇 React / DOM，可以喺 Node 測試。
// ==========================================
import type { Difficulty, OtCheckId } from '../otChecks';
import type { RecordQuery, RecordStore, StoredRecord } from '../records/types';

export const HK_TIME_ZONE = 'Asia/Hong_Kong';
/** 香港冇夏令時間，長期 UTC+8 */
const HK_OFFSET = '+08:00';
export const RECORDS_PAGE_SIZE = 50;

const hkFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: HK_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function hkParts(d: Date): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of hkFmt.formatToParts(d)) out[p.type] = p.value;
  return out;
}

/** ISO (任何時區，包括 Z) / Date → 「2026-10-05 13:31:00」香港時間，唔理部機設咩時區 */
export function formatHkDateTime(t: string | number | Date): string {
  const d = t instanceof Date ? t : new Date(t);
  if (Number.isNaN(d.getTime())) return String(t);
  const p = hkParts(d);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

/** 篩選用嘅 <input type=date> 值 (香港日子) */
export function hkInputDate(d: Date): string {
  const p = hkParts(d);
  return `${p.year}-${p.month}-${p.day}`;
}
/** 「2026-10-05」→ 香港當日 00:00:00.000 */
export function hkStartOfDay(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000${HK_OFFSET}`);
}
/** 「2026-10-05」→ 香港當日 23:59:59.999 */
export function hkEndOfDay(ymd: string): Date {
  return new Date(`${ymd}T23:59:59.999${HK_OFFSET}`);
}

/** IndexedDB 用唔到 (記憶體暫存) 時俾大人睇嘅提示；正常儲存 = null */
export function storageNotice(kind: RecordStore['kind']): string | null {
  if (kind !== 'memory') return null;
  return '注意：此裝置暫時未能長期儲存書寫紀錄（瀏覽器不支援或正使用私隱瀏覽）。紀錄僅暫時保留，關閉或重新載入後將會消失。';
}

/** 等 lazy store 開好 (如果有 ready)，再讀實際儲存類型 */
export async function resolveStoreKind(store: RecordStore): Promise<RecordStore['kind']> {
  const lazy = store as RecordStore & { ready?: () => Promise<RecordStore> };
  if (typeof lazy.ready === 'function') {
    try {
      return (await lazy.ready()).kind;
    } catch {
      return 'memory';
    }
  }
  return store.kind;
}

export interface RecordsPage {
  rows: StoredRecord[];
  hasMore: boolean;
}

/** 第一頁：多攞一條嚟知有冇下一頁 */
export async function loadFirstPage(store: RecordStore, q: Omit<RecordQuery, 'limit' | 'beforeMs'>, pageSize = RECORDS_PAGE_SIZE): Promise<RecordsPage> {
  const list = await store.list({ ...q, limit: pageSize + 1 });
  return { rows: list.slice(0, pageSize), hasMore: list.length > pageSize };
}

/**
 * 載入更多：由最後一條嘅時間 (包括同一毫秒) 再攞，用 id 去重，
 * 唔會因為兩條同一毫秒而漏咗。返回「已有 + 新」。
 */
export async function loadNextPage(
  store: RecordStore,
  q: Omit<RecordQuery, 'limit' | 'beforeMs'>,
  existing: StoredRecord[],
  pageSize = RECORDS_PAGE_SIZE,
): Promise<RecordsPage> {
  if (existing.length === 0) return loadFirstPage(store, q, pageSize);
  const lastMs = existing[existing.length - 1].local.createdAtMs;
  const ties = existing.filter((s) => s.local.createdAtMs === lastMs).length;
  const seen = new Set(existing.map((s) => s.record.id));
  const list = await store.list({ ...q, beforeMs: lastMs + 1, limit: pageSize + ties + 1 });
  const fresh = list.filter((s) => !seen.has(s.record.id));
  return { rows: [...existing, ...fresh.slice(0, pageSize)], hasMore: fresh.length > pageSize };
}

/** 非同步列表查詢防競態：每次 reload 派新 seq；舊回應嘅 seq 唔匹配就唔好 setState。 */
export function createLoadGuard() {
  let seq = 0;
  return {
    /** 開始一次新請求；同時令所有舊請求過期 */
    begin(): number {
      seq += 1;
      return seq;
    },
    /** 回應仲係唔係最新一次 */
    isCurrent(id: number): boolean {
      return id === seq;
    },
    /** 測試／清理用 */
    current(): number {
      return seq;
    },
  };
}

/**
 * 大人紀錄頁 OT 結果標籤（2026-10-12：OT / 難度永遠唔改評級）：
 * - failed 或 advisory →「只作提示，冇改評級」
 * difficulty / shapeTier 保留參數畀舊呼叫端，唔再產生「因此降為一般 / 要寫過」。
 */
export function otImpactLabel(
  id: OtCheckId,
  opts: {
    failed: readonly OtCheckId[];
    advisory?: readonly OtCheckId[] | null;
    difficulty: Difficulty;
    /** 字形 tier（未套用 OT）；保留相容，唔再影響文案 */
    shapeTier?: 'good' | 'okay' | 'poor';
  },
): string | null {
  void opts.difficulty;
  void opts.shapeTier;
  if (opts.failed.includes(id) || opts.advisory?.includes(id)) return '只作提示，冇改評級';
  return null;
}
