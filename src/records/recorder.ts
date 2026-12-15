// ==========================================
// 小朋友畫面專用：交卷之後 fire-and-forget 寫入 RecordStore
// PracticeMode / BattleMode 只可以叫 recordSubmission() / newRecordSessionId()
// —— 唔准 list / render / 讀 judgement（rules 測試會查）。
// 永遠唔 await：setFeedback 唔使等儲存。
// ==========================================
import { DEFAULT_CHILD_SETTINGS, effectiveChecks, generateUuid, getOrCreateChildId, loadActiveChildSettings } from '../childSettings';
import type { GridType, RawStroke } from '../HandwritingBoard';
import type { Judgement as JudgeOut } from '../judge';
import { openRecordStore, type LazyRecordStore } from './idbStore';
import { buildWritingRecord, getOrCreateDeviceId, hasInk } from './buildRecord';
import { isoWithOffset } from './memoryStore';
import type { RecordMode, RecordStore } from './types';

let storeSingleton: RecordStore | LazyRecordStore | null = null;

/** 本機 RecordStore 單例（開 app 閒置時開 IDB；測試可注入） */
export function getRecordStore(): RecordStore {
  if (!storeSingleton) storeSingleton = openRecordStore();
  return storeSingleton;
}
export function setRecordStoreForTests(s: RecordStore | null): void {
  storeSingleton = s;
}

/** 每次入模式（mount）叫一次 → sessionId */
export function newRecordSessionId(): string {
  return generateUuid();
}

/** sessionId|mode|levelId|itemIdx|char → attemptNo（由 1 起） */
const attemptCounts = new Map<string, number>();
export function resetAttemptCountsForTests(): void {
  attemptCounts.clear();
}
function nextAttempt(sessionId: string, mode: RecordMode, levelId: number, itemIdx: number, char: string): number {
  const k = `${sessionId}|${mode}|${levelId}|${itemIdx}|${char}`;
  const n = (attemptCounts.get(k) ?? 0) + 1;
  attemptCounts.set(k, n);
  return n;
}

export interface RecordSubmissionInput {
  rawStrokes: RawStroke[];
  judged: JudgeOut;
  mode: RecordMode;
  levelId: number;
  itemIdx: number;
  floor?: number;
  char: string;
  sessionId: string;
  canvas: { sizePx: number; dpr: number; grid: GridType; inkWidthPx: number };
  orderFree: boolean;
  leniency: number;
}

/**
 * 砌 WritingRecord + OT 標註，void store.add / setOtResult（唔 await）。
 * 空白筆跡 → null（skip）；成功排程 → record id。
 * 載入筆順失敗嗰次由 caller 唔好叫呢個。
 */
export function recordSubmission(input: RecordSubmissionInput): string | null {
  if (!hasInk(input.rawStrokes)) return null;
  let settings;
  try {
    settings = loadActiveChildSettings();
  } catch {
    settings = { ...DEFAULT_CHILD_SETTINGS };
  }
  const enabled = effectiveChecks(settings);
  const childId = getOrCreateChildId();
  const deviceId = getOrCreateDeviceId();
  const attemptNo = nextAttempt(input.sessionId, input.mode, input.levelId, input.itemIdx, input.char);
  const rec = buildWritingRecord({
    rawStrokes: input.rawStrokes,
    char: input.char,
    mode: input.mode,
    levelId: input.levelId,
    itemIdx: input.itemIdx,
    floor: input.floor,
    attemptNo,
    sessionId: input.sessionId,
    difficulty: settings.difficulty,
    canvas: input.canvas,
    judgement: {
      tier: input.judged.tier,
      adult: {
        distance: input.judged.distance,
        leniency: input.leniency,
        orderFree: input.orderFree,
        diagnostics: input.judged.diagnostics,
      },
    },
    childId,
    deviceId,
  });
  const store = getRecordStore();
  void store.add(rec, 'local_only').catch(() => {});
  void store
    .setOtResult({
      recordId: rec.id,
      childId,
      shapeTier: input.judged.shapeTier,
      checks: input.judged.checks,
      enabled,
      failed: input.judged.failed,
      hint: input.judged.hint,
      advisory: input.judged.advisory ?? [],
      computedAt: isoWithOffset(),
    })
    .catch(() => {});
  return rec.id;
}
