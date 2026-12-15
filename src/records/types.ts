// ==========================================
// 寫字紀錄：資料格式 + 本機儲存介面
// 跟 /workspace/backend-design/writing-record-interface.md §1 / §3 (v0.1) 照寫；
// 偏差 (deviations) 見 /workspace/game-design/writing-log-schema.md：
//   • OT 檢查結果 = RecordOtResult，另一份可以改嘅標註 (store `otResults`，key = record id)，
//     唔放入 immutable WritingRecord (將來改檢查 / 預設可以重算)。
//   • RecordStore 加 setOtResult / getOtResult / listOtResults。
// 小朋友畫面只可以 add() (經 records/recorder.ts)；list / 畫圖只喺 src/adult/。
// ==========================================
import type { Tier } from '../scoring';
import type { StrokeDiagnostics } from '../diagnostics';
import type { GridType } from '../HandwritingBoard';
import type { OtCheckConfig, OtCheckId, OtCheckResults } from '../otChecks';

export const RECORD_SCHEMA_VERSION = 1 as const;
export type Difficulty = 'normal' | 'hard'; // 普通 / 困難（每個小朋友一個設定）
export type RecordMode = 'practice' | 'battle'; // 同 DiagnosticsLogEntry.mode 一樣
export type PointerKind = 'pen' | 'touch' | 'mouse';

/** [x, y, t]：x、y = canvas 座標 ÷ sizePx × 1000，取整數（出格可以 <0 或 >1000，唔 clamp）
 *  t = 由第一筆第一點起計嘅 ms（整數）。 */
export type RecPoint = [x: number, y: number, t: number];

export interface RecStroke {
  pointer: PointerKind;
  points: RecPoint[];
  /** 只限 pointer === 'pen'；同 points 一對一，0..100 整數。手指 / 滑鼠唔存。 */
  pressure?: number[];
}

/** 寫入之後唔再改（immutable）。改動只可以係「成條刪除」。 */
export interface WritingRecord {
  id: string; // UUID v4
  schemaVersion: typeof RECORD_SCHEMA_VERSION;
  childId: string;
  deviceId: string; // localStorage hw-device-id
  createdAt: string; // ISO + 時區
  appVersion: string;
  scoringVersion: number;
  sessionId?: string; // 每次入模式一個
  char: string;
  mode: RecordMode;
  levelId: number;
  itemIdx: number;
  floor?: number; // 只限 battle
  attemptNo: number; // 同一 item 第幾次交（由 1 起）
  difficulty: Difficulty;
  canvas: { sizePx: number; dpr: number; grid: GridType; inkWidthPx: number };
  durationMs: number;
  strokes: RecStroke[];
  judgement: Judgement;
}

export interface Judgement {
  tier: Tier; // 最終 tier（已套用難度 + OT 檢查），只喺大人頁顯示
  /** 只限大人頁 / 匯出。小朋友畫面永遠唔讀 */
  adult: {
    distance: number;
    leniency: number;
    orderFree: boolean;
    diagnostics: StrokeDiagnostics;
  };
}

// ---------- 本機登記資料 ----------
export type SyncState = 'local_only' | 'pending' | 'synced' | 'rejected';
export interface StoredRecord {
  record: WritingRecord;
  local: { createdAtMs: number; syncState: SyncState; syncedAt?: string; uploadTries: number };
}

// ---------- OT 覆核：可以改嘅標註，用 record id 做 key ----------
export type ReviewStatus = 'ok' | 'needs_practice' | 'misjudged';
export interface RecordReview {
  recordId: string;
  childId: string;
  status: ReviewStatus;
  otTier?: Tier;
  reviewerRole: 'ot' | 'teacher';
  reviewerId: string | null; // 本機階段 = null
  note?: string; // ≤ 140 字
  sharedWithParent: boolean;
  keep?: boolean;
  reviewedAt: string;
  rev: number;
  syncState: Exclude<SyncState, 'rejected'>;
}

// ---------- OT 檢查結果標註（偏差：backend doc 冇，見 writing-log-schema.md） ----------
export interface RecordOtResult {
  recordId: string;
  childId: string;
  /** 字形 tier（scoring.ts，未套用 OT 檢查） */
  shapeTier: Tier;
  /** 五項檢查原始結果（唔理開關） */
  checks: OtCheckResults;
  /** 寫嗰陣開咗邊幾項 */
  enabled: OtCheckConfig;
  /** 已開而嚴格檢查唔過（只作紀錄 / 提示，唔改評級） */
  failed: OtCheckId[];
  /** 小朋友見到嘅提示（檢查 id；冇 = null） */
  hint: OtCheckId | null;
  /** 提示型：已開、有出提示但唔喺 failed（例如部件距離提示門檻、offCentre）。舊紀錄冇呢欄 */
  advisory?: OtCheckId[];
  computedAt: string; // ISO + 時區
  rev: number;
}

// ---------- 本機儲存介面（§3） ----------
export interface RecordQuery {
  childId: string;
  from?: Date;
  to?: Date;
  char?: string;
  mode?: RecordMode;
  difficulty?: Difficulty;
  limit?: number; // 預設 50；新 → 舊
  beforeMs?: number;
}
export interface Tombstone { id: string; kind: 'record' | 'child'; targetId: string; deletedAt: string; synced: boolean }
export interface RecordExport {
  format: 'hw-records';
  schemaVersion: 1;
  exportedAt: string;
  records: WritingRecord[];
  reviews: RecordReview[];
  /** 偏差：多咗 OT 檢查標註 */
  otResults?: RecordOtResult[];
}

export interface RecordStore {
  readonly kind: 'indexeddb' | 'memory';
  add(rec: WritingRecord, syncState: 'local_only' | 'pending'): Promise<void>;
  get(id: string): Promise<StoredRecord | null>;
  list(q: RecordQuery): Promise<StoredRecord[]>;
  annotate(r: Omit<RecordReview, 'rev' | 'syncState'>): Promise<RecordReview>;
  getReview(recordId: string): Promise<RecordReview | null>;
  listReviews(childId: string, from?: Date, to?: Date): Promise<RecordReview[]>;
  setOtResult(r: Omit<RecordOtResult, 'rev'>): Promise<RecordOtResult>;
  getOtResult(recordId: string): Promise<RecordOtResult | null>;
  setSyncEligible(childId: string, eligible: boolean): Promise<number>;
  pendingSync(max: { records: number; bytes: number }): Promise<{ records: StoredRecord[]; reviews: RecordReview[]; tombstones: Tombstone[] }>;
  markSynced(ack: { records?: string[]; rejected?: string[]; reviews?: { recordId: string; rev: number }[]; tombstones?: string[] }, at: string): Promise<void>;
  deleteRecords(ids: string[], opts: { propagate: boolean }): Promise<number>;
  deleteByChild(childId: string, opts: { propagate: boolean }): Promise<number>;
  purgeOlderThan(cutoff: Date, opts?: { onlySynced?: boolean }): Promise<number>;
  usage(): Promise<{ records: number; approxBytes: number; quota?: number; persisted: boolean; dropped: number }>;
  export(q: RecordQuery): Promise<RecordExport>;
}

export const DEFAULT_LIST_LIMIT = 50;
export const LOCAL_KEEP_SYNCED_DAYS = 60;
export const LOCAL_RETENTION_DAYS = 365;
export const REVIEW_NOTE_MAX = 140;
