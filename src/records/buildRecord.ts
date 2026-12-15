// ==========================================
// 由 getRawStrokes() + 判斷結果砌一條 immutable WritingRecord
// 座標：canvas CSS px ÷ sizePx × 1000，取整（出格唔 clamp）
// t：相對第一筆第一點嘅 ms（整數）
// id：UUID v4（generateUuid：randomUUID → getRandomValues → Math.random）
// ==========================================
import { generateUuid, type RandomSource } from '../childSettings';
import type { RawStroke } from '../HandwritingBoard';
import { SCORING_VERSION } from '../scoring';
import { APP_VERSION } from './appInfo';
import { isoWithOffset } from './memoryStore';
import {
  RECORD_SCHEMA_VERSION,
  type Difficulty,
  type Judgement,
  type PointerKind,
  type RecPoint,
  type RecStroke,
  type RecordMode,
  type WritingRecord,
} from './types';
import type { GridType } from '../HandwritingBoard';

export const DEVICE_ID_KEY = 'hw-device-id';

/** 裝置 UUID（localStorage hw-device-id）；第一次產生，之後重用 */
export function getOrCreateDeviceId(
  store: { getItem(k: string): string | null; setItem(k: string, v: string): void } = safeLocalStorage(),
  src?: RandomSource,
): string {
  try {
    const existing = store.getItem(DEVICE_ID_KEY);
    if (existing && existing.trim()) return existing;
  } catch {
    /* 讀唔到 */
  }
  const id = generateUuid(src);
  try {
    store.setItem(DEVICE_ID_KEY, id);
  } catch {
    /* 寫唔到：今次照用 */
  }
  return id;
}

function safeLocalStorage(): { getItem(k: string): string | null; setItem(k: string, v: string): void } {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    /* 私隱模式 */
  }
  const mem = new Map<string, string>();
  return {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };
}

export function normalizePointer(raw: string): PointerKind {
  if (raw === 'pen' || raw === 'touch' || raw === 'mouse') return raw;
  return 'mouse';
}

/** 量化一點：x/y → 0–1000 比例（唔 clamp）；t → 相對 t0 嘅 ms */
export function quantizePoint(x: number, y: number, t: number, sizePx: number, t0: number): RecPoint {
  const s = sizePx > 0 ? sizePx : 1;
  return [Math.round((x / s) * 1000), Math.round((y / s) * 1000), Math.round(t - t0)];
}

/** pressure：0..1（或瀏覽器值）→ 0..100 整數；缺就當 50 */
export function quantizePressure(p: number | undefined): number {
  if (typeof p !== 'number' || !Number.isFinite(p)) return 50;
  const n = p > 1 ? p : p * 100; // 有啲裝置已經係 0..100
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function rawToRecStrokes(raw: RawStroke[], sizePx: number): { strokes: RecStroke[]; durationMs: number } {
  let t0: number | null = null;
  let tLast = 0;
  const strokes: RecStroke[] = [];
  for (const s of raw) {
    if (!s.points.length) continue;
    if (t0 === null) t0 = s.points[0].time;
    const pointer = normalizePointer(s.pointerType);
    const points: RecPoint[] = [];
    const pressure: number[] = [];
    for (const p of s.points) {
      points.push(quantizePoint(p.x, p.y, p.time, sizePx, t0));
      tLast = Math.max(tLast, p.time - t0);
      if (pointer === 'pen') pressure.push(quantizePressure(p.pressure));
    }
    const rec: RecStroke = { pointer, points };
    if (pointer === 'pen') rec.pressure = pressure;
    strokes.push(rec);
  }
  return { strokes, durationMs: Math.max(0, Math.round(tLast)) };
}

export interface BuildRecordInput {
  rawStrokes: RawStroke[];
  char: string;
  mode: RecordMode;
  levelId: number;
  itemIdx: number;
  floor?: number;
  attemptNo: number;
  sessionId?: string;
  difficulty: Difficulty;
  canvas: { sizePx: number; dpr: number; grid: GridType; inkWidthPx: number };
  judgement: Judgement;
  childId: string;
  deviceId: string;
  /** 測試可注入 */
  id?: string;
  createdAt?: string;
  appVersion?: string;
  scoringVersion?: number;
  random?: RandomSource;
}

/** 砌 immutable WritingRecord；raw 空 → 仍然砌（caller 負責 skip） */
export function buildWritingRecord(input: BuildRecordInput): WritingRecord {
  const { strokes, durationMs } = rawToRecStrokes(input.rawStrokes, input.canvas.sizePx);
  const rec: WritingRecord = {
    id: input.id ?? generateUuid(input.random),
    schemaVersion: RECORD_SCHEMA_VERSION,
    childId: input.childId,
    deviceId: input.deviceId,
    createdAt: input.createdAt ?? isoWithOffset(),
    appVersion: input.appVersion ?? APP_VERSION,
    scoringVersion: input.scoringVersion ?? SCORING_VERSION,
    char: input.char,
    mode: input.mode,
    levelId: input.levelId,
    itemIdx: input.itemIdx,
    attemptNo: input.attemptNo,
    difficulty: input.difficulty,
    canvas: { ...input.canvas },
    durationMs,
    strokes,
    judgement: {
      tier: input.judgement.tier,
      adult: { ...input.judgement.adult, diagnostics: input.judgement.adult.diagnostics },
    },
  };
  if (input.sessionId) rec.sessionId = input.sessionId;
  if (typeof input.floor === 'number') rec.floor = input.floor;
  return rec;
}

/** 有冇值得記錄嘅筆跡（空白交卷 skip） */
export function hasInk(raw: RawStroke[]): boolean {
  return raw.some((s) => s.points.length > 0);
}
